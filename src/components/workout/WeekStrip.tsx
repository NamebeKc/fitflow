// src/components/workout/WeekStrip.tsx
"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import type { WeekDay } from "@/lib/week";

export type DayStatus = "none" | "planned" | "done";

interface WeekStripProps {
  days: WeekDay[];
  selected: string;
  statusFor: (iso: string) => DayStatus;
  onSelect: (iso: string) => void;
}

/**
 * Seven tappable days, Monday first.
 *
 * Three states and only three: nothing, a plan waiting (moss dot), and
 * trained (lime check). The selected day is the one inked cell — the
 * same "one accent marks where you are" rule the sidebar follows.
 */
export function WeekStrip({ days, selected, statusFor, onSelect }: WeekStripProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label="Choose a day this week"
      className="grid grid-cols-7 gap-1.5 sm:gap-2"
    >
      {days.map((day) => {
        const isSelected = day.iso === selected;
        const status = statusFor(day.iso);

        return (
          <button
            key={day.iso}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-label={`${day.short} ${day.dayOfMonth}${
              status === "done" ? ", trained" : status === "planned" ? ", session planned" : ""
            }`}
            onClick={() => onSelect(day.iso)}
            className={cn(
              "relative flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-md border px-1 py-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-moss",
              isSelected
                ? "border-ink text-paper"
                : "border-rule bg-paper-raised text-ink hover:border-rule-strong",
              !isSelected && day.isPast && status !== "done" && "text-ink-muted",
            )}
          >
            {isSelected && (
              <motion.span
                layoutId="week-strip-selected"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 420, damping: 34 }
                }
                className="absolute inset-0 rounded-md bg-ink"
                aria-hidden
              />
            )}

            <span
              className={cn(
                "relative font-mono text-[10px] uppercase tracking-[0.12em]",
                isSelected ? "text-paper/70" : "text-ink-muted",
              )}
            >
              {day.short.slice(0, 3)}
            </span>
            <span className="relative text-lg font-semibold leading-none tabular-nums tracking-[-0.02em]">
              {day.dayOfMonth}
            </span>

            <span className="relative flex h-3.5 items-center justify-center" aria-hidden>
              {status === "done" ? (
                <span className="flex size-3.5 items-center justify-center rounded-full bg-lime text-on-lime">
                  <Check className="size-2.5" strokeWidth={3.5} />
                </span>
              ) : status === "planned" ? (
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isSelected ? "bg-lime" : "bg-moss",
                  )}
                />
              ) : day.isToday && !isSelected ? (
                <span className="h-0.5 w-3 rounded-full bg-ink/30" />
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
