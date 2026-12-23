// src/components/onboarding/OnboardingEssentials.tsx
"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { QuestionArt } from "@/components/onboarding/OnboardingArt";
import {
  ACTIVITIES,
  ENVIRONMENTS,
  EQUIPMENT,
  GOALS,
  MAX_GOALS,
  needsEquipmentQuestion,
  type ActivityId,
  type EnvironmentId,
  type EquipmentId,
  type GoalId,
} from "@/lib/profile";

/**
 * ── THE FACTS THE COACH NEEDS, STILL IN THE CONVERSATION ────────────
 * Name, age, weight, goals, activities and where they train. None of
 * it is optional — a coach that does not know somebody's equipment
 * prescribes a cable machine to a person in a bedroom — and all of it
 * used to be collected by handing the person off to the old
 * four-step wizard the moment the interesting part finished.
 *
 * THAT HANDOFF WAS THE PROBLEM. Five screens of something answering
 * you, and then a form. The tested verdict was "very limited", and it
 * was right: the conversation stopped exactly where it had earned the
 * right to keep going, and the last thing before the price was
 * paperwork.
 *
 * So these are the same screens as the questions: one idea each, the
 * same week graphic, the same type, a line of coach voice on every
 * one. They are not dressed-up form fields — the coach's line on each
 * says why it is asking, which is the thing a form never does.
 *
 * ── STILL SHORT ─────────────────────────────────────────────────────
 * Four screens, not seven. Name and the two numbers share one because
 * nobody needs a screen to type their name. Height is optional and
 * says so. The last screen is skippable outright: a blocked signup
 * costs more than an imperfect plan, and the coach can ask later.
 * ─────────────────────────────────────────────────────────────────────
 */

export interface EssentialsValue {
  firstName: string;
  age: number;
  weightKg: number;
  heightCm?: number;
  goals: GoalId[];
  activities: ActivityId[];
  environment: EnvironmentId[];
  equipment: EquipmentId[];
}

/** The screens, in order. Used for the progress bar's arithmetic. */
export const ESSENTIAL_STEPS = ["basics", "goals", "activities", "place"] as const;
export type EssentialStep = (typeof ESSENTIAL_STEPS)[number];

export function EssentialsScreen({
  step,
  value,
  firstName,
  onChange,
  onNext,
}: {
  step: EssentialStep;
  value: EssentialsValue;
  /** Their name once given, so later screens can use it. */
  firstName: string;
  onChange: (next: Partial<EssentialsValue>) => void;
  onNext: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const askEquipment = needsEquipmentQuestion(value.environment);

  const copy = COPY[step];
  const valid = isValid(step, value);

  return (
    <motion.div
      key={step}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="pt-9"
    >
      <QuestionArt kind="vision" />

      <h1 className="mt-7 text-[26px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[30px]">
        {typeof copy.prompt === "function" ? copy.prompt(firstName) : copy.prompt}
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
        {copy.sub}
      </p>

      <div className="mt-8">
        {step === "basics" && (
          <div className="space-y-3">
            <Field label="What should I call you?">
              <input
                type="text"
                value={value.firstName}
                maxLength={40}
                autoComplete="given-name"
                onChange={(e) => onChange({ firstName: e.target.value })}
                placeholder="First name"
                className={INPUT}
              />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Age">
                <input
                  type="number"
                  inputMode="numeric"
                  value={value.age || ""}
                  onChange={(e) => onChange({ age: Number(e.target.value) })}
                  className={INPUT}
                />
              </Field>
              <Field label="Weight (kg)">
                <input
                  type="number"
                  inputMode="numeric"
                  value={value.weightKg || ""}
                  onChange={(e) => onChange({ weightKg: Number(e.target.value) })}
                  className={INPUT}
                />
              </Field>
              <Field label="Height (cm)" optional>
                <input
                  type="number"
                  inputMode="numeric"
                  value={value.heightCm || ""}
                  onChange={(e) =>
                    onChange({ heightCm: Number(e.target.value) || undefined })
                  }
                  className={INPUT}
                />
              </Field>
            </div>
          </div>
        )}

        {step === "goals" && (
          <Choices
            options={GOALS}
            selected={value.goals}
            max={MAX_GOALS}
            onToggle={(id) =>
              onChange({ goals: toggle(value.goals, id as GoalId, MAX_GOALS) })
            }
          />
        )}

        {step === "activities" && (
          <Choices
            options={ACTIVITIES}
            selected={value.activities}
            onToggle={(id) =>
              onChange({
                activities: toggle(value.activities, id as ActivityId),
              })
            }
          />
        )}

        {step === "place" && (
          <div className="space-y-6">
            <Choices
              options={ENVIRONMENTS}
              selected={value.environment}
              onToggle={(id) =>
                onChange({
                  environment: toggle(value.environment, id as EnvironmentId),
                })
              }
            />
            {askEquipment && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="overflow-hidden"
              >
                <p className="mb-3 text-[14px] leading-relaxed text-ink-muted">
                  And what have you got to train with? It will never prescribe
                  something you do not own.
                </p>
                <Choices
                  options={EQUIPMENT}
                  selected={value.equipment}
                  onToggle={(id) =>
                    onChange({
                      equipment: toggle(value.equipment, id as EquipmentId),
                    })
                  }
                />
              </motion.div>
            )}
          </div>
        )}
      </div>

      <div className="mt-8 flex items-center gap-3">
        <button
          type="button"
          onClick={onNext}
          disabled={!valid}
          className="flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-3.5 text-[15px] font-semibold text-on-lime outline-none transition-all hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px disabled:opacity-40"
        >
          Continue
          <ArrowRight className="size-4" strokeWidth={2.5} />
        </button>
        {step === "place" && (
          <button
            type="button"
            onClick={onNext}
            className="text-[13px] text-ink-faint outline-none transition-colors hover:text-ink-muted"
          >
            Skip — my coach can ask later
          </button>
        )}
      </div>
    </motion.div>
  );
}

/* ── Copy ─────────────────────────────────────────────────────────── */

const COPY: Record<
  EssentialStep,
  { prompt: string | ((name: string) => string); sub: string }
> = {
  basics: {
    prompt: "Now the boring bit, quickly",
    sub: "Age and weight set where your loads start. Nothing here is shown to anyone.",
  },
  goals: {
    prompt: (name) => (name ? `What are you training for, ${name}?` : "What are you training for?"),
    sub: "Pick one or two. The first one shapes how each session is built.",
  },
  activities: {
    prompt: "What do you actually enjoy?",
    sub: "Not what you think you should do — what you would still be doing in week six.",
  },
  place: {
    prompt: "Last one. Where will you train?",
    sub: "Pick everywhere that applies. Travel counts.",
  },
};

/* ── Validation ───────────────────────────────────────────────────── */

export function isValid(step: EssentialStep, v: EssentialsValue): boolean {
  if (step === "basics") {
    return (
      v.firstName.trim().length >= 2 &&
      Number.isFinite(v.age) &&
      v.age >= 13 &&
      v.age <= 100 &&
      Number.isFinite(v.weightKg) &&
      v.weightKg >= 30 &&
      v.weightKg <= 300 &&
      (!v.heightCm || (v.heightCm >= 100 && v.heightCm <= 250))
    );
  }
  if (step === "goals") return v.goals.length > 0;
  if (step === "activities") return v.activities.length > 0;
  // `place` is skippable by design — see the header.
  return true;
}

/* ── Bits ─────────────────────────────────────────────────────────── */

const INPUT =
  "mt-1.5 w-full rounded-md border border-rule bg-paper px-3.5 py-3 text-[15px] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-moss focus-visible:ring-2 focus-visible:ring-moss";

function toggle<T extends string>(list: T[], id: T, max?: number): T[] {
  if (list.includes(id)) return list.filter((item) => item !== id);
  if (max && list.length >= max) return [...list.slice(1), id];
  return [...list, id];
}

function Field({
  label,
  optional,
  children,
}: {
  label: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
        {label}
        {optional && <span className="ml-1 normal-case tracking-normal">(optional)</span>}
      </span>
      {children}
    </label>
  );
}

function Choices({
  options,
  selected,
  max,
  onToggle,
}: {
  options: readonly { id: string; label: string }[];
  selected: string[];
  max?: number;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="space-y-2.5">
      {options.map((option) => {
        const on = selected.includes(option.id);
        const full = Boolean(max && selected.length >= max && !on);
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onToggle(option.id)}
            aria-pressed={on}
            className={cn(
              "flex w-full items-center gap-4 rounded-lg border px-5 py-4 text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px",
              on
                ? "border-moss bg-lime-wash"
                : "border-rule bg-paper-raised hover:border-moss/40 hover:bg-paper-sunken",
              // Still tappable when the cap is reached: it swaps the
              // oldest choice out. Disabling it would leave somebody
              // tapping a dead button with no explanation.
              full && "opacity-70",
            )}
          >
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                on ? "border-moss bg-moss text-paper" : "border-rule text-transparent",
              )}
            >
              <Check className="size-3" strokeWidth={3} aria-hidden />
            </span>
            <span className="min-w-0 flex-1 text-[15px] leading-snug text-ink">
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
