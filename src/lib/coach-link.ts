// src/lib/coach-link.ts
import type { ActivityId } from "@/lib/profile";
import type { IntensityId } from "@/lib/workouts";
import type { PlanExercise } from "@/lib/plans";

/**
 * ── THE COACHING CONNECTION ──────────────────────────────────────────
 * A trainer who referred someone can, with that person's explicit
 * permission, see whether they trained and set what they should train
 * next. This file is the contract: what the connection is, what it
 * discloses, and what it never does.
 *
 * ── ATTRIBUTION IS NOT CONSENT ───────────────────────────────────────
 * The single most important line here. A trainee tapping a trainer's
 * link is a marketing fact; it authorises a bounty, not a disclosure.
 * Every other partner surface in this codebase is built on that
 * distinction — `partner-stats.ts` says it outright: "The people who
 * arrived through a partner's link did not agree to be identified to
 * that partner."
 *
 * So the link that lets Sam see Tolu's log is a SECOND, SEPARATE act:
 * Tolu is shown exactly what would be shared, by name, and taps
 * Connect. Nothing is shared before that tap, declining is final, and
 * disconnecting is one tap in the profile and takes effect instantly.
 *
 * ── WHY THIS IS WORTH THE RISK AT ALL ────────────────────────────────
 * Because the pilot said so. The only mechanism that ever produced
 * sustained logging was a human being paying attention — the WhatsApp
 * group, not the product. See claude/adimfit-pilot-cohort-analysis.md.
 * A trainer with twenty connected clients is that mechanism, at a
 * cost of 10% of a renewal rather than a founder's evenings.
 *
 * ── AND WHY IT IS STILL DANGEROUS ────────────────────────────────────
 * The consumer product depends on honest logging. The PRD already
 * ruled on the identical corporate case: if users believe someone can
 * see their sessions, they log less or log falsely, destroying the
 * retention metric the whole thing rests on. The difference here is
 * consent and audience — a coach you chose, not an employer — and the
 * mitigation is that this stays opt-in on BOTH sides and discloses
 * the narrowest set of fields that makes coaching possible.
 * ─────────────────────────────────────────────────────────────────────
 */

/**
 * ── WHAT A CONNECTED TRAINER SEES ───────────────────────────────────
 * Written as data because it is shown to the trainee verbatim before
 * they connect, and because a list in prose drifts from the code that
 * implements it. If a field is added to the payload and not to this
 * array, the consent screen stops being true — so the roster builder
 * is the only place that may widen it, and it must change this too.
 */
export const COACH_SHARES = [
  "The name you choose below — not your email",
  "Which days you logged a session, and which you did not",
  "What you logged: activity, how long, how hard, and your sets and reps",
  "Your goal, where you train, and what equipment you have",
] as const;

/**
 * ── WHAT IT NEVER SEES, EVEN CONNECTED ──────────────────────────────
 * Also shown verbatim. Weight, height and BMI are excluded on
 * purpose: a trainer does not need them to program, and body data is
 * the fastest way to make someone stop logging. Blood pressure sits
 * behind its own consent story in `firestore.rules` and is not part
 * of this one. Chat is excluded because a coach reading what you told
 * the AI in private is not coaching.
 */
export const COACH_NEVER_SHARES = [
  "Your email address",
  "Your weight, height or body measurements",
  "Your blood pressure",
  "Anything you say to your AI coach",
] as const;

/** Longest window the roster will return, to bound the per-client fan-out. */
export const COACH_WINDOW_MAX_DAYS = 92;

/** Most connected clients one roster read will build. */
export const COACH_ROSTER_MAX = 60;

/** Most dates one assignment call may write per client. */
export const COACH_ASSIGN_MAX_DATES = 14;

/** Most clients one assignment call may cover. */
export const COACH_ASSIGN_MAX_CLIENTS = 40;

/** Most exercises in one assignment — the same ceiling `plans.ts` uses. */
export const COACH_ASSIGN_MAX_EXERCISES = 12;

/* ── What the trainer is served ───────────────────────────────────── */

/**
 * One day for one client.
 *
 * Absence is a day with `trained: false`, not a missing entry: the
 * grid is the point, and a trainer scanning for gaps should not have
 * to infer them. Nothing is stored per empty day — see
 * `buildCoachRoster`, which derives the whole window from the log.
 */
export interface CoachClientDay {
  /** yyyy-mm-dd. */
  date: string;
  trained: boolean;
  /** Present only when they trained. Several sessions in a day are joined. */
  summary: string | null;
  durationMin: number;
  /** "Squat 3 × 10 @ 60kg" lines, flattened across the day's sessions. */
  strength: string[];
  /** True when this trainer has set work for that date. */
  assigned: boolean;
}

/** The programming context, and nothing beyond it. */
export interface CoachClientSetup {
  goals: string[];
  activities: string[];
  environment: string[];
  equipment: string[];
}

export interface CoachClient {
  /**
   * An opaque handle, generated per connection.
   *
   * NOT the uid, and not derived from it. Every other partner payload
   * in this codebase is forbidden from carrying a uid and this one
   * keeps that rule: the trainer addresses a client by a random
   * reference, and the server maps it back. A trainer who leaks their
   * dashboard leaks nothing that identifies a person anywhere else.
   */
  clientRef: string;
  displayName: string;
  /** ISO timestamp. */
  connectedAt: string;
  sessions: number;
  lastTrainedAt: string | null;
  days: CoachClientDay[];
  setup: CoachClientSetup | null;
}

export interface CoachRoster {
  slug: string;
  trainerName: string;
  /** False until the trainer turns coaching on — see the route. */
  coachingEnabled: boolean;
  /**
   * The share of each renewal, served from the server rather than
   * read from a constant in the browser.
   *
   * `RENEWAL_SHARE_PERCENT` is overridable by an env var that is not
   * `NEXT_PUBLIC_`, so a client component importing it would silently
   * fall back to the default and print a number the ledger does not
   * pay. Any figure a partner reads has to come from the same process
   * that computes the money.
   */
  renewalSharePercent: number;
  /** yyyy-mm-dd, inclusive. */
  from: string;
  to: string;
  clients: CoachClient[];
  /**
   * Referred people who have not answered the prompt yet. A count,
   * never a list — someone who has not consented is not a row.
   */
  awaiting: number;
  /** Referred people who said no. A count, for the same reason. */
  declined: number;
}

/* ── What the trainee is served ───────────────────────────────────── */

export interface CoachInvite {
  partnerSlug: string;
  trainerName: string;
}

export interface CoachConnection {
  partnerSlug: string;
  trainerName: string;
  connectedAt: string;
  displayName: string;
}

export interface CoachLinkState {
  /** The one prompt, or null if there is nothing to ask. */
  invite: CoachInvite | null;
  connections: CoachConnection[];
}

/* ── Assignment ───────────────────────────────────────────────────── */

/**
 * Work a trainer set for a given day.
 *
 * ── WHY THIS IS NOT A `DayPlan` ─────────────────────────────────────
 * Both are one-document-per-date prescriptions and it is tempting to
 * share the collection. They must not: `users/{uid}/plans/{date}` is
 * written by the browser from the AI coach's `<plan>` block, and a
 * trainer writing there would be silently overwritten the next time
 * the coach prescribed anything — or would silently overwrite it.
 * Whoever wrote last would win, which is not a model of anything.
 *
 * So the trainer owns `users/{uid}/assignments/{date}` and the AI owns
 * `plans/{date}`. The coach is TOLD about the assignment and treats it
 * as the session of record — see the chat route — which is the
 * resolution of the ownership question rather than a dodge of it: a
 * human coach's prescription outranks the model's, and the model's job
 * becomes fitting it around the person's week.
 *
 * `exercises` deliberately reuses `PlanExercise` so one card component
 * renders both.
 */
export interface CoachAssignment {
  /** yyyy-mm-dd — also the document id, so one assignment per day. */
  date: string;
  title: string;
  activity: ActivityId;
  intensity: IntensityId;
  estimatedMinutes: number;
  exercises: PlanExercise[];
  note: string | null;
  partnerSlug: string;
  trainerName: string;
  /** ISO timestamp. */
  assignedAt: string;
  /**
   * Set when the same assignment went to several clients at once, so
   * "the group did Tuesday's session" is answerable later.
   */
  groupId: string | null;
}

/**
 * The window a roster read defaults to, as `[from, to]` in yyyy-mm-dd.
 *
 * Fourteen days because that is the horizon a trainer actually acts
 * on — long enough to see a pattern, short enough to fit a phone
 * screen without horizontal scrolling.
 */
export function defaultCoachWindow(today: string): [string, string] {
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
  for (let i = 0; i <= COACH_WINDOW_MAX_DAYS && cursor <= to; i += 1) {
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
