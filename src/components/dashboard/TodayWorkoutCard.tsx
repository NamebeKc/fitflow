// src/components/dashboard/TodayWorkoutCard.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Play, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers/AuthProvider";
import { ExercisePoster } from "@/components/exercise/ExerciseDemo";
import { resolveDemo } from "@/lib/exercise-demo";
import { loadPlan, type DayPlan } from "@/lib/plans";
import { readActiveSession, sessionProgress } from "@/lib/workout-session";
import { todayISO } from "@/lib/workouts";

/**
 * Today's session on Home, in the Workout tab's visual language — the
 * same title weight, the same poster tiles, the same lime Start — so
 * the two screens read as one product rather than a dashboard bolted to
 * a tracker. Everything here links into /workout; nothing is started
 * from Home itself, so there is one place a session runs.
 */
export function TodayWorkoutCard() {
  const { user } = useAuth();
  const [plan, setPlan] = useState<DayPlan | null | undefined>(undefined);
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const today = todayISO();
    loadPlan(user.uid, today).then((loaded) => {
      if (cancelled) return;
      setPlan(loaded);
      const session = readActiveSession();
      setProgress(session && session.planDate === today ? sessionProgress(session).ratio : null);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const posters = useMemo(
    () =>
      (plan?.exercises ?? [])
        .map((exercise) => resolveDemo(exercise.name))
        .flatMap((demo) => (demo?.kind === "animation" ? [demo.media] : []))
        .slice(0, 4),
    [plan],
  );

  if (plan === undefined) {
    return (
      <div className="rounded-lg border border-rule bg-paper-raised p-5 sm:p-6" aria-busy>
        <Skeleton className="h-3 w-28 rounded bg-paper-sunken" />
        <Skeleton className="mt-3 h-6 w-2/3 rounded bg-paper-sunken" />
        <Skeleton className="mt-5 h-11 w-full rounded-md bg-paper-sunken sm:w-48" />
      </div>
    );
  }

  if (!plan) {
    return (
      <Link
        href="/workout?build=1"
        className="group flex items-center gap-4 rounded-lg border border-dashed border-rule-strong bg-paper-raised p-5 outline-none transition-colors hover:border-moss/40 hover:bg-lime-wash focus-visible:ring-2 focus-visible:ring-moss sm:p-6"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-md border border-moss/25 bg-lime-wash text-moss">
          <Sparkles className="size-5" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">Today&apos;s workout</span>
          <span className="mt-1 block text-[15px] font-semibold tracking-[-0.01em] text-ink">
            Nothing planned — have your coach build a session
          </span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-ink-faint transition-colors group-hover:text-moss" strokeWidth={2} />
      </Link>
    );
  }

  const done = Boolean(plan.completedWorkoutId);
  const inProgress = progress !== null && !done;

  return (
    <section className="flex flex-col gap-5 rounded-lg border border-rule bg-paper-raised p-5 sm:flex-row sm:items-center sm:p-6">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">Today&apos;s workout</p>
        <h2 className="mt-1.5 truncate font-display text-xl font-semibold tracking-[-0.02em] text-ink">{plan.title}</h2>
        <p className="mt-1 flex items-center gap-1.5 font-mono text-xs tabular-nums text-ink-muted">
          <Clock className="size-3" strokeWidth={2} />
          {plan.estimatedMinutes} min · {plan.exercises.length} exercises
          {inProgress && <span className="text-moss">· {Math.round((progress ?? 0) * 100)}% done</span>}
        </p>
      </div>

      {posters.length > 0 && (
        <div className="flex -space-x-2" aria-hidden>
          {posters.map((media) => (
            <span key={media.slug} className="relative size-12 overflow-hidden rounded-md border-2 border-paper-raised bg-white">
              <ExercisePoster media={media} />
            </span>
          ))}
        </div>
      )}

      <Link
        href="/workout"
        className={cn(
          "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-moss",
          done
            ? "border border-moss/25 bg-lime-wash text-moss-deep"
            : "bg-lime text-on-lime hover:bg-lime-press",
        )}
      >
        {done ? (
          <>
            <CheckCircle2 className="size-4" strokeWidth={2.25} />
            Done today
          </>
        ) : (
          <>
            <Play className="size-4 fill-current" strokeWidth={0} />
            {inProgress ? "Continue" : "Start workout"}
          </>
        )}
      </Link>
    </section>
  );
}
