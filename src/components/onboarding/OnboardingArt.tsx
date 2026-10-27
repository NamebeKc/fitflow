// src/components/onboarding/OnboardingArt.tsx
"use client";

import { motion, useReducedMotion } from "framer-motion";

import { cn } from "@/lib/utils";
import type { OnboardingIcon } from "@/lib/onboarding-script";

/**
 * ── THE ONBOARDING'S VISUAL LANGUAGE ────────────────────────────────
 * Drawn here in SVG rather than loaded as assets: nothing to host,
 * nothing to wait for on a Lagos 3G connection, both themes for free
 * because every stroke is `currentColor`, and a change takes seconds.
 *
 * ── ONE MOTIF, NOT TWENTY ILLUSTRATIONS ─────────────────────────────
 * Every large graphic here is the same object — a seven-cell week —
 * in a different state. A filled run, a run with a hole in it, a week
 * that reorders itself, a week being built. That is deliberate: the
 * app's dashboard already draws the week as seven dots, so the
 * onboarding is showing the person the thing they will actually look
 * at every day rather than stock imagery of somebody else's gym.
 *
 * It also means the graphics argue. The question about a week falling
 * apart is illustrated by a week falling apart, and the answer is the
 * same week continuing past the gap — which is precisely the product
 * claim. A photograph of a woman with a kettlebell would say nothing.
 *
 * ── NO PEOPLE, AND THAT IS A DECISION ───────────────────────────────
 * Illustrated or photographed figures force a body type, an age, a
 * skin tone and a gym onto a screen whose whole job is to say "this
 * adapts to you". Every wrong guess is a reason to close the tab, and
 * on this product's first screen the audience ranges from somebody
 * who has never trained to a former athlete with no gym access.
 *
 * ── MOTION IS GATED ON prefers-reduced-motion ───────────────────────
 * Throughout, and not as a courtesy: the blueprint sequence animates
 * for several seconds, and an unskippable animation is exactly what a
 * person with vestibular sensitivity cannot sit through.
 * ─────────────────────────────────────────────────────────────────────
 */

/* ── Small icons, beside each option ──────────────────────────────── */

/**
 * Twenty-three one-line marks.
 *
 * Deliberately crude in the sense that matters: one stroke weight, one
 * grid, no fills, no colour of their own. They are punctuation for a
 * sentence, and an option list where every row carries a detailed
 * illustration is a list nobody reads.
 */
const ICON_PATHS: Record<OnboardingIcon, React.ReactNode> = {
  clock: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l3 2" />
    </>
  ),
  battery: (
    <>
      <rect x="2" y="6" width="13" height="8" rx="2" />
      <path d="M17 9v2" />
      <path d="M5 9v2" />
    </>
  ),
  compass: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M12.5 7.5 11 11l-3.5 1.5L9 9z" />
    </>
  ),
  yawn: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M7.5 8.5h.01M12.5 8.5h.01" />
      <ellipse cx="10" cy="13" rx="2" ry="1.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="14" height="12" rx="2" />
      <path d="M3 9h14M7 3v3M13 3v3" />
      <path d="M8 12.5l4 2.5M12 12.5l-4 2.5" />
    </>
  ),
  chain: (
    <>
      <path d="M8 6H6a3 3 0 0 0 0 6h1" />
      <path d="M12 14h2a3 3 0 0 0 0-6h-1" />
      <path d="M9 10h2" strokeDasharray="1 2" />
    </>
  ),
  dumbbell: (
    <>
      <rect x="2.5" y="6.5" width="3" height="7" rx="1.2" />
      <rect x="14.5" y="6.5" width="3" height="7" rx="1.2" />
      <path d="M5.5 10h9" strokeWidth={2} />
    </>
  ),
  layers: (
    <>
      <path d="M10 3 3 7l7 4 7-4z" />
      <path d="M3 11.5 10 15.5l7-4" />
    </>
  ),
  shirt: (
    <>
      <path d="M7.5 3 4 5l1 3 1.5-.8V17h7V7.2L15 8l1-3-3.5-2" />
      <path d="M7.5 3a2.5 2.5 0 0 0 5 0" />
    </>
  ),
  lungs: (
    <>
      <path d="M3 16h3v-3h3.5v-3H13V7h4" />
      <path d="M14.5 5 17 7l-2.5 2" />
    </>
  ),
  head: (
    <>
      <path d="M12.5 17v-3l2-1.2-1.2-3.3A4.8 4.8 0 0 0 4.4 8L3 10.6l1.6 1v2.1c0 .7.6 1.3 1.3 1.3h1.4V17" />
      <path d="M10.5 3.6v1.6M13.8 4.6l-.9 1.3M7.2 4.6l.9 1.3" />
    </>
  ),
  lift: (
    <>
      <path d="M2.5 7.5v5M5.5 6v8M14.5 6v8M17.5 7.5v5" />
      <path d="M5.5 10h9" strokeWidth={2} />
    </>
  ),
  flatline: (
    <>
      <path d="M3 3v14h14" />
      <path d="M5.5 11.5 8 8l2 3 2.5-.3H17" />
      <path d="M12.5 10.7H17" strokeWidth={2} />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="9" width="12" height="8" rx="2" />
      <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
    </>
  ),
  stumble: (
    <>
      <path d="M3 15l4-6 3 3 2-4" />
      <path d="M12 8l5 7" strokeDasharray="2 2" />
    </>
  ),
  alone: (
    <>
      <circle cx="7" cy="7.5" r="2.5" />
      <path d="M3 16c0-2.2 1.8-4 4-4s4 1.8 4 4" />
      <path d="M14 7h4M16 5v4" strokeDasharray="1 2" />
    </>
  ),
  pump: (
    <>
      <path d="M2.5 13h3l2-6 2.5 10 2-5.5 1.5 1.5h4" />
    </>
  ),
  sweat: (
    <>
      <path d="M10 3c2.5 3.5 4 5.8 4 7.8a4 4 0 0 1-8 0C6 8.8 7.5 6.5 10 3z" />
    </>
  ),
  ledger: (
    <>
      <rect x="4" y="3" width="12" height="14" rx="2" />
      <path d="M7 7h6M7 10h6M7 13h3" />
    </>
  ),
  shrug: (
    <>
      <circle cx="10" cy="6" r="2.5" />
      <path d="M4 15c0-1.5 1-2.5 2.5-2.5M16 15c0-1.5-1-2.5-2.5-2.5" />
      <path d="M7 11.5h6" />
    </>
  ),
  feather: (
    <>
      <path d="M16 4c-5 0-9 4-9 9v3" />
      <path d="M7 13h6M9 10h5" />
    </>
  ),
  scales: (
    <>
      <path d="M10 4v12M5 16h10" />
      <path d="M4 8h12" />
      <path d="M4 8 2 12h4zM16 8l-2 4h4z" />
    </>
  ),
  whistle: (
    <>
      <path d="M11 7h5a2 2 0 0 1 0 4h-5" />
      <circle cx="7" cy="11" r="4" />
      <path d="M11 5v4" />
    </>
  ),
};

export function OptionIcon({
  name,
  className,
}: {
  name: OnboardingIcon;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("size-5 shrink-0", className)}
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

/* ── The week, in six states ─────────────────────────────────────── */

export type ArtKind =
  | "branch"
  | "friction"
  | "vision"
  | "effort"
  | "roadblock"
  | "style";

/** Which cells read as trained, per state. The argument is in here. */
const WEEK_STATES: Record<ArtKind, { filled: number[]; broken: number[] }> = {
  // A week not yet decided — every day still open.
  branch: { filled: [], broken: [] },
  // Two good days then nothing: the week most people actually have.
  friction: { filled: [0, 1], broken: [2, 3, 4, 5, 6] },
  // An unbroken run, which is what twelve weeks of this looks like.
  vision: { filled: [0, 1, 2, 3, 4, 5, 6], broken: [] },
  // Days that counted without any sensor knowing about them.
  effort: { filled: [0, 2, 4, 5], broken: [] },
  // A hole in the middle, and the week carrying on past it.
  roadblock: { filled: [0, 1, 4, 5, 6], broken: [2, 3] },
  style: { filled: [0, 1, 2, 4, 5], broken: [3] },
};

/**
 * The graphic above each question.
 *
 * Seven cells, always the same seven. What changes is which are
 * filled, and that difference IS the content: the question about what
 * broke your routine sits above a week with a hole in it, the one
 * about twelve weeks above an unbroken run.
 *
 * ── IT WAS TOO FAINT AND HAD TO BE REDRAWN ──────────────────────────
 * The first version used 10px bars at 8–20px tall with missed days as
 * a hairline dash at 0.18 opacity. Rendered and looked at, the whole
 * argument was invisible — a smudge above the headline rather than a
 * week falling apart. Bars are now wider and taller, a missed day is
 * a hollow outlined cell rather than a line, and the baseline carries
 * enough weight to read as a week.
 *
 * The lesson is the cheap one: the graphic was reasoned about
 * carefully and still did not work, because nobody had looked at it.
 */
export function QuestionArt({ kind }: { kind: ArtKind }) {
  const prefersReducedMotion = useReducedMotion();
  const { filled, broken } = WEEK_STATES[kind];

  return (
    <svg
      viewBox="0 0 232 64"
      fill="none"
      aria-hidden
      className="h-[52px] w-full max-w-[290px] text-moss"
    >
      <path
        d="M6 52h220"
        stroke="currentColor"
        strokeOpacity={0.3}
        strokeWidth={1.5}
        strokeLinecap="round"
      />

      {Array.from({ length: 7 }, (_, index) => {
        const x = 20 + index * 32;
        const isFilled = filled.includes(index);
        const isBroken = broken.includes(index);
        // Varied so a filled run reads as real days rather than a
        // bar chart of nothing. Deterministic, so it never jitters.
        const height = 16 + ((index * 5) % 3) * 9;

        return (
          <motion.g
            key={index}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.055, duration: 0.32 }}
          >
            {isFilled ? (
              <rect
                x={x - 7}
                y={52 - height}
                width="14"
                height={height}
                rx="4"
                fill="currentColor"
                fillOpacity={0.92}
              />
            ) : (
              /* A day that did not happen is a cell, not a line — it
                 has to occupy the same space as a day that did, or
                 the gap reads as the end of the week. */
              <rect
                x={x - 7}
                y={52 - 16}
                width="14"
                height="16"
                rx="4"
                stroke="currentColor"
                strokeOpacity={isBroken ? 0.42 : 0.22}
                strokeWidth={1.5}
                strokeDasharray={isBroken ? "3 3" : undefined}
              />
            )}
          </motion.g>
        );
      })}

      {/* The branch question has no week yet, so it gets the fork it
          is actually asking about rather than an empty row. */}
      {kind === "branch" && (
        <motion.path
          d="M20 52c40 0 40-26 80-26M20 52c40 0 40 6 80 6"
          stroke="currentColor"
          strokeOpacity={0.35}
          strokeWidth={1.5}
          strokeLinecap="round"
          initial={prefersReducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      )}

      {/* Where a run breaks, mark it once rather than seven times. */}
      {kind === "roadblock" && (
        <motion.path
          d="M74 60h58"
          stroke="currentColor"
          strokeOpacity={0.5}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeDasharray="3 3"
          initial={prefersReducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: 0.45, duration: 0.5 }}
        />
      )}
    </svg>
  );
}

/* ── The blueprint being assembled ───────────────────────────────── */

/**
 * The week drawing itself, once per line of the blueprint.
 *
 * Paced to the lines it accompanies rather than looping on its own
 * clock, so the graphic finishes when the list does. A loader that
 * keeps spinning after the text has settled reads as broken.
 */
export function BlueprintArt({ step, total }: { step: number; total: number }) {
  const prefersReducedMotion = useReducedMotion();
  const progress = total > 0 ? Math.min(1, (step + 1) / total) : 0;

  return (
    <svg
      viewBox="0 0 232 80"
      fill="none"
      aria-hidden
      className="h-[64px] w-full max-w-[300px] text-moss"
    >
      <path
        d="M6 66h220"
        stroke="currentColor"
        strokeOpacity={0.3}
        strokeWidth={1.5}
        strokeLinecap="round"
      />

      {Array.from({ length: 7 }, (_, index) => {
        // Rising left to right, so the week being built is visibly a
        // week that gets better rather than seven arbitrary bars.
        const height = 14 + index * 6;
        const reached = index / 7 < progress;
        return (
          <motion.rect
            key={index}
            x={20 + index * 32 - 7}
            width="14"
            rx="4"
            fill="currentColor"
            fillOpacity={0.92}
            initial={prefersReducedMotion ? false : { height: 0, y: 66 }}
            animate={reached ? { height, y: 66 - height } : { height: 3, y: 63 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          />
        );
      })}

      <motion.path
        d="M20 48 52 44 84 40 116 34 148 28 180 22 212 14"
        stroke="currentColor"
        strokeOpacity={0.55}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={prefersReducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: progress }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      />
    </svg>
  );
}
