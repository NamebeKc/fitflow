// src/lib/coach-link.ts
import type { ActivityId } from "@/lib/profile";
import type { IntensityId } from "@/lib/workouts";
import type { PlanExercise } from "@/lib/plans";
import type { GrantMember } from "@/lib/data-grants";

/**
 * ── THE TRAINER-SPECIFIC HALF OF THE COACHING CONNECTION ────────────
 * Consent, disclosure scopes and revocation are generic and live in
 * `data-grants.ts`, which a gym and an HMO share. What is left here
 * is the one thing only a trainer can do: set the work.
 *
 * `GRANT_SCOPES.trainer.canAssign` is the flag that decides it, so a
 * gym or health plan cannot reach the assignment route however its
 * grant is shaped.
 * ─────────────────────────────────────────────────────────────────────
 */

/** Most dates one assignment call may write per client. */
export const COACH_ASSIGN_MAX_DATES = 14;

/** Most clients one assignment call may cover. */
export const COACH_ASSIGN_MAX_CLIENTS = 40;

/** Most exercises in one assignment — the same ceiling `plans.ts` uses. */
export const COACH_ASSIGN_MAX_EXERCISES = 12;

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
  /** `partners/{slug}`. */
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
 * What the trainer dashboard is served.
 *
 * `clients` are `GrantMember`s projected through the trainer scope —
 * the same objects a gym dashboard would receive through a narrower
 * one. Every field on them is optional by design, so a surface that
 * reads sets and reps without checking is a compile error rather than
 * a disclosure assumption.
 */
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
  clients: GrantMember[];
  /**
   * Referred people who have not answered the prompt yet. A count,
   * never a list — someone who has not consented is not a row.
   */
  awaiting: number;
  /** Referred people who said no. A count, for the same reason. */
  declined: number;
}
