// src/components/workout/PlanExerciseList.tsx
"use client";

import { useMemo } from "react";
import { ChevronRight, Dumbbell } from "lucide-react";

import { resolveDemo } from "@/lib/exercise-demo";
import { equipmentLabel } from "@/lib/exercise-library";
import { parsePrescription } from "@/lib/workout-session";
import type { PlanExercise } from "@/lib/plans";
import { ExerciseVideoLink } from "@/components/coach/ExerciseVideoLink";
import { ExerciseDemoDialog, ExercisePoster } from "@/components/exercise/ExerciseDemo";

interface PlanExerciseListProps {
  exercises: PlanExercise[];
}

/**
 * The session, one row per movement, each led by a picture of it.
 *
 * A row with an animation IS the trigger — the whole 72px row opens the
 * demo, not a 40px icon in its corner. Rows without one stay static and
 * keep the YouTube tile, so nothing regresses for movements the pack
 * does not cover yet.
 */
export function PlanExerciseList({ exercises }: PlanExerciseListProps) {
  return (
    <section aria-labelledby="exercise-list-title" className="rounded-lg border border-rule bg-paper-raised">
      <div className="flex items-baseline justify-between px-5 pb-1 pt-5 sm:px-6">
        <h3 id="exercise-list-title" className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">
          Exercises
        </h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
          Tap to see how
        </span>
      </div>
      <ol className="divide-y divide-rule px-2 pb-2 sm:px-3">
        {exercises.map((exercise, index) => (
          <ExerciseRow key={`${exercise.name}-${index}`} exercise={exercise} index={index} />
        ))}
      </ol>
    </section>
  );
}

function ExerciseRow({ exercise, index }: { exercise: PlanExercise; index: number }) {
  const demo = useMemo(() => resolveDemo(exercise.name), [exercise.name]);
  const summary = useMemo(() => prescriptionSummary(exercise.prescription), [exercise.prescription]);

  const body = (
    <>
      <span className="relative size-14 shrink-0 overflow-hidden rounded-md border border-rule bg-white">
        {demo?.kind === "animation" ? (
          <ExercisePoster media={demo.media} />
        ) : (
          <span className="flex size-full items-center justify-center bg-paper-sunken font-mono text-sm tabular-nums text-ink-muted">
            {String(index + 1).padStart(2, "0")}
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[15px] font-medium tracking-[-0.01em] text-ink">
          {exercise.name}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-xs tabular-nums text-moss">
          {summary}
          {demo?.kind === "animation" && (
            <span className="flex items-center gap-1 text-ink-muted">
              <span aria-hidden>·</span>
              <Dumbbell className="size-3" strokeWidth={2} />
              {equipmentLabel(demo.media.equipment)}
            </span>
          )}
        </span>
        {exercise.note && (
          <span className="mt-1 block truncate text-xs text-ink-muted">{exercise.note}</span>
        )}
      </span>
    </>
  );

  if (demo?.kind === "animation") {
    return (
      <li>
        <ExerciseDemoDialog
          media={demo.media}
          className="flex w-full items-center gap-3.5 rounded-md px-3 py-3 outline-none transition-colors hover:bg-paper-sunken focus-visible:ring-2 focus-visible:ring-moss"
        >
          {body}
          <ChevronRight className="size-4 shrink-0 text-ink-faint" strokeWidth={2} />
        </ExerciseDemoDialog>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3.5 px-3 py-3">
      {body}
      {demo?.kind === "video" && <ExerciseVideoLink video={demo.video} compact />}
    </li>
  );
}

/** "3 × 12" → "3 sets · 12 reps"; anything unparsed is shown verbatim. */
function prescriptionSummary(prescription: string): string {
  const parsed = parsePrescription(prescription);
  const sets = `${parsed.sets} ${parsed.sets === 1 ? "set" : "sets"}`;
  const load = parsed.weightKg ? ` @ ${parsed.weightKg}kg` : "";
  if (parsed.reps) return `${sets} · ${parsed.reps} reps${load}`;
  if (parsed.seconds) {
    const time = parsed.seconds >= 120 && parsed.seconds % 60 === 0
      ? `${parsed.seconds / 60} min`
      : `${parsed.seconds}s`;
    return parsed.sets > 1 ? `${sets} · ${time}` : time;
  }
  return prescription;
}
