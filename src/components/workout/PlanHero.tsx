// src/components/workout/PlanHero.tsx
"use client";

import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Clock, Flame, ListChecks, Play, Sparkles } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { intensityLabel } from "@/lib/workouts";
import { muscleLabel, type MuscleGroup } from "@/lib/exercise-demo";
import { friendlyDay } from "@/lib/week";
import type { DayPlan } from "@/lib/plans";

interface PlanHeroProps {
  plan: DayPlan;
  muscles: MuscleGroup[];
  /** 0–1 when a live session for this plan is in progress. */
  progress: number | null;
  completed: boolean;
  /** Plans for past days can be read but not started. */
  canStart: boolean;
  onStart: () => void;
}

/**
 * The day's session as one decisive card: what, how long, which
 * muscles, and a single primary action whose label tracks state —
 * Start → Continue (with how far through) → Logged.
 */
export function PlanHero({
  plan,
  muscles,
  progress,
  completed,
  canStart,
  onStart,
}: PlanHeroProps) {
  const prefersReducedMotion = useReducedMotion();
  const inProgress = progress !== null && !completed;
  const percent = Math.round((progress ?? 0) * 100);

  return (
    <motion.section
      key={plan.date}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      aria-labelledby="plan-hero-title"
      className="overflow-hidden rounded-lg border border-rule bg-paper-raised"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
              <Sparkles className="size-3" strokeWidth={2.25} />
              {friendlyDay(plan.date)} · Coach plan
            </p>
            <h2
              id="plan-hero-title"
              className="mt-2 font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]"
            >
              {plan.title}
            </h2>
          </div>
          {completed && (
            <Badge className="shrink-0 gap-1 border-moss/25 bg-lime-wash text-moss-deep" variant="outline">
              <CheckCircle2 className="size-3" strokeWidth={2.5} />
              Done
            </Badge>
          )}
        </div>

        <dl className="grid grid-cols-3 divide-x divide-rule rounded-md border border-rule bg-paper">
          <Stat icon={Clock} label="Duration" value={`${plan.estimatedMinutes} min`} />
          <Stat icon={ListChecks} label="Exercises" value={String(plan.exercises.length)} />
          <Stat icon={Flame} label="Intensity" value={intensityLabel(plan.intensity)} />
        </dl>

        {muscles.length > 0 && (
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">
              Target muscles
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {muscles.map((muscle) => (
                <Badge
                  key={muscle}
                  variant="outline"
                  className="h-6 border-rule bg-paper px-2.5 text-xs text-ink"
                >
                  {muscleLabel(muscle)}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {inProgress && (
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-ink">Workout in progress</span>
              <span className="font-mono text-xs tabular-nums text-moss">{percent}%</span>
            </div>
            <Progress value={percent} aria-label="Session progress" />
          </div>
        )}
      </div>

      <div className="border-t border-rule bg-paper px-5 py-4 sm:px-6">
        {completed ? (
          <p className="flex items-center justify-center gap-2 py-1.5 text-sm font-medium text-moss">
            <CheckCircle2 className="size-4" strokeWidth={2.25} />
            Logged to your history
          </p>
        ) : canStart ? (
          <Button
            onClick={onStart}
            className={cn(
              "h-12 w-full gap-2 rounded-md text-[15px] font-semibold",
              "bg-lime text-on-lime hover:bg-lime-press",
            )}
          >
            <Play className="size-4 fill-current" strokeWidth={0} />
            {inProgress ? "Continue workout" : "Start workout"}
          </Button>
        ) : (
          <div className="flex flex-col items-center gap-2 py-0.5 text-center">
            <p className="text-sm text-ink-muted">This day has passed without a logged session.</p>
            <Link
              href="/workout?tab=history"
              className="text-sm font-medium text-moss underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-moss"
            >
              Did you train? Log it in History
            </Link>
          </div>
        )}
      </div>
    </motion.section>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-1 px-3 py-3 sm:px-4">
      <dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
        <Icon className="size-3" strokeWidth={2} />
        {label}
      </dt>
      <dd className="truncate text-[15px] font-semibold tabular-nums tracking-[-0.01em] text-ink">
        {value}
      </dd>
    </div>
  );
}
