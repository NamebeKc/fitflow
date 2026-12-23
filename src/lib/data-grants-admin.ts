// src/lib/data-grants-admin.ts
import { randomBytes } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import type { QueryDocumentSnapshot } from "firebase-admin/firestore";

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
import {
  ACTIVE_MONTH_WEEKS,
  ACTIVE_WEEK_MINUTES,
  GRANT_SCOPES,
  datesBetween,
  projectMember,
  type GrantConnection,
  type GrantDay,
  type GrantKind,
  type GrantMember,
  type GrantMonth,
  type GrantSetup,
  type GrantState,
} from "@/lib/data-grants";

/**
 * ── THE SERVER HALF OF THE CONSENT MODEL ────────────────────────────
 * Everything here runs under the Admin SDK, which bypasses
 * `firestore.rules` entirely. That is the whole reason it exists:
 * `dataGrants` is closed to the browser in both directions, so every
 * path to an identifiable person's training goes through a function
 * that reads the consent record first, with no way around it.
 *
 * FOUR RULES THIS FILE ENFORCES AND NOTHING MAY RELAX:
 *
 *   1. A uid never leaves. Counterparties are served `memberRef`, a
 *      random handle minted per grant, and `resolveMemberRefs` is the
 *      only way back.
 *
 *   2. Nothing is served that the scope does not allow. Every member
 *      payload leaves through `projectMember`, which drops fields the
 *      kind has no claim to. The consent screen prints the same
 *      table, so the two cannot disagree.
 *
 *   3. A grant that is not `granted` discloses nothing. Declined,
 *      revoked and never-answered are counts, never rows.
 *
 *   4. There is no employer kind, and no route by which an employer
 *      becomes one. See `WHY_NOT_EMPLOYERS` in `data-grants.ts`.
 * ─────────────────────────────────────────────────────────────────────
 */

/**
 * `dataGrants/{kind}__{counterpartyId}__{uid}`.
 *
 * The kind is part of the key because counterparty ids come from two
 * different collections — `partners/{slug}` for a trainer,
 * `organisations/{id}` for a gym or health plan — and a gym that took
 * the id `lekki` must not be able to collide with a trainer who took
 * the slug `lekki`.
 */
function grantId(kind: GrantKind, counterpartyId: string, uid: string): string {
  return `${kind}__${counterpartyId}__${uid}`;
}

/** Where a counterparty of this kind is defined. */
function counterpartyRef(kind: GrantKind, id: string) {
  return kind === "trainer"
    ? getAdminDb().doc(`partners/${id}`)
    : getAdminDb().doc(`organisations/${id}`);
}

/* ── Who is entitled to ask ───────────────────────────────────────── */

/**
 * Whether this counterparty has any claim to ask this person at all.
 *
 * A trainer qualifies by having referred them — `attributions/{uid}`
 * names the partner. An organisation qualifies by having enrolled
 * them: `orgEnrolments/{orgId}__{uid}`, written when the gym or HMO
 * supplies its member list.
 *
 * WHY A CLAIM IS REQUIRED BEFORE A PROMPT IS EVEN SHOWN. Without it,
 * any counterparty could have a consent dialog put in front of any
 * user, and the prompt itself becomes the attack: most people tap yes
 * on a thing that looks official. Needing a prior, independently
 * recorded relationship means the only organisations that can ask are
 * ones the person already deals with.
 */
async function hasClaim(
  kind: GrantKind,
  counterpartyId: string,
  uid: string,
): Promise<boolean> {
  const db = getAdminDb();
  if (kind === "trainer") {
    const [attribution, partner] = await Promise.all([
      db.doc(`attributions/${uid}`).get(),
      db.doc(`partners/${counterpartyId}`).get(),
    ]);
    if (attribution.get("referralCode") !== counterpartyId) return false;
    /*
     * NOBODY COACHES THEMSELVES FOR MONEY. A partner whose own
     * account holds this link cannot grant it access to their own
     * log, because that grant is what unlocks the 10% renewal share
     * — and the share would be on their own subscription.
     *
     * `/api/attribution/claim` already refuses to write a
     * self-referral, so in a clean database this never triggers. It
     * is here for the records written before that guard existed, and
     * because the money reads this function rather than that one.
     */
    if (partner.get("authUid") === uid) {
      console.warn("[grants] Self-coaching refused:", counterpartyId);
      return false;
    }
    return true;
  }
  const enrolment = await db.doc(`orgEnrolments/${counterpartyId}__${uid}`).get();
  return enrolment.exists && enrolment.get("status") !== "removed";
}

/** Active, and still asking for connections. */
function counterpartyOpen(snapshot: {
  exists: boolean;
  get: (path: string) => unknown;
}): boolean {
  if (!snapshot.exists) return false;
  if (snapshot.get("status") !== "active") return false;
  return snapshot.get("coaching.enabled") === true;
}

/* ── The member's side ────────────────────────────────────────────── */

/**
 * The one prompt a person may be shown, plus every live grant.
 *
 * An invite is offered only when the counterparty has a claim, is
 * active, has switched connections on, AND no grant document exists
 * for the pair. That last condition is what makes "no" final: a
 * declined grant leaves a document behind, so the prompt never
 * returns. A consent question that reappears is not a question.
 *
 * AT MOST ONE INVITE AT A TIME, and the trainer wins. Two permission
 * dialogs stacked on a dashboard is how people learn to dismiss them
 * without reading.
 */
export async function getGrantState(uid: string): Promise<GrantState> {
  const db = getAdminDb();

  const [attribution, grants, enrolments] = await Promise.all([
    db.doc(`attributions/${uid}`).get(),
    db.collection("dataGrants").where("uid", "==", uid).get(),
    db.collection("orgEnrolments").where("uid", "==", uid).get(),
  ]);

  const connections: GrantConnection[] = grants.docs
    .filter((doc) => doc.get("status") === "granted")
    .map((doc) => ({
      counterpartyId: doc.get("counterpartyId") as string,
      kind: doc.get("kind") as GrantKind,
      name: (doc.get("counterpartyName") as string) ?? "Unknown",
      grantedAt: isoFrom(doc.get("grantedAt")),
      displayName: (doc.get("displayName") as string) ?? "",
    }))
    .sort((a, b) => (a.grantedAt < b.grantedAt ? 1 : -1));

  const answered = new Set(
    grants.docs.map(
      (doc) => `${doc.get("kind")}__${doc.get("counterpartyId")}`,
    ),
  );

  /** Every counterparty with a claim, trainer first. */
  const candidates: { kind: GrantKind; id: string }[] = [];

  const referral = attribution.exists
    ? ((attribution.get("referralCode") as string | null) ?? null)
    : null;
  if (referral) candidates.push({ kind: "trainer", id: referral });

  for (const doc of enrolments.docs) {
    if (doc.get("status") === "removed") continue;
    const orgId = doc.get("orgId") as string | undefined;
    const kind = doc.get("kind") as GrantKind | undefined;
    // `kind` is written by the enrolment script, so an organisation
    // cannot promote itself to a wider scope by editing its own
    // document — and an unknown kind is dropped rather than defaulted.
    if (!orgId || !kind || !(kind in GRANT_SCOPES) || kind === "trainer") {
      continue;
    }
    candidates.push({ kind, id: orgId });
  }

  for (const candidate of candidates) {
    if (answered.has(`${candidate.kind}__${candidate.id}`)) continue;
    if (!(await hasClaim(candidate.kind, candidate.id, uid))) continue;

    const snapshot = await counterpartyRef(candidate.kind, candidate.id).get();
    if (!counterpartyOpen(snapshot)) continue;

    return {
      invite: {
        counterpartyId: candidate.id,
        kind: candidate.kind,
        name: (snapshot.get("name") as string) ?? candidate.id,
      },
      connections,
    };
  }

  return { invite: null, connections };
}

/**
 * Records the person's answer.
 *
 * GRANTING RE-RUNS EVERY CHECK THE PROMPT RAN. The prompt is a
 * suggestion made by a server response; this is the act that opens
 * someone's training log, and it does not trust that the caller was
 * ever shown anything. A POST naming an arbitrary counterparty cannot
 * connect a person to one that never referred or enrolled them.
 *
 * REVOKING IS NOT GUARDED AT ALL, deliberately. It needs no
 * counterparty to still exist, no claim to still hold and no flag to
 * still be on — somebody withdrawing permission must never be blocked
 * by the state of the party they are withdrawing it from.
 */
export async function setGrant(
  uid: string,
  kind: GrantKind,
  counterpartyId: string,
  action: "grant" | "decline" | "revoke",
  displayName: string,
  counterpartyReference: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const db = getAdminDb();
  const ref = db.doc(`dataGrants/${grantId(kind, counterpartyId, uid)}`);

  if (action === "revoke") {
    const existing = await ref.get();
    if (!existing.exists) return { ok: true };
    await ref.set(
      {
        status: "revoked",
        revokedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      },
      { merge: true },
    );
    return { ok: true };
  }

  if (!(await hasClaim(kind, counterpartyId, uid))) {
    return { ok: false, reason: "no_claim" };
  }

  const [counterparty, existing] = await Promise.all([
    counterpartyRef(kind, counterpartyId).get(),
    ref.get(),
  ]);

  if (action === "decline") {
    await ref.set(
      {
        kind,
        counterpartyId,
        uid,
        status: "declined",
        declinedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        createdAt: existing.get("createdAt") ?? Timestamp.now(),
      },
      { merge: true },
    );
    return { ok: true };
  }

  if (!counterpartyOpen(counterparty)) {
    return { ok: false, reason: "unavailable" };
  }

  const scope = GRANT_SCOPES[kind];
  if (scope.referenceLabel && !counterpartyReference.trim()) {
    return { ok: false, reason: "reference_required" };
  }

  // A regrant keeps its original handle. Minting a new one would
  // orphan the counterparty's history of that member for no benefit.
  const memberRef =
    (existing.get("memberRef") as string | undefined) ??
    randomBytes(6).toString("hex");

  await ref.set(
    {
      kind,
      counterpartyId,
      uid,
      memberRef,
      // Trimmed and capped. The only string about this person the
      // counterparty reads, and it is theirs to choose.
      displayName: displayName.trim().slice(0, 40) || "Member",
      // Dropped entirely for a kind whose scope has no field for it,
      // rather than stored and filtered later: data not held cannot
      // leak through a future widening.
      counterpartyReference: scope.referenceLabel
        ? counterpartyReference.trim().slice(0, 60)
        : null,
      counterpartyName: (counterparty.get("name") as string) ?? counterpartyId,
      status: "granted",
      grantedAt: existing.get("grantedAt") ?? Timestamp.now(),
      regrantedAt: existing.exists ? Timestamp.now() : null,
      revokedAt: null,
      createdAt: existing.get("createdAt") ?? Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
    { merge: true },
  );

  return { ok: true };
}

/**
 * Whether a grant is live right now.
 *
 * Read by the renewal share, which is why it is a function rather
 * than an inline check: the 10% is payment for coaching that is still
 * happening, so the condition and the money must read one record.
 */
export async function isGrantActive(
  kind: GrantKind,
  counterpartyId: string,
  uid: string,
): Promise<boolean> {
  try {
    const snapshot = await getAdminDb()
      .doc(`dataGrants/${grantId(kind, counterpartyId, uid)}`)
      .get();
    return snapshot.exists && snapshot.get("status") === "granted";
  } catch (error) {
    console.error("[grants] Status check failed:", kind, counterpartyId, error);
    return false;
  }
}

/* ── The counterparty's side ──────────────────────────────────────── */

/** Every live grant to one counterparty, newest last. */
export async function liveGrantsFor(
  kind: GrantKind,
  counterpartyId: string,
  limit: number,
): Promise<QueryDocumentSnapshot[]> {
  const grants = await getAdminDb()
    .collection("dataGrants")
    .where("kind", "==", kind)
    .where("counterpartyId", "==", counterpartyId)
    .get();

  return grants.docs
    .filter((doc) => doc.get("status") === "granted")
    // Sorted here rather than by Firestore: equality filters plus an
    // orderBy on another field needs a composite index, and a roster
    // this size sorts for free.
    .sort((a, b) => millisOf(a.get("grantedAt")) - millisOf(b.get("grantedAt")))
    .slice(0, limit);
}

/** How many of a counterparty's grants were declined. A count only. */
export async function grantCounts(
  kind: GrantKind,
  counterpartyId: string,
): Promise<{ total: number; declined: number }> {
  const grants = await getAdminDb()
    .collection("dataGrants")
    .where("kind", "==", kind)
    .where("counterpartyId", "==", counterpartyId)
    .get();

  return {
    total: grants.size,
    declined: grants.docs.filter((doc) => doc.get("status") === "declined")
      .length,
  };
}

/**
 * One member's window, built from the log and then narrowed to scope.
 *
 * NO EMPTY DAYS ARE STORED. The grid is derived by walking the
 * requested range and asking whether a workout exists on each date —
 * the same reasoning as the dashboard's week strip. Writing a "did
 * not train" row per user per day would be thousands of documents a
 * year and would make absence look like an event.
 *
 * THE FULL PICTURE IS BUILT AND THEN THROWN AWAY. This computes sets,
 * reps, setup and the monthly flag for every kind, and
 * `projectMember` drops whatever the kind has no claim to. That is
 * deliberately wasteful: a builder that knew which fields to skip
 * would be a second copy of the scope table, and the two would drift.
 * The cost is arithmetic on at most 92 days of one person's log.
 *
 * `assignedDates` is passed in rather than read here — only a trainer
 * has any, and only the trainer roster knows which are its own.
 */
export async function buildGrantMember(
  grant: QueryDocumentSnapshot,
  kind: GrantKind,
  from: string,
  to: string,
  assignedDates: Set<string> = new Set(),
): Promise<GrantMember | null> {
  const uid = grant.get("uid") as string | undefined;
  const memberRef = grant.get("memberRef") as string | undefined;
  if (!uid || !memberRef) return null;

  const db = getAdminDb();

  try {
    const [profileSnap, workoutSnap] = await Promise.all([
      db.doc(`users/${uid}`).get(),
      db
        .collection(`users/${uid}/workouts`)
        .where("date", ">=", from)
        .where("date", "<=", to)
        .get(),
    ]);

    const entries = workoutSnap.docs.map((doc) => doc.data() as WorkoutEntry);

    const byDate = new Map<string, WorkoutEntry[]>();
    for (const entry of entries) {
      byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry]);
    }

    const days: GrantDay[] = datesBetween(from, to).map((date) => {
      const onDay = byDate.get(date) ?? [];
      if (onDay.length === 0) {
        return {
          date,
          trained: false,
          summary: null,
          durationMin: 0,
          strength: [],
          assigned: assignedDates.has(date),
        };
      }
      return {
        date,
        trained: true,
        summary: onDay
          .map(
            (entry) =>
              `${activityLabel(entry.activity)} · ${entry.durationMin} min · ${intensityLabel(
                entry.intensity,
              )}`,
          )
          .join(" + "),
        durationMin: onDay.reduce(
          (sum, entry) => sum + (entry.durationMin ?? 0),
          0,
        ),
        strength: onDay.flatMap((entry) =>
          (entry.strength ?? []).map((set) => formatStrengthSet(set)),
        ),
        assigned: assignedDates.has(date),
      };
    });

    const trainedDays = days.filter((day) => day.trained);
    const totalMinutes = entries.reduce(
      (sum, entry) => sum + (entry.durationMin ?? 0),
      0,
    );
    const spanWeeks = Math.max(1, Math.round(days.length / 7));

    const full: GrantMember = {
      memberRef,
      grantedAt: isoFrom(grant.get("grantedAt")),
      basis: "self-reported",
      displayName: (grant.get("displayName") as string) || "Member",
      counterpartyReference:
        (grant.get("counterpartyReference") as string | null) ?? null,
      days,
      sessions: entries.length,
      lastTrainedAt:
        trainedDays.length > 0
          ? trainedDays[trainedDays.length - 1].date
          : null,
      setup: setupFrom(
        profileSnap.exists ? (profileSnap.data() as UserProfile) : null,
      ),
      weeklyMinutes: Math.round(totalMinutes / spanWeeks),
      months: monthsFrom(entries),
    };

    return projectMember(kind, full);
  } catch (error) {
    // One unreadable member must not blank the whole roster.
    console.error("[grants] Member build failed:", memberRef, error);
    return null;
  }
}

/**
 * The programming context, label-mapped, and deliberately short.
 *
 * Name, age, weight, height and BMI are all on the profile document
 * this reads and NONE of them are returned. There is no `GrantField`
 * for any of them, so no scope can ask for them either.
 */
function setupFrom(profile: UserProfile | null): GrantSetup | null {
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
 * ── THE MONTHLY ACTIVITY FLAG ───────────────────────────────────────
 * Per calendar month: active days, total minutes, how many of the
 * month's weeks cleared `ACTIVE_WEEK_MINUTES`, and whether enough of
 * them did.
 *
 * ≥150 min/week is the threshold the HMO pilot design is built on,
 * and the primary endpoint there is the PROPORTION of baseline-
 * inactive members crossing it rather than a mean step change — a
 * binary outcome, because at a +750-step effect a 300-life group is
 * underpowered for the continuous one.
 *
 * WEEKS ARE ISO WEEKS, NOT ROLLING SEVEN-DAY SPANS, and a week is
 * attributed to the month its Thursday falls in — the ISO rule — so a
 * session on the 1st of a month cannot count towards two months and
 * earn a reward twice.
 *
 * AND IT IS NOT VERIFICATION. Every minute in here was typed by a
 * person. The field is `selfReportedActive` and the payload carries
 * `basis: "self-reported"` beside it precisely so that nobody
 * downstream can quote it as inspected activity. See the long note on
 * `ACTIVE_WEEK_MINUTES` in `data-grants.ts`.
 */
function monthsFrom(entries: WorkoutEntry[]): GrantMonth[] {
  const byMonth = new Map<
    string,
    { days: Set<string>; minutes: number; weeks: Map<string, number> }
  >();

  for (const entry of entries) {
    const month = entry.date.slice(0, 7);
    const bucket =
      byMonth.get(month) ??
      { days: new Set<string>(), minutes: 0, weeks: new Map<string, number>() };
    bucket.days.add(entry.date);
    bucket.minutes += entry.durationMin ?? 0;
    const week = isoWeekKey(entry.date);
    bucket.weeks.set(week, (bucket.weeks.get(week) ?? 0) + (entry.durationMin ?? 0));
    byMonth.set(month, bucket);
  }

  return Array.from(byMonth.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, bucket]) => {
      const qualifyingWeeks = Array.from(bucket.weeks.values()).filter(
        (minutes) => minutes >= ACTIVE_WEEK_MINUTES,
      ).length;
      return {
        month,
        activeDays: bucket.days.size,
        totalMinutes: bucket.minutes,
        qualifyingWeeks,
        selfReportedActive: qualifyingWeeks >= ACTIVE_MONTH_WEEKS,
      };
    });
}

/** "2026-W44". ISO-8601 week, Monday-start, Thursday decides the year. */
function isoWeekKey(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  // Shift to the Thursday of this ISO week, which is the day whose
  // year and week number define the whole week.
  const dayOfWeek = (day.getUTCDay() + 6) % 7; // Monday = 0
  day.setUTCDate(day.getUTCDate() - dayOfWeek + 3);
  const year = day.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(year, 0, 4));
  const firstOffset = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstOffset + 3);
  const week =
    1 + Math.round((day.getTime() - firstThursday.getTime()) / 604_800_000);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/**
 * Turns the handles a counterparty sent back into uids.
 *
 * THE ONLY BRIDGE from `memberRef` to a real account, and it re-reads
 * the grant on every call rather than trusting a handle the client
 * sent. Somebody who revoked between the roster loading and the
 * counterparty acting is dropped here, which is what makes "takes
 * effect immediately" true rather than aspirational.
 */
export async function resolveMemberRefs(
  kind: GrantKind,
  counterpartyId: string,
  memberRefs: string[],
): Promise<Map<string, { uid: string; displayName: string }>> {
  const wanted = new Set(memberRefs);
  const grants = await getAdminDb()
    .collection("dataGrants")
    .where("kind", "==", kind)
    .where("counterpartyId", "==", counterpartyId)
    .get();

  const resolved = new Map<string, { uid: string; displayName: string }>();
  for (const doc of grants.docs) {
    const ref = doc.get("memberRef") as string | undefined;
    const uid = doc.get("uid") as string | undefined;
    if (!ref || !uid) continue;
    if (doc.get("status") !== "granted") continue;
    if (!wanted.has(ref)) continue;
    resolved.set(ref, {
      uid,
      displayName: (doc.get("displayName") as string) || "Member",
    });
  }
  return resolved;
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
