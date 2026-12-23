// src/lib/data-grants.ts

/**
 * ── ONE CONSENT CONTRACT, FOR EVERY OUTSIDE PARTY ───────────────────
 * A trainer, a gym, an HMO. One collection, one prompt, one
 * revocation, and one table below that decides what each kind of
 * counterparty is allowed to be told.
 *
 * ── WHY THIS IS A TABLE AND NOT PROSE ───────────────────────────────
 * The trainer version of this shipped with two string arrays printed
 * verbatim on the consent screen, and a roster builder that was
 * *written against* them. That is a copied contract: the arrays and
 * the payload agreed because someone remembered to make them agree,
 * and nothing compared the two. This repository has already paid for
 * that mistake four times — the share card's duplicated hex, a stale
 * footer comment, a hand-written `PartnerStats` that shipped "₦NaN"
 * to every partner, and `/ops` keeping its own idea of the API shape.
 *
 * So the consent screen and the payload are now the SAME OBJECT. The
 * screen prints `GRANT_SCOPES[kind].shares`; the payload is built by
 * `projectMember`, which drops every field not in
 * `GRANT_SCOPES[kind].fields`. Widening a scope means editing one
 * entry and both move together. A field added to the payload type and
 * not to a scope reaches nobody.
 *
 * ── THE PRINCIPLE, STATED ONCE ──────────────────────────────────────
 * Attribution is not consent. Paying for someone's account is not
 * consent. Insuring them is not consent. Employing them is not
 * consent and cannot become one — see `WHY_NOT_EMPLOYERS`.
 *
 * Nothing about an identifiable person reaches an outside party
 * unless that person was shown this exact list, by name, and said
 * yes. Declining is final. Revoking takes one tap and takes effect on
 * the next read rather than the next cache expiry.
 * ─────────────────────────────────────────────────────────────────────
 */

/**
 * Kinds of counterparty a person may grant access to.
 *
 * `employer` is deliberately absent and is not an oversight — adding
 * it is a decision, and `WHY_NOT_EMPLOYERS` is the argument it would
 * have to beat.
 */
export const GRANT_KINDS = ["trainer", "gym", "hmo"] as const;

export type GrantKind = (typeof GRANT_KINDS)[number];

/**
 * ── WHY AN EMPLOYER CANNOT BE ON THAT LIST ──────────────────────────
 * Not squeamishness, and not a policy that a future product decision
 * can simply reverse. Three independent reasons, any one of which
 * would be enough:
 *
 * 1. THE CONSENT WOULD NOT BE VALID. Consent must be freely given.
 *    Under the NDPA 2023 (ss.25–26) and the GDPR reading it follows,
 *    the employment relationship is treated as carrying a power
 *    imbalance that makes an employee's consent to monitoring
 *    unfree — so there is no valid consent for this model to honour.
 *    Building the prompt would produce a record that looks like
 *    permission and is not one, which is worse than not offering it.
 *
 * 2. IT WOULD BREAK THE PRODUCT IT IS SOLD INTO. PRD v2 ruled on
 *    this for Channel C: "The consumer product depends on honest
 *    logging. If users believe an employer can see their sessions,
 *    they log less or log falsely — destroying the retention metric
 *    the corporate sale itself depends on." The harm is not the
 *    employees who connect. It is every employee who now wonders.
 *
 * 3. IT IS NOT NEEDED. What an employer actually buys is a
 *    participation number it can defend to its own finance team, and
 *    that is an aggregate with a suppression floor. Nothing in the
 *    commercial case requires naming a person.
 *
 * WHAT AN EMPLOYER GETS INSTEAD, unchanged: enrolment rate, monthly
 * active percentage, totals and averages across the cohort, trend,
 * and department rollups suppressed below `AGGREGATE_FLOOR` so an
 * individual cannot be inferred by subtraction.
 *
 * AND THE INDIRECT ROUTE IS CLOSED TOO. An employer that sponsors
 * accounts through an HMO does not learn about a person because the
 * person granted the HMO access: an `hmo` grant discloses to the HMO
 * and to nobody the HMO reports to. That is a contract term with the
 * HMO, not something this file can enforce, and it is written down
 * here so that whoever negotiates it knows it is load-bearing.
 */
export const WHY_NOT_EMPLOYERS =
  "Consent to workplace monitoring is not freely given under NDPA s.26, and a product that depends on honest logging cannot survive people believing their employer is reading it. Employers receive aggregate figures only.";

/**
 * Smallest cohort an aggregate figure may be reported for.
 *
 * Below it, a percentage is arithmetic a manager can invert: "two of
 * three in your team were active" names people. Ten is the floor PRD
 * v2 set and there is no reason to move it.
 */
export const AGGREGATE_FLOOR = 10;

/* ── What may be disclosed ────────────────────────────────────────── */

/**
 * Every field that may ever cross to an outside party.
 *
 * A CLOSED UNION ON PURPOSE. Adding a disclosure means adding a
 * member here, adding it to a scope's `fields`, and adding the
 * sentence a person reads before agreeing to it. Three edits in one
 * file, which is the smallest number that keeps the screen honest.
 *
 * Note what is not here and cannot be added by widening a scope:
 * email, uid, weight, height, body measurements, blood pressure, and
 * anything said to the AI coach. Those have no field, so no scope can
 * name them.
 */
export type GrantField =
  | "displayName"
  | "counterpartyReference"
  | "trainedDays"
  | "sessionDetail"
  | "strengthSets"
  | "setup"
  | "weeklyMinutes"
  | "selfReportedActive";

export interface GrantScope {
  /** Shown to the counterparty's staff, and in the member's profile. */
  label: string;
  /**
   * Printed verbatim on the consent screen. One line per thing.
   * These are promises; `fields` is what makes them true.
   */
  shares: readonly string[];
  /** Also printed verbatim. The reassuring half, and the load-bearing half. */
  withholds: readonly string[];
  /** The only fields `projectMember` will emit for this kind. */
  fields: readonly GrantField[];
  /** May this kind write sessions into the member's app? */
  canAssign: boolean;
  /**
   * What to call the reference a member types in, or null when the
   * kind needs none. A trainer knows who their client is; an HMO
   * holds people by enrollee number and a chosen first name will not
   * match anybody in their system.
   */
  referenceLabel: string | null;
  /** One line in the member's own words, for the profile list. */
  purpose: string;
}

const NEVER_EITHER_WAY = [
  "Your email address",
  "Your weight, height or body measurements",
  "Your blood pressure",
  "Anything you say to your AI coach",
] as const;

/**
 * ── THE TABLE ───────────────────────────────────────────────────────
 * Each kind gets the narrowest set of fields that makes its actual
 * job possible, which is a different question from what it would find
 * interesting.
 */
export const GRANT_SCOPES: Record<GrantKind, GrantScope> = {
  /**
   * A personal trainer coaching you. The widest scope, because
   * programming is the thing it exists to enable: you cannot
   * progress someone's squat without knowing what they squatted, and
   * you cannot prescribe kit they do not own.
   */
  trainer: {
    label: "Personal trainer",
    purpose: "Sets your sessions and sees whether you trained",
    shares: [
      "The name you choose below — not your email",
      "Which days you logged a session, and which you did not",
      "What you logged: activity, how long, how hard, and your sets and reps",
      "Your goal, where you train, and what equipment you have",
    ],
    withholds: NEVER_EITHER_WAY,
    fields: [
      "displayName",
      "trainedDays",
      "sessionDetail",
      "strengthSets",
      "setup",
    ],
    canAssign: true,
    referenceLabel: null,
  },

  /**
   * A gym. Attendance and volume, and deliberately nothing else.
   *
   * A gym is a facility, not a coach. It has a legitimate interest in
   * whether its members are training and none at all in their goals,
   * their equipment at home, or the weight on the bar. If one of its
   * floor trainers wants to coach you, that is a `trainer` grant to
   * that person, asked for separately.
   */
  gym: {
    label: "Gym",
    purpose: "Sees whether you are training, not what you lifted",
    shares: [
      "The name you choose below — not your email",
      "Which days you logged a session, and which you did not",
      "How many minutes a week that adds up to",
    ],
    withholds: [
      ...NEVER_EITHER_WAY,
      "Your sets, reps or loads",
      "Your goal or your equipment",
    ],
    fields: ["displayName", "trainedDays", "weeklyMinutes"],
    canAssign: false,
    referenceLabel: null,
  },

  /**
   * An HMO or insurer, where activity may earn a reward.
   *
   * Gets the leading indicators the pilot design rests on — active
   * days, weekly minutes, and a monthly flag for whether the
   * ≥150-minute threshold was met — plus the enrollee reference,
   * because an HMO holds people by policy number and cannot match a
   * chosen first name to anybody.
   *
   * NO CLINICAL DATA. Blood pressure is the marker most directly
   * moved by exercise and the obvious thing for an insurer to want,
   * and it is still absent: it is health data under NDPA s.30 with
   * its own consent story, held in its own collection behind its own
   * rule, and folding it into this grant would mean one tap carrying
   * two decisions. It needs its own toggle and its own paragraph, on
   * the day an HMO actually asks.
   */
  hmo: {
    label: "Health plan",
    purpose: "Sees your activity, so it can count towards a reward",
    shares: [
      "The name you choose below, and the enrollee number you enter — not your email",
      "Which days you logged a session, and which you did not",
      "How many minutes a week that adds up to",
      "Whether each month met the 150-minutes-a-week mark",
    ],
    withholds: [
      ...NEVER_EITHER_WAY,
      "What you actually did in a session, or your sets and reps",
      "Your goal or your equipment",
      "Anything at all about your employer's other staff",
    ],
    fields: [
      "displayName",
      "counterpartyReference",
      "trainedDays",
      "weeklyMinutes",
      "selfReportedActive",
    ],
    canAssign: false,
    referenceLabel: "Your enrollee or policy number",
  },
};

/* ── The activity threshold ───────────────────────────────────────── */

/**
 * ── WHY THE FLAG IS CALLED SELF-REPORTED AND NOT VERIFIED ───────────
 * This is the most important naming decision in the file and it runs
 * against what is commercially convenient.
 *
 * The HMO evidence brief is unambiguous: the insurer results that
 * make this case rest on ELECTRONICALLY RECORDED activity, and in the
 * one large randomised trial self-reported exercise rose while
 * clinical markers did not move at all. AdimFit has no wearable sync
 * and, per the long note on `steps` in `lib/workouts.ts`, that is
 * permanent rather than pending: a PWA cannot read a pedometer,
 * Google Fit's REST API is retiring, and Strava's API policy forbids
 * AI processing outright.
 *
 * So every number this flag is built from is a number a person typed.
 * Shipping it to an actuary under the word "verified" would be the
 * single most damaging claim in this product — not because the data
 * is bad, but because the first time they test it against a wearable
 * cohort, every other figure we have given them becomes suspect too.
 *
 * The field is `selfReportedActive`. The payload carries
 * `basis: "self-reported"` next to it so it cannot be read without
 * the caveat. The honest pitch is the one the brief already makes:
 * sell the leading indicator, name its basis, and price verification
 * as the thing an Android shell would add.
 */
export const ACTIVE_WEEK_MINUTES = 150;

/** Weeks in a month that must clear the threshold for the flag to set. */
export const ACTIVE_MONTH_WEEKS = 3;

/* ── The payload ──────────────────────────────────────────────────── */

export interface GrantDay {
  /** yyyy-mm-dd. */
  date: string;
  trained: boolean;
  /** `sessionDetail` only. */
  summary?: string | null;
  /** `sessionDetail` only. */
  durationMin?: number;
  /** `strengthSets` only. */
  strength?: string[];
  /** `trainer` only — a day this counterparty set work for. */
  assigned?: boolean;
}

export interface GrantSetup {
  goals: string[];
  activities: string[];
  environment: string[];
  equipment: string[];
}

export interface GrantMonth {
  /** yyyy-mm. */
  month: string;
  activeDays: number;
  totalMinutes: number;
  /** Weeks in the month that cleared `ACTIVE_WEEK_MINUTES`. */
  qualifyingWeeks: number;
  /** `qualifyingWeeks >= ACTIVE_MONTH_WEEKS`. Self-reported. See above. */
  selfReportedActive: boolean;
}

/**
 * One member, as some counterparty is allowed to see them.
 *
 * EVERYTHING EXCEPT `memberRef` IS OPTIONAL, which is the type system
 * carrying the scope rule: a consumer cannot assume a field is there,
 * so a gym dashboard written against sets and reps does not compile.
 */
export interface GrantMember {
  /**
   * An opaque handle minted per grant. Not a uid and not derived from
   * one — the only bridge back is a server-side lookup that re-reads
   * the grant, which is what makes revocation immediate.
   */
  memberRef: string;
  /** ISO timestamp. */
  grantedAt: string;
  /**
   * Stated in the payload, not just in the sales deck. A consumer
   * that wants to call this "verified" has to delete this field
   * first, and that is a decision someone has to make on purpose.
   */
  basis: "self-reported";
  displayName?: string;
  counterpartyReference?: string | null;
  days?: GrantDay[];
  sessions?: number;
  lastTrainedAt?: string | null;
  setup?: GrantSetup | null;
  weeklyMinutes?: number;
  months?: GrantMonth[];
}

/**
 * Drops every field this kind of counterparty may not be told.
 *
 * THE ENFORCEMENT, not a convenience. Callers build the full picture
 * and hand it here; what comes back is the only thing that may be
 * serialised. A field added to `GrantMember` and to no scope is
 * therefore dead on arrival rather than quietly disclosed, and a
 * scope is the one place anybody has to look to answer "what does a
 * gym see".
 *
 * `basis`, `memberRef` and `grantedAt` always survive: they identify
 * the row and caveat it, and neither is a disclosure about a person.
 */
export function projectMember(
  kind: GrantKind,
  full: GrantMember,
): GrantMember {
  const allowed = new Set<GrantField>(GRANT_SCOPES[kind].fields);

  const out: GrantMember = {
    memberRef: full.memberRef,
    grantedAt: full.grantedAt,
    basis: "self-reported",
  };

  if (allowed.has("displayName")) out.displayName = full.displayName;
  if (allowed.has("counterpartyReference")) {
    out.counterpartyReference = full.counterpartyReference ?? null;
  }
  if (allowed.has("setup")) out.setup = full.setup ?? null;
  if (allowed.has("weeklyMinutes")) out.weeklyMinutes = full.weeklyMinutes;
  if (allowed.has("selfReportedActive")) out.months = full.months;

  if (allowed.has("trainedDays")) {
    out.sessions = full.sessions;
    out.lastTrainedAt = full.lastTrainedAt ?? null;
    out.days = (full.days ?? []).map((day) => {
      // Rebuilt field by field rather than spread-and-delete: a
      // spread carries whatever the caller put there, which is how a
      // disclosure arrives by accident.
      const projected: GrantDay = { date: day.date, trained: day.trained };
      if (allowed.has("sessionDetail")) {
        projected.summary = day.summary ?? null;
        projected.durationMin = day.durationMin ?? 0;
      }
      if (allowed.has("strengthSets")) projected.strength = day.strength ?? [];
      if (GRANT_SCOPES[kind].canAssign) projected.assigned = day.assigned ?? false;
      return projected;
    });
  }

  return out;
}

/* ── Honest logging ───────────────────────────────────────────────── */

/**
 * ── WHY WE ASK PEOPLE TO LOG HONESTLY, AND WHY IT IS NOT A LECTURE ──
 * Every line below is an argument from the person's own interest,
 * because that is the only kind that works. "Be honest" moralises and
 * changes nothing; "the coach will put more weight on the bar than
 * you are ready for" is a reason.
 *
 * It matters more than it looks. The coach's entire output is
 * arithmetic on this log — `buildProgressionContext` reads the last
 * fourteen sessions and prescribes against them — so an inflated log
 * does not flatter anybody, it produces a session that is too hard
 * and then a missed week. And a blank day is genuinely more useful
 * than a filled-in one: the coach is written to adapt around gaps
 * without judgement, and cannot adapt around a gap it was told did
 * not happen.
 *
 * AMBIENT, NOT A GATE. No checkbox, no interstitial, nothing to click
 * past. A consent-theatre tick would add a step to the one flow the
 * whole product depends on being frictionless, and would buy nothing
 * — somebody who intends to inflate a log is not stopped by agreeing
 * not to.
 */
export const LOGGING_HONESTY_SHORT =
  "Log what you actually did. Your coach plans the next session from these numbers, so a generous entry comes back as a session that is too hard.";

/** The sharper version, for a screen where somebody else is watching. */
export const LOGGING_HONESTY_SHARED =
  "Log what you actually did. AdimFit has no watch or sensor to check it against, so what you type is the whole picture the person you are connecting sees — and the one your coach programs from.";

/** The full argument, for the privacy page. */
export const LOGGING_HONESTY_REASONS = [
  "Your coach programs from the log and nothing else. It reads your last sessions and prescribes against them, so an entry that flatters you comes back as a session you are not ready for — and then as a week you miss.",
  "Progressive overload is arithmetic. Adding weight to a lift depends on knowing what you actually lifted last time. Wrong numbers in, wrong weight on the bar.",
  "A blank day is more useful to us than a filled-in one. The coach is built to pick up after a gap without making a thing of it. It cannot work around a gap it was told did not happen.",
  "Where you have connected a trainer, gym or health plan, what you logged is all they see. We have no watch or sensor to check it against and we do not claim to — which is exactly why a false entry misleads the one person trying to help you, and nobody else.",
] as const;

/* ── The reporting window ─────────────────────────────────────────── */

/** Longest window a roster read will return, to bound the fan-out. */
export const GRANT_WINDOW_MAX_DAYS = 92;

/** Most granted members one roster read will build. */
export const GRANT_ROSTER_MAX = 60;

/**
 * The window a roster defaults to, as `[from, to]` in yyyy-mm-dd.
 *
 * Fourteen days because that is the horizon somebody acts on — long
 * enough to see a pattern, short enough to fit a phone screen without
 * horizontal scrolling.
 */
export function defaultGrantWindow(today: string): [string, string] {
  return [shiftISO(today, -13), today];
}

/** yyyy-mm-dd shifted by whole days, in UTC so it never drifts. */
export function shiftISO(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/** Every date from `from` to `to` inclusive. Empty if the range inverts. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let cursor = from;
  // Bounded by the window cap so a bad range cannot spin.
  for (let i = 0; i <= GRANT_WINDOW_MAX_DAYS && cursor <= to; i += 1) {
    out.push(cursor);
    cursor = shiftISO(cursor, 1);
  }
  return out;
}

/** yyyy-mm-dd, or null. Used on every date that arrives from a client. */
export function validISODate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  // Rejects 2026-02-31, which passes the regex and is not a day.
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === trimmed ? trimmed : null;
}

/* ── What the member is told about their own grants ────────────────── */

/**
 * One offer to decide on.
 *
 * At most one is ever outstanding, and only for a counterparty that
 * has a claim to ask — a trainer who referred them, or an
 * organisation that enrolled them. An invite nobody can trace to a
 * real relationship is not shown.
 */
export interface GrantInvite {
  /** `partners/{slug}` for a trainer, `organisations/{id}` otherwise. */
  counterpartyId: string;
  kind: GrantKind;
  name: string;
}

export interface GrantConnection {
  counterpartyId: string;
  kind: GrantKind;
  name: string;
  /** ISO timestamp. */
  grantedAt: string;
  displayName: string;
}

export interface GrantState {
  /** The one prompt, or null if there is nothing to ask. */
  invite: GrantInvite | null;
  connections: GrantConnection[];
}
