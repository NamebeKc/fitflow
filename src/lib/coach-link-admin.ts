// src/lib/coach-link-admin.ts
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { DocumentSnapshot, QueryDocumentSnapshot } from "firebase-admin/firestore";

import { getAdminDb } from "@/lib/firebase-admin";
import { RENEWAL_SHARE_PERCENT } from "@/lib/partner-terms";
import {
  buildGrantMember,
  grantCounts,
  isGrantActive,
  liveGrantsFor,
} from "@/lib/data-grants-admin";
import { GRANT_ROSTER_MAX, type GrantMember } from "@/lib/data-grants";
import type { CoachAssignment, CoachRoster } from "@/lib/coach-link";

/**
 * ── WHAT ONLY A TRAINER CAN DO ──────────────────────────────────────
 * Consent, disclosure and revocation are generic and live in
 * `data-grants-admin.ts`. This file is the trainer specialisation:
 * the roster they read and the sessions they write.
 *
 * It holds no second copy of the consent logic. `liveGrantsFor` is
 * the only way it learns who is connected and `buildGrantMember` is
 * the only way it learns anything about them — both of which narrow
 * to the trainer scope before returning. A disclosure bug cannot be
 * introduced here without going through there.
 * ─────────────────────────────────────────────────────────────────────
 */

/* ── Partner lookup ───────────────────────────────────────────────── */

/**
 * The partner document for a signed-in trainer, or null.
 *
 * Matched on `authUid`, which only `partner-add.mjs` and
 * `/api/partners/apply` write — so holding an AdimFit account grants
 * nothing here, exactly as in `/api/partners/me`.
 */
export async function partnerForAuthUid(
  uid: string,
): Promise<QueryDocumentSnapshot | null> {
  const matches = await getAdminDb()
    .collection("partners")
    .where("authUid", "==", uid)
    .limit(1)
    .get();
  return matches.empty ? null : matches.docs[0];
}

/** Coaching is off until the trainer turns it on. Absent means off. */
export function coachingEnabled(partner: DocumentSnapshot): boolean {
  return partner.get("coaching.enabled") === true;
}

/**
 * Whether a trainer is currently coaching a given trainee.
 *
 * A thin call into the generic check, kept as a named function
 * because the renewal share reads it: the 10% is payment for coaching
 * that is still happening, so the condition and the money must read
 * one record.
 */
export async function isCoachConnected(
  slug: string,
  uid: string,
): Promise<boolean> {
  return isGrantActive("trainer", slug, uid);
}

/* ── The roster ───────────────────────────────────────────────────── */

/**
 * Every connected client's window.
 *
 * THE FAN-OUT IS BOUNDED, not optimised. Three reads per client
 * (profile, workouts in range, this trainer's assignments in range)
 * against a roster capped at `GRANT_ROSTER_MAX`. At the size this is
 * built for — a trainer with twenty clients — that is sixty reads and
 * simpler than anything clever. A trainer with three hundred clients
 * needs a different shape, and will have earned it.
 */
export async function buildCoachRoster(
  partner: DocumentSnapshot,
  slug: string,
  from: string,
  to: string,
): Promise<CoachRoster> {
  const [grants, counts] = await Promise.all([
    liveGrantsFor("trainer", slug, GRANT_ROSTER_MAX),
    grantCounts("trainer", slug),
  ]);

  const clients = await Promise.all(
    grants.map(async (grant) => {
      const uid = grant.get("uid") as string | undefined;
      const assigned = uid
        ? await assignedDatesFor(uid, slug, from, to)
        : new Set<string>();
      return buildGrantMember(grant, "trainer", from, to, assigned);
    }),
  );

  return {
    slug,
    trainerName: (partner.get("name") as string) ?? slug,
    coachingEnabled: coachingEnabled(partner),
    renewalSharePercent: RENEWAL_SHARE_PERCENT,
    from,
    to,
    clients: clients.filter((client): client is GrantMember => client !== null),
    // Referred, prompted, not answered: every signup attributed to
    // this partner that has no grant document at all. Derived from
    // the partner's own signup counter minus the grants, because
    // listing people who have not consented is precisely what this
    // must not do.
    awaiting: Math.max(
      0,
      ((partner.get("counters.signups") as number) ?? 0) - counts.total,
    ),
    declined: counts.declined,
  };
}

/** Dates in the window this trainer — and only this one — set work for. */
async function assignedDatesFor(
  uid: string,
  slug: string,
  from: string,
  to: string,
): Promise<Set<string>> {
  try {
    const snapshot = await getAdminDb()
      .collection(`users/${uid}/assignments`)
      .where("date", ">=", from)
      .where("date", "<=", to)
      .get();
    return new Set(
      snapshot.docs
        // A second coach's work is none of this one's business.
        .filter((doc) => doc.get("partnerSlug") === slug)
        .map((doc) => doc.get("date") as string),
    );
  } catch (error) {
    console.error("[coach] Assigned dates failed:", uid, error);
    return new Set();
  }
}

/* ── Assignment ───────────────────────────────────────────────────── */

/**
 * Writes one assignment per (client, date), replacing what was there.
 *
 * REPLACING IS CORRECT HERE, unlike in the referral ledger where a
 * second write must be refused. An assignment is not an obligation to
 * anybody — a trainer who changes Thursday's session means to change
 * it, and a `create` that failed would leave them with yesterday's
 * plan and no way to say so. The date is the document id, so one day
 * holds exactly one assignment from one trainer at a time.
 *
 * Batched so that a group assignment either lands for everyone or for
 * nobody. A trainer who sees "sent" and finds half the group missing
 * it has learned not to trust the feature.
 */
export async function writeAssignments(
  uids: string[],
  dates: string[],
  assignment: Omit<CoachAssignment, "date" | "assignedAt">,
): Promise<number> {
  const db = getAdminDb();
  const batch = db.batch();
  const assignedAt = new Date().toISOString();

  let count = 0;
  for (const uid of uids) {
    for (const date of dates) {
      batch.set(db.doc(`users/${uid}/assignments/${date}`), {
        ...assignment,
        date,
        assignedAt,
      } satisfies CoachAssignment);
      count += 1;
    }
  }

  await batch.commit();
  return count;
}

/** Removes this trainer's assignments on the given dates. */
export async function clearAssignments(
  slug: string,
  uids: string[],
  dates: string[],
): Promise<number> {
  const db = getAdminDb();
  let count = 0;

  // Read before delete: a trainer may only clear their OWN work, and
  // the only way to know whose it is, is to look.
  await Promise.all(
    uids.map(async (uid) => {
      const batch = db.batch();
      let dirty = false;
      await Promise.all(
        dates.map(async (date) => {
          const ref = db.doc(`users/${uid}/assignments/${date}`);
          const snapshot = await ref.get();
          if (!snapshot.exists) return;
          if (snapshot.get("partnerSlug") !== slug) return;
          batch.delete(ref);
          dirty = true;
          count += 1;
        }),
      );
      if (dirty) await batch.commit();
    }),
  );

  return count;
}

/**
 * The assignments covering a set of dates, for the AI coach's context.
 *
 * Returns a map so the caller can ask about a specific day without
 * searching, and swallows failures: the coach losing sight of an
 * assignment is a worse answer, not a broken one.
 */
export async function loadAssignments(
  uid: string,
  dates: string[],
): Promise<Map<string, CoachAssignment>> {
  const db = getAdminDb();
  const found = new Map<string, CoachAssignment>();

  await Promise.all(
    dates.map(async (date) => {
      try {
        const snapshot = await db.doc(`users/${uid}/assignments/${date}`).get();
        if (snapshot.exists) {
          found.set(date, snapshot.data() as CoachAssignment);
        }
      } catch (error) {
        console.error("[coach] Assignment load failed:", date, error);
      }
    }),
  );

  return found;
}

/** Turns coaching on or off for a partner, from their own dashboard. */
export async function setCoachingEnabled(
  slug: string,
  enabled: boolean,
): Promise<void> {
  await getAdminDb().doc(`partners/${slug}`).set(
    {
      coaching: {
        enabled,
        updatedAt: Timestamp.now(),
      },
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}
