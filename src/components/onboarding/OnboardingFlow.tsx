// src/components/onboarding/OnboardingFlow.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { track as trackEvent } from "@/lib/analytics";
import {
  ESSENTIAL_STEPS,
  EssentialsScreen,
  isValid,
  type EssentialsValue,
} from "@/components/onboarding/OnboardingEssentials";
import {
  BlueprintArt,
  OptionIcon,
  QuestionArt,
  type ArtKind,
} from "@/components/onboarding/OnboardingArt";
import {
  TRACK_QUESTION,
  blueprintLines,
  climaxFor,
  optionFor,
  questionsFor,
  type OnboardingAnswers,
  type OnboardingTrack,
  type ScriptQuestion,
} from "@/lib/onboarding-script";
import type { CoachingStyleId, UserProfile } from "@/lib/profile";

/**
 * ── THE FIRST CONVERSATION ──────────────────────────────────────────
 * Four or five questions, one per screen, each answered in one tap
 * and each answered BACK before the next one appears. Then the
 * blueprint, then the fields the coach genuinely needs, then the
 * paywall.
 *
 * ── THE OLD WIZARD IS GONE FROM THIS PATH ───────────────────────────
 * The first version ran the script and then handed the person to
 * `OnboardingWizard` for the facts. Tested, the verdict was "very
 * limited", and it was right: five screens of something answering
 * you, then four screens of form, and the last thing before the price
 * was paperwork. The conversation stopped exactly where it had earned
 * the right to keep going.
 *
 * The facts are still collected — they are not optional — but as the
 * same kind of screen, in `OnboardingEssentials`. The wizard remains
 * the editing surface at /profile, which is the job it is good at.
 *
 * ── THE SHAPE ───────────────────────────────────────────────────────
 *   branch → 3-5 questions, each answered back
 *   → 4 fact screens in the same voice
 *   → the climax, naming three of their answers in one sentence
 *   → the blueprint assembling
 *   → the paywall
 *
 * The climax and the blueprint sit LAST, immediately before the ask.
 * Putting the facts after them would land the emotional peak four
 * screens early and hand the person a form to cool off in.
 *
 * ── ONE TAP ADVANCES, THERE IS NO NEXT BUTTON ───────────────────────
 * Tapping an option shows the coach's reply and moves on. A radio
 * group plus Next is two actions per screen for no information, and
 * the whole complaint about the old onboarding was that it felt like
 * paperwork. Back is available throughout, because changing an
 * answer must not mean starting again.
 *
 * ── NOTHING HERE IS SAVED UNTIL THE END ─────────────────────────────
 * The answers live in component state and reach Firestore in the
 * single profile write the wizard already makes. Writing each answer
 * as it is given would mean a half-built profile document for
 * everyone who closes the tab on question two — and the existence of
 * `users/{uid}` is what the app reads as "onboarding complete", so
 * those people would land in the product with no name and no goal.
 * ─────────────────────────────────────────────────────────────────────
 */

type Phase = "script" | "essentials" | "climax" | "blueprint";

/** How long each blueprint line holds before the next appears. */
const BLUEPRINT_STEP_MS = 620;

/** How long the coach's reply holds before the next question. */
const FEEDBACK_MS = 2600;

const ART_FOR_QUESTION: Record<string, ArtKind> = {
  track: "branch",
  friction: "friction",
  vision: "vision",
  effortSense: "effort",
  gearPlan: "roadblock",
  roadblock: "roadblock",
  coachingStyle: "style",
};

const EMPTY_ESSENTIALS: EssentialsValue = {
  firstName: "",
  age: 0,
  weightKg: 0,
  goals: [],
  activities: [],
  environment: [],
  equipment: [],
};

export function OnboardingFlow({
  displayName,
  onComplete,
}: {
  displayName?: string | null;
  onComplete: (profile: UserProfile) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("script");
  const [answers, setAnswers] = useState<OnboardingAnswers>({});
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [essentials, setEssentials] = useState<EssentialsValue>(() => ({
    ...EMPTY_ESSENTIALS,
    // Google sign-in gives a display name; using it means one fewer
    // thing to type on the only screen that asks for typing.
    firstName: (displayName ?? "").trim().split(" ")[0] ?? "",
  }));
  const [essentialStep, setEssentialStep] = useState(0);
  /*
   * ── WHY THE AUTO-ADVANCE TIMER IS HELD ────────────────────────────
   * The coach's reply advances on a timer AND has a "Keep going"
   * button. Without holding the handle, tapping the button advanced
   * once immediately and then the orphaned timer fired 2.6 seconds
   * later and advanced AGAIN — skipping the next question outright.
   *
   * Anyone who reads faster than the timer loses a question, which is
   * most people, and it is invisible unless you walk the flow and
   * count the screens.
   */
  const advanceTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (advanceTimer.current !== null) {
        window.clearTimeout(advanceTimer.current);
      }
    },
    [],
  );

  /**
   * The questions, including the branch at position zero.
   *
   * Recomputed when the track changes, which is the point: picking
   * "I've trained before" inserts the wearable question and rewrites
   * the friction options, and that has to happen before the next
   * screen renders.
   */
  const questions = useMemo<ScriptQuestion<string>[]>(
    () => [
      TRACK_QUESTION as ScriptQuestion<string>,
      ...(answers.track ? questionsFor(answers.track) : []),
    ],
    [answers.track],
  );

  const question = questions[index];

  /*
   * ── THE PROGRESS BAR STARTS AFTER THE BRANCH, NOT ON IT ───────────
   * It used to render on every screen with `answers.track ?
   * questions.length : 5` segments, and that was wrong in a way only
   * visible by walking the flow: the branch screen guessed five, and
   * picking "I've trained before" inserted the wearable question and
   * made it six. The bar GREW, every segment resized, and the person
   * watched the finish line move further away as a reward for
   * answering. Picking "this is new to me" kept it at five, so the
   * bug only appeared on one of the two tracks.
   *
   * The branch question is a doorway rather than one of the set, so
   * it has no bar at all. Once a track is chosen the length is known
   * and fixed for the rest of the run, which is the only way a
   * progress bar is worth having.
   */
  const trackQuestions = answers.track ? questionsFor(answers.track) : [];
  /*
   * The bar spans the questions AND the fact screens, because to the
   * person they are one sequence. Resetting to 1-of-4 when the facts
   * begin would say "you are starting again" at the moment the flow
   * most needs to feel nearly done.
   *
   * Still absent on the branch screen: until a track is chosen the
   * length is unknown, and a bar that grows a segment reads as the
   * finish line moving away. That was a real bug here once.
   */
  const total = trackQuestions.length
    ? trackQuestions.length + ESSENTIAL_STEPS.length
    : 0;
  const position =
    phase === "script" ? index : trackQuestions.length + essentialStep + 1;

  useEffect(() => {
    trackEvent("onboarding_step_viewed", {
      step: question?.id ?? "done",
      step_index: index + 1,
    });
  }, [question?.id, index]);

  const answer = useCallback(
    (value: string) => {
      if (!question || feedback !== null) return;

      const option = optionFor(question, value);
      const next: OnboardingAnswers = { ...answers, [question.id]: value };
      setAnswers(next);

      trackEvent("onboarding_step_completed", {
        step: question.id,
        step_index: index + 1,
        answer: value,
      });

      /*
       * ── THE BUG THAT MADE THE WHOLE CONVERSATION UNREACHABLE ──────
       * This read `index >= questions.length - 1 && Boolean(next.track)`,
       * and `questions` is memoised on the CURRENT answers. On the
       * branch screen `answers.track` is still undefined, so
       * `questions` is just `[TRACK_QUESTION]` — length one. Answering
       * it set `next.track`, both halves came out true, and the flow
       * jumped straight past every question to the fact screens.
       *
       * So the first tap skipped the entire script. Tested, it looked
       * like a branch question followed by a form, which is exactly
       * the "very limited" verdict it got — the psychological flow was
       * built and then rendered unreachable by one stale closure.
       *
       * Fixed by asking what the questions WILL be once this answer is
       * applied, rather than what they were before it.
       */
      const nextQuestions = [
        TRACK_QUESTION as ScriptQuestion<string>,
        ...(next.track ? questionsFor(next.track) : []),
      ];
      const isLast = index >= nextQuestions.length - 1;

      // The branch question has no reply — see TRACK_QUESTION. Moving
      // straight on keeps the first tap feeling instant.
      if (!option?.feedback) {
        if (isLast) setPhase("essentials");
        else setIndex(index + 1);
        return;
      }

      setFeedback(option.feedback);
      advanceTimer.current = window.setTimeout(() => {
        advanceTimer.current = null;
        setFeedback(null);
        if (isLast) setPhase("essentials");
        else setIndex((current) => current + 1);
      }, FEEDBACK_MS);
    },
    [question, feedback, answers, index],
  );

  function back() {
    if (feedback !== null || index === 0) return;
    setIndex(index - 1);
  }

  /* ── The facts, in the same voice ──────────────────────────────── */
  if (phase === "essentials") {
    const step = ESSENTIAL_STEPS[essentialStep];
    return (
      <section className="mx-auto w-full max-w-xl">
        <ProgressRule total={total} position={position} />
        <AnimatePresence mode="wait">
          <EssentialsScreen
            key={step}
            step={step}
            value={essentials}
            firstName={essentials.firstName.trim()}
            onChange={(patch) =>
              setEssentials((current) => ({ ...current, ...patch }))
            }
            onNext={() => {
              if (!isValid(step, essentials)) return;
              trackEvent("onboarding_step_completed", {
                step,
                step_index: trackQuestions.length + essentialStep + 1,
              });
              if (essentialStep < ESSENTIAL_STEPS.length - 1) {
                setEssentialStep(essentialStep + 1);
              } else {
                setPhase("climax");
              }
            }}
          />
        </AnimatePresence>
      </section>
    );
  }

  /* ── The climax ────────────────────────────────────────────────── */
  if (phase === "climax") {
    return (
      <Climax
        answers={answers}
        firstName={essentials.firstName.trim()}
        onDone={() => setPhase("blueprint")}
      />
    );
  }

  /* ── The blueprint ─────────────────────────────────────────────── */
  if (phase === "blueprint") {
    return (
      <Blueprint
        answers={answers}
        onDone={() => onComplete(buildProfile(essentials, answers))}
      />
    );
  }

  /* ── A question ────────────────────────────────────────────────── */
  if (!question) return null;

  return (
    <section className="mx-auto w-full max-w-xl">
      <ProgressRule total={total} position={position} />

      <AnimatePresence mode="wait">
        {feedback === null ? (
          <motion.div
            key={question.id}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="pt-9"
          >
            <QuestionArt kind={ART_FOR_QUESTION[question.id] ?? "branch"} />

            <h1 className="mt-7 text-[26px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[30px]">
              {question.prompt}
            </h1>
            {question.sub && (
              <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
                {question.sub}
              </p>
            )}

            <div className="mt-8 space-y-2.5">
              {question.options.map((option, optionIndex) => (
                <motion.button
                  key={option.value}
                  type="button"
                  onClick={() => answer(option.value)}
                  initial={
                    prefersReducedMotion ? false : { opacity: 0, y: 8 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: 0.06 + optionIndex * 0.05,
                    duration: 0.22,
                  }}
                  className={cn(
                    "group flex w-full items-center gap-4 rounded-lg border border-rule bg-paper-raised px-5 py-4 text-left outline-none transition-all",
                    "hover:border-moss hover:bg-lime-wash focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px",
                  )}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-rule text-ink-muted transition-colors group-hover:border-moss/40 group-hover:bg-paper group-hover:text-moss">
                    <OptionIcon name={option.icon} />
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] leading-snug text-ink">
                    {option.label}
                  </span>
                  <ArrowRight
                    className="size-4 shrink-0 text-ink-faint transition-all group-hover:translate-x-0.5 group-hover:text-moss"
                    strokeWidth={2}
                    aria-hidden
                  />
                </motion.button>
              ))}
            </div>

            {index > 0 && (
              <button
                type="button"
                onClick={back}
                className="mt-7 flex items-center gap-1.5 text-[13px] text-ink-faint outline-none transition-colors hover:text-ink-muted focus-visible:ring-2 focus-visible:ring-moss"
              >
                <ArrowLeft className="size-3.5" strokeWidth={2} />
                Change my last answer
              </button>
            )}
          </motion.div>
        ) : (
          /* ── The coach's reply ─────────────────────────────────── */
          <motion.div
            key={`${question.id}-feedback`}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="pt-9"
            role="status"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-7 items-center justify-center rounded-full bg-lime-wash">
                <Check className="size-3.5 text-moss" strokeWidth={2.75} />
              </span>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
                Your coach
              </p>
            </div>

            <p className="mt-5 text-[19px] leading-[1.5] tracking-[-0.01em] text-ink sm:text-[21px]">
              {feedback}
            </p>

            <button
              type="button"
              onClick={() => {
                // Cancel the pending auto-advance, or it fires after
                // this one and skips the next question. See the note
                // on `advanceTimer`.
                if (advanceTimer.current !== null) {
                  window.clearTimeout(advanceTimer.current);
                  advanceTimer.current = null;
                }
                setFeedback(null);
                if (index >= questions.length - 1) setPhase("essentials");
                else setIndex(index + 1);
              }}
              className="mt-8 flex items-center gap-2 text-[14px] text-ink-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
            >
              Keep going
              <ArrowRight className="size-3.5" strokeWidth={2.25} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ── The progress rule ────────────────────────────────────────────── */

/**
 * Progress as a rule rather than a number: "3 of 9" invites somebody
 * to decide nine is too many, and the honest count went up when the
 * fact screens joined the sequence.
 *
 * Three segment states, not two. Filling the current one solid made
 * "on the last screen" and "finished" identical — a full bar with a
 * question still on it. Answered segments are solid, the one being
 * answered is the same colour at a third strength, the rest are rule.
 */
function ProgressRule({ total, position }: { total: number; position: number }) {
  if (total <= 0) return null;
  return (
    <>
      <div className="flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-300",
              i < position - 1
                ? "bg-moss"
                : i === position - 1
                  ? "bg-moss/35"
                  : "bg-rule",
            )}
          />
        ))}
      </div>
      <p className="sr-only" role="status">
        Step {position} of {total}
      </p>
    </>
  );
}

/* ── The climax ───────────────────────────────────────────────────── */

/**
 * ── THE SCREEN THAT NAMES THEM BACK ─────────────────────────────────
 * The source script's Phase 4: "Profile locked in as [style]. Based
 * on your goals to [vision] and your need to overcome [friction], I
 * have engineered your custom blueprint."
 *
 * The first build shipped without it, and that was the biggest thing
 * missing. Everything before is the person talking; this is the first
 * moment the product proves it was listening, by saying three of
 * their own answers back in one sentence. Without it the blueprint
 * that follows is just a loading animation.
 *
 * Falls straight through to the blueprint when the answers it needs
 * are not all there — a recap that recaps nothing is worse than none.
 */
function Climax({
  answers,
  firstName,
  onDone,
}: {
  answers: OnboardingAnswers;
  firstName: string;
  onDone: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const climax = useMemo(() => climaxFor(answers), [answers]);

  useEffect(() => {
    if (!climax) onDone();
  }, [climax, onDone]);

  useEffect(() => {
    if (climax) {
      trackEvent("onboarding_climax_viewed", {
        track: answers.track ?? "unset",
      });
    }
  }, [climax, answers.track]);

  if (!climax) return null;

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mx-auto w-full max-w-xl pt-9"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-7 items-center justify-center rounded-full bg-lime-wash">
          <Check className="size-3.5 text-moss" strokeWidth={2.75} />
        </span>
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-moss">
          {climax.locked}
        </p>
      </div>

      <h1 className="mt-6 text-[26px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[30px]">
        {firstName ? `Right, ${firstName}.` : "Right."} I have what I need.
      </h1>

      <p className="mt-5 text-[19px] leading-[1.5] tracking-[-0.01em] text-ink sm:text-[21px]">
        {climax.recap}
      </p>

      <button
        type="button"
        onClick={onDone}
        className="mt-9 flex w-full items-center justify-center gap-2 rounded-full bg-lime px-6 py-3.5 text-[15px] font-semibold text-on-lime outline-none transition-all hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px sm:w-auto"
      >
        Build my plan
        <ArrowRight className="size-4" strokeWidth={2.5} />
      </button>
    </motion.section>
  );
}

/* ── Assembling the profile ───────────────────────────────────────── */

/**
 * One write, at the very end.
 *
 * Nothing reaches Firestore before this: the existence of
 * `users/{uid}` is what the app reads as "onboarding complete", so a
 * document written at question two would drop somebody who closed the
 * tab straight into the product with no name and no goal.
 */
function buildProfile(
  essentials: EssentialsValue,
  answers: OnboardingAnswers,
): UserProfile {
  const now = new Date().toISOString();
  return {
    firstName: essentials.firstName.trim(),
    age: essentials.age,
    weightKg: essentials.weightKg,
    ...(essentials.heightCm ? { heightCm: essentials.heightCm } : {}),
    goals: essentials.goals,
    activities: essentials.activities,
    ...(essentials.environment.length > 0
      ? { environment: essentials.environment }
      : {}),
    ...(essentials.equipment.length > 0
      ? { equipment: essentials.equipment }
      : {}),
    ...(answers.coachingStyle
      ? { coachingStyle: answers.coachingStyle as CoachingStyleId }
      : {}),
    ...(answers.track ? { track: answers.track } : {}),
    ...(answers.friction ? { friction: answers.friction } : {}),
    ...(answers.vision ? { vision: answers.vision } : {}),
    ...(answers.effortSense ? { effortSense: answers.effortSense } : {}),
    ...(answers.gearPlan ? { gearPlan: answers.gearPlan } : {}),
    ...(answers.roadblock ? { roadblock: answers.roadblock } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

/* ── The blueprint ────────────────────────────────────────────────── */

/**
 * The receipt.
 *
 * Each line names something the person actually said, revealed one at
 * a time. It is the only moment they see their four answers turn into
 * a thing, and it is deliberately the slowest screen in the flow —
 * everything before it is one tap.
 *
 * ADVANCING IS ALWAYS AVAILABLE. The lines reveal on a timer and the
 * button is live from the first frame, so nobody is held on an
 * animation. With reduced motion preferred, every line is present
 * immediately.
 */
function Blueprint({
  answers,
  onDone,
}: {
  answers: OnboardingAnswers;
  onDone: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const lines = useMemo(() => blueprintLines(answers), [answers]);
  const [shown, setShown] = useState(prefersReducedMotion ? lines.length : 0);

  useEffect(() => {
    trackEvent("onboarding_blueprint_viewed", {
      track: answers.track ?? "unset",
      line_count: lines.length,
    });
  }, [answers.track, lines.length]);

  useEffect(() => {
    if (prefersReducedMotion || shown >= lines.length) return;
    const timer = window.setTimeout(
      () => setShown((current) => current + 1),
      BLUEPRINT_STEP_MS,
    );
    return () => window.clearTimeout(timer);
  }, [shown, lines.length, prefersReducedMotion]);

  const settled = shown >= lines.length;

  return (
    <section className="mx-auto w-full max-w-xl pt-9">
      <BlueprintArt step={shown - 1} total={lines.length} />

      <h1 className="mt-7 text-[26px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[30px]">
        {settled ? "Your plan is ready" : "Building your plan"}
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
        {settled
          ? "Everything below came from what you just told me. A few details and we start."
          : "Putting together what you told me."}
      </p>

      <ul className="mt-8 space-y-3">
        {lines.map((line, lineIndex) => {
          const visible = lineIndex < shown;
          return (
            <motion.li
              key={line}
              initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
              animate={{ opacity: visible ? 1 : 0.25, x: 0 }}
              transition={{ duration: 0.3 }}
              className="flex items-start gap-3"
            >
              <span
                className={cn(
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                  visible
                    ? "border-moss bg-lime-wash text-moss"
                    : "border-rule text-transparent",
                )}
              >
                <Check className="size-3" strokeWidth={3} aria-hidden />
              </span>
              <span
                className={cn(
                  "text-[15px] leading-relaxed transition-colors",
                  visible ? "text-ink" : "text-ink-faint",
                )}
              >
                {line}
              </span>
            </motion.li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={onDone}
        className="mt-9 flex w-full items-center justify-center gap-2 rounded-full bg-lime px-6 py-3.5 text-[15px] font-semibold text-on-lime outline-none transition-all hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px sm:w-auto"
      >
        {settled ? "Add the last details" : "Skip ahead"}
        <ArrowRight className="size-4" strokeWidth={2.5} />
      </button>
    </section>
  );
}
