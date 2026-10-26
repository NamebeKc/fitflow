// src/lib/coach-link-admin.ts
import { randomBytes } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type {
  DocumentSnapshot,
  QueryDocumentSnapshot,
} from "firebase-admin/firestore";

import { getAdminDb } from "@/lib/firebase-admin";
import {
  activityLabel,
  environmentLabel,
  equipmentLabel,
  goalLabel,
  profileGoals,
  type UserProfile,
} from "@/lib/profile";
import {
  formatStrengthSet,
  intensityLabel,
  type WorkoutEntry,
} from "@/lib/workouts";
import { RENEWAL_SHARE_PERCENT } from "@/lib/partner-terms";
import {
  COACH_ROSTER_MAX,
  datesBetween,
  type CoachAssignment,
  type CoachClient,
  type CoachClientDay,
  type CoachClientSetup,
  type CoachConnection,
  type CoachLinkState,
  type CoachRoster,
} from "@/lib/coach-link";

/**
 * ── THE SERVER HALF OF THE COACHING CONNECTION ──────────────────────
 * Everything here runs under the Admin SDK, which bypasses
 * `firestore.rules` entirely. That is the whole reason it exists:
 * `coachLinks` and `users/{uid}/assignments` are closed to the
 * browser, so a trainer reaching a trainee's log goes through a route
 * that checks the consent record first, every time, with no path
 * around it.
 *
 * TWO RULES THIS FILE ENFORCES AND NOTHING ELSE MAY RELAX:
 *
 *   1. A uid never leaves. The trainer is served `clientRef`, a
 *      random handle minted per connection, and `resolveClientRefs`
 *      is the only way back. Nothing returned by `buildCoachRoster`
 *      carries a uid, an email, or an auth identity.
 *
 *   2. A link that is not `connected` discloses nothing. Declined,
 *      disconnected and never-answered are all counts, never rows.
 * ─────────────────────────────────────────────────────────────────────
 */

/** `coachLinks/{slug}__{uid}` — same keying as the referral ledger. */
function linkId(slug: string, uid: string): string {
  return `${slug}__${uid}`;
}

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

/* ── The trainee's side ───────────────────────────────────────────── */

/**
 * The one prompt a referred trainee may be shown, plus any live
 * connections.
 *
 * An invite is offered only when ALL of these hold, which is why this
 * reads three documents rather than one:
 *
 *   • the trainee has an attribution naming a partner
 *   • that partner is active AND has turned coaching on
 *   • no `coachLinks` document exists for the pair yet
 *
 * The last condition is what makes "no" final. A declined link leaves
 * a document behind, so the prompt never returns — a consent dialog
 * that reappears is not a question, it is pressure.
 */
export async function getCoachLinkState(uid: string): Promise<CoachLinkState> {
  const db = getAdminDb();

  const [attribution, links] = await Promise.all([
    db.doc(`attributions/${uid}`).get(),
    db.collection("coachLinks").where("uid", "==", uid).get(),
  ]);

  const connections: CoachConnection[] = links.docs
    .filter((doc) => doc.get("status") === "connected")
    .map((doc) => ({
      partnerSlug: doc.get("partnerSlug") as string,
      trainerName: (doc.get("trainerName") as string) ?? "Your trainer",
      connectedAt: isoFrom(doc.get("connectedAt")),
      displayName: (doc.get("displayName") as string) ?? "",
    }))
    .sort((a, b) => (a.connectedAt < b.connectedAt ? 1 : -1));

  const slug: string | null = attribution.exists
    ? ((attribution.get("referralCode") as string | null) ?? null)
    : null;

  if (!slug) return { invite: null, connections };

  // Answered already, in either direction. Nothing to ask.
  if (links.docs.some((doc) => doc.get("partnerSlug") === slug)) {
    return { invite: null, connections };
  }

  const partner = await db.doc(`partners/${slug}`).get();
  if (
    !partner.exists ||
    partner.get("status") !== "active" ||
    !coachingEnabled(partner)
  ) {
    return { invite: null, connections };
  }

  return {
    invite: {
      partnerSlug: slug,
      trainerName: (partner.get("name") as string) ?? slug,
    },
    connections,
  };
}

/**
 * Records the trainee's answer.
 *
 * CONNECTING IS GUARDED BY THE SAME THREE CHECKS AS THE PROMPT, re-run
 * here. The prompt is a suggestion made by a server response; this is
 * the act that opens someone's training log, and it does not trust
 * that the caller was ever shown anything. A POST naming an arbitrary
 * slug cannot connect a trainee to a partner who never referred them.
 *
 * DISCONNECTING IS NOT GUARDED AT ALL, deliberately. It needs no
 * partner to exist, no attribution to still be live and no coaching
 * flag to still be on — a person withdrawing permission must never be
 * blocked by the state of the party they are withdrawing it from.
 */
export async function setCoachLink(
  uid: string,
  slug: string,
  action: "connect" | "decline" | "disconnect",
  displayName: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const db = getAdminDb();
  const ref = db.doc(`coachLinks/${linkId(slug, uid)}`);

  if (action === "disconnect") {
    const existing = await ref.get();
    if (!existing.exists) return { ok: true };
    await ref.set(
      {
        status: "disconnected",
        disconnectedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      },
      { merge: true },
    );
    return { ok: true };
  }

  const [attribution, partner, existing] = await Promise.all([
    db.doc(`attributions/${uid}`).get(),
    db.doc(`partners/${slug}`).get(),
    ref.get(),
  ]);

  if (attribution.get("referralCode") !== slug) {
    return { ok: false, reason: "not_referred" };
  }

  if (action === "decline") {
    await ref.set(
      {
        partnerSlug: slug,
        uid,
        status: "declined",
        declinedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        createdAt: existing.exists
          ? (existing.get("createdAt") ?? Timestamp.now())
          : Timestamp.now(),
      },
      { merge: true },
    );
    return { ok: true };
  }

  if (
    !partner.exists ||
    partner.get("status") !== "active" ||
    !coachingEnabled(partner)
  ) {
    return { ok: false, reason: "unavailable" };
  }

  // A reconnection keeps its original handle. Minting a new one would
  // orphan the trainer's history of that client for no benefit.
  const clientRef =
    (existing.get("clientRef") as string | undefined) ??
    randomBytes(6).toString("hex");

  await ref.set(
    {
      partnerSlug: slug,
      uid,
      clientRef,
      // Trimmed and capped. This is the only string about the trainee
      // the trainer ever reads, and it is the trainee's to choose.
      displayName: displayName.trim().slice(0, 40) || "Client",
      trainerName: (partner.get("name") as string) ?? slug,
      status: "connected",
      connectedAt: existing.get("connectedAt") ?? Timestamp.now(),
      reconnectedAt: existing.exists ? Timestamp.now() : null,
      disconnectedAt: null,
      createdAt: existing.get("createdAt") ?? Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
    { merge: true },
  );

  return { ok: true };
}

/**
 * Whether a trainer is currently coaching a given trainee.
 *
 * Read by the renewal share, which is the reason it is a function and
 * not an inline check: the 10% on a renewal is payment for coaching
 * that is still happening, so the condition and the money must read
 * the same record.
 */
export async function isCoachConnected(
  slug: string,
  uid: string,
): Promise<boolean> {
  try {
    const snapshot = await getAdminDb()
      .doc(`coachLinks/${linkId(slug, uid)}`)
      .get();
    return snapshot.exists && snapshot.get("status") === "connected";
  } catch (error) {
    console.error("[coach-link] Connection check failed:", slug, uid, error);
    return false;
  }
}

/* ── The trainer's side ───────────────────────────────────────────── */

/**
 * Every connected client's window, built from the log.
 *
 * NO EMPTY DAYS ARE STORED. The grid is derived by walking the
 * requested range and asking whether a workout exists on each date —
 * the same reasoning as the dashboard's week strip. Writing a "did
 * not train" row per user per day would be thousands of documents a
 * year and would make absence look like an event.
 *
 * THE FAN-OUT IS BOUNDED, not optimised. Three reads per client
 * (profile, workouts in range, assignments in range) against a roster
 * capped at `COACH_ROSTER_MAX`. At the size this is built for — a
 * trainer with twenty clients — that is sixty reads and simpler than
 * anything clever. A trainer with three hundred clients needs a
 * different shape, and will have earned it.
 */
export async function buildCoachRoster(
  partner: DocumentSnapshot,
  slug: string,
  from: string,
  to: string,
): Promise<CoachRoster> {
  const db = getAdminDb();

  const links = await db
    .collection("coachLinks")
    .where("partnerSlug", "==", slug)
    .get();

  const connected = links.docs
    .filter((doc) => doc.get("status") === "connected")
    // Sorted here rather than by Firestore: an equality filter plus an
    // orderBy on another field needs a composite index, and the
    // roster is small enough that sorting it is free.
    .sort((a, b) => millisOf(a.get("connectedAt")) - millisOf(b.get("connectedAt")))
    .slice(0, COACH_ROSTER_MAX);

  const window = datesBetween(from, to);

  const clients = await Promise.all(
    connected.map((link) => buildClient(link, slug, window, from, to)),
  );

  return {
    slug,
    trainerName: (partner.get("name") as string) ?? slug,
    coachingEnabled: coachingEnabled(partner),
    renewalSharePercent: RENEWAL_SHARE_PERCENT,
    from,
    to,
    clients: clients.filter((client): client is CoachClient => client !== null),
    // Referred, prompted, not answered: every signup attributed to
    // this partner that has no link document at all. Derived from the
    // partner's own signup counter minus the links, because listing
    // people who have not consented is precisely what this must not do.
    awaiting: Math.max(
      0,
      ((partner.get("counters.signups") as number) ?? 0) - links.size,
    ),
    declined: links.docs.filter((doc) => doc.get("status") === "declined")
      .length,
  };
}

async function buildClient(
  link: QueryDocumentSnapshot,
  slug: string,
  window: string[],
  from: string,
  to: string,
): Promise<CoachClient | null> {
  const uid = link.get("uid") as string | undefined;
  const clientRef = link.get("clientRef") as string | undefined;
  if (!uid || !clientRef) return null;

  const db = getAdminDb();

  try {
    const [profileSnap, workoutSnap, assignmentSnap] = await Promise.all([
      db.doc(`users/${uid}`).get(),
      db
        .collection(`users/${uid}/workouts`)
        .where("date", ">=", from)
        .where("date", "<=", to)
        .get(),
      db
        .collection(`users/${uid}/assignments`)
        .where("date", ">=", from)
        .where("date", "<=", to)
        .get(),
    ]);

    const byDate = new Map<string, WorkoutEntry[]>();
    for (const doc of workoutSnap.docs) {
      const entry = doc.data() as WorkoutEntry;
      byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry]);
    }

    // Only this trainer's own assignments mark a day. A second coach's
    // work is none of their business.
    const assigned = new Set(
      assignmentSnap.docs
        .filter((doc) => doc.get("partnerSlug") === slug)
        .map((doc) => doc.get("date") as string),
    );

    const days: CoachClientDay[] = window.map((date) => {
      const entries = byDate.get(date) ?? [];
      if (entries.length === 0) {
        return {
          date,
          trained: false,
          summary: null,
          durationMin: 0,
          strength: [],
          assigned: assigned.has(date),
        };
      }
      return {
        date,
        trained: true,
        summary: entries
          .map(
            (entry) =>
              `${activityLabel(entry.activity)} · ${entry.durationMin} min · ${intensityLabel(
                entry.intensity,
              )}`,
          )
          .join(" + "),
        durationMin: entries.reduce(
          (sum, entry) => sum + (entry.durationMin ?? 0),
          0,
        ),
        strength: entries.flatMap((entry) =>
          (entry.strength ?? []).map((set) => formatStrengthSet(set)),
        ),
        assigned: assigned.has(date),
      };
    });

    const trainedDays = days.filter((day) => day.trained);

    return {
      clientRef,
      displayName: (link.get("displayName") as string) || "Client",
      connectedAt: isoFrom(link.get("connectedAt")),
      sessions: workoutSnap.size,
      lastTrainedAt:
        trainedDays.length > 0
          ? trainedDays[trainedDays.length - 1].date
          : null,
      setup: setupFrom(
        profileSnap.exists ? (profileSnap.data() as UserProfile) : null,
      ),
      days,
    };
  } catch (error) {
    // One unreadable client must not blank the whole roster.
    console.error("[coach-link] Client build failed:", clientRef, error);
    return null;
  }
}

/**
 * The programming context, label-mapped, and deliberately short.
 *
 * Name, age, weight, height and BMI are all on the profile document
 * this reads and NONE of them are returned. See `COACH_SHARES` in
 * `coach-link.ts` — that array is shown to the trainee verbatim
 * before they connect, and this function is what makes it true.
 */
function setupFrom(profile: UserProfile | null): CoachClientSetup | null {
  if (!profile) return null;
  return {
    goals: profileGoals(profile).map((goal) => goalLabel(goal)),
    activities: (profile.activities ?? []).map((activity) =>
      activityLabel(activity),
    ),
    environment: (profile.environment ?? []).map((environment) =>
      environmentLabel(environment),
    ),
    equipment: (profile.equipment ?? []).map((equipment) =>
      equipmentLabel(equipment),
    ),
  };
}

/**
 * Turns the handles a trainer sent back into uids.
 *
 * THE ONLY BRIDGE from `clientRef` to a real account, and it re-reads
 * the consent record on every call rather than trusting a handle the
 * client sent. A trainee who disconnected between loading the roster
 * and the trainer tapping Assign is dropped here, which is the
 * behaviour that makes "disconnect takes effect instantly" true.
 */
export async function resolveClientRefs(
  slug: string,
  clientRefs: string[],
): Promise<Map<string, { uid: string; displayName: string }>> {
  const wanted = new Set(clientRefs);
  const links = await getAdminDb()
    .collection("coachLinks")
    .where("partnerSlug", "==", slug)
    .get();

  const resolved = new Map<string, { uid: string; displayName: string }>();
  for (const doc of links.docs) {
    const ref = doc.get("clientRef") as string | undefined;
    const uid = doc.get("uid") as string | undefined;
    if (!ref || !uid) continue;
    if (doc.get("status") !== "connected") continue;
    if (!wanted.has(ref)) continue;
    resolved.set(ref, {
      uid,
      displayName: (doc.get("displayName") as string) || "Client",
    });
  }
  return resolved;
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
 * can hold exactly one assignment from one trainer at a time.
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
        console.error("[coach-link] Assignment load failed:", date, error);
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

/* ── Bits ─────────────────────────────────────────────────────────── */

function millisOf(value: unknown): number {
  return value instanceof Timestamp ? value.toMillis() : 0;
}

function isoFrom(value: unknown): string {
  return value instanceof Timestamp
    ? value.toDate().toISOString()
    : new Date(0).toISOString();
}
