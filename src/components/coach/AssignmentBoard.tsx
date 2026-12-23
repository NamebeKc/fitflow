// src/components/coach/AssignmentBoard.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { UserRound } from "lucide-react";

import { track } from "@/lib/analytics";
import { PlanCard } from "@/components/coach/PlanCard";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  assignmentAsPlan,
  loadUpcomingAssignments,
  type CoachAssignment,
} from "@/lib/assignments";
import { planToNotes } from "@/lib/plans";
import { addWorkout, todayISO, type WorkoutEntry } from "@/lib/workouts";

/**
 * ── WHAT YOUR TRAINER SET ───────────────────────────────────────────
 * Upcoming assignments, rendered with the SAME card the AI coach's
 * plans use — because the thing a person does with either is
 * identical: read the list, tick it off, log it. The only difference
 * the card carries is a line naming who set it, which is the one
 * difference that matters.
 *
 * RENDERS NOTHING AT ALL when there are no assignments, including
 * while loading on an account that will never have any. A skeleton
 * shown to every user for a feature almost none of them use is just a
 * flicker on the dashboard.
 *
 * COMPLETION IS DERIVED from the workouts already loaded by the
 * dashboard — a session logged on that date settles the card. See the
 * note at the top of `lib/assignments.ts` for why it is not stored.
 */
export function AssignmentBoard({
  workouts,
}: {
  workouts: WorkoutEntry[];
}) {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const [assignments, setAssignments] = useState<CoachAssignment[] | null>(null);
  const [justLogged, setJustLogged] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadUpcomingAssignments(user.uid).then((found) => {
      if (active) setAssignments(found);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const loggedDates = new Set([
    ...workouts.map((workout) => workout.date),
    ...justLogged,
  ]);

  const log = useCallback(
    async (date: string) => {
      if (!user || !assignments) return;
      const assignment = assignments.find((item) => item.date === date);
      if (!assignment) return;

      const entry: WorkoutEntry = {
        id: crypto.randomUUID(),
        activity: assignment.activity,
        title: assignment.title,
        date: assignment.date || todayISO(),
        durationMin: assignment.estimatedMinutes,
        intensity: assignment.intensity,
        notes: planToNotes(assignmentAsPlan(assignment)),
        createdAt: new Date().toISOString(),
      };

      track("assignment_logged", {
        partner: assignment.partnerSlug,
        activity: assignment.activity,
        exercise_count: assignment.exercises.length,
      });
      // The same event the log form and the coach card fire, so
      // "sessions logged" stays one number however it was entered.
      track("workout_log_completed", {
        activity: assignment.activity,
        intensity: assignment.intensity,
        duration_min: assignment.estimatedMinutes,
        source: "trainer_assignment",
      });

      await addWorkout(user.uid, entry);
      setJustLogged((prev) => new Set(prev).add(assignment.date));
    },
    [user, assignments],
  );

  if (assignments === null) return null;
  if (assignments.length === 0) return null;

  const trainerName = assignments[0].trainerName;

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      aria-labelledby="assignment-board-heading"
      className="rounded-lg border border-rule bg-paper-raised p-6"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-7 items-center justify-center rounded-full bg-lime-wash">
          <UserRound className="size-3.5 text-moss" strokeWidth={2.25} />
        </span>
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
            From {trainerName}
          </p>
          <h2
            id="assignment-board-heading"
            className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-ink"
          >
            {assignments.length === 1
              ? "Your next session"
              : `Your next ${assignments.length} sessions`}
          </h2>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {assignments.map((assignment) => (
          <div key={assignment.date}>
            {assignment.note && (
              <p className="mb-2 rounded-md border border-rule bg-paper-sunken px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-muted">
                <span className="text-ink">{trainerName}:</span>{" "}
                {assignment.note}
              </p>
            )}
            <PlanCard
              plan={assignmentAsPlan(assignment)}
              completed={loggedDates.has(assignment.date)}
              onLog={(plan) => log(plan.date)}
            />
          </div>
        ))}
      </div>
    </motion.section>
  );
}
