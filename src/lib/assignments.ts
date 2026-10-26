// src/lib/assignments.ts
import { collection, getDocs, query, where } from "firebase/firestore";

import { db } from "@/lib/firebase";
import type { CoachAssignment } from "@/lib/coach-link";
import type { DayPlan } from "@/lib/plans";
import { todayISO } from "@/lib/workouts";

/**
 * ── THE TRAINEE'S SIDE OF AN ASSIGNMENT ─────────────────────────────
 * Read-only, and that is enforced in `firestore.rules`, not merely
 * observed here: `users/{uid}/assignments` allows the owner to read
 * and nobody to write. The trainer writes through
 * `/api/coach/assign`, under the Admin SDK, after re-checking the
 * consent record.
 *
 * WHY THE TRAINEE CANNOT WRITE THEIR OWN. An assignment is a
 * statement about what someone else prescribed. A client who could
 * edit it could show their trainer a session the trainer never set,
 * which turns the trainer's dashboard into fiction. What the trainee
 * controls is the LOG — self-reported, and described to the trainer
 * as self-reported — and whether the connection exists at all.
 *
 * COMPLETION IS DERIVED, NOT STORED. Whether an assignment was done
 * is answered by asking whether a workout exists on that date, the
 * same way the dashboard's week strip works. The alternative — a
 * `completedWorkoutId` the trainee writes back — would need a write
 * path into this collection and would still be self-reported. Same
 * truth, one fewer rule, no exception to the one above.
 * ─────────────────────────────────────────────────────────────────────
 */

export type { CoachAssignment } from "@/lib/coach-link";

/**
 * Assignments from today onwards.
 *
 * Past assignments are not fetched: a session you were set last
 * Tuesday is history, and surfacing it as something to do is how an
 * app starts nagging. The trainer's own dashboard is where the past
 * is read.
 */
export async function loadUpcomingAssignments(
  uid: string,
): Promise<CoachAssignment[]> {
  try {
    const snapshot = await getDocs(
      query(
        collection(db, "users", uid, "assignments"),
        where("date", ">=", todayISO()),
      ),
    );
    return snapshot.docs
      .map((doc) => doc.data() as CoachAssignment)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  } catch (error) {
    // An unreadable assignment must never break the dashboard. The
    // AI coach's plan is still there and still the main path.
    console.error("[assignments] Load failed:", error);
    return [];
  }
}

/**
 * Presents an assignment in the shape `PlanCard` already renders.
 *
 * NOT A CONVERSION OF THE RECORD — nothing is written back in this
 * shape. It exists so that one card component renders both a coach's
 * plan and a trainer's assignment, because the thing a person does
 * with either is identical: read the list, tick it off, log it. A
 * second card component would drift from the first within a month.
 *
 * `completedWorkoutId` is left null; the caller passes `completed`
 * separately, derived from the log. See the note at the top.
 */
export function assignmentAsPlan(assignment: CoachAssignment): DayPlan {
  return {
    date: assignment.date,
    title: assignment.title,
    activity: assignment.activity,
    estimatedMinutes: assignment.estimatedMinutes,
    intensity: assignment.intensity,
    exercises: assignment.exercises,
    createdAt: assignment.assignedAt,
    completedWorkoutId: null,
  };
}
