// src/components/onboarding/OnboardingFlow.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { track as trackEvent } from "@/lib/analytics";
import { OnboardingWizard } from "@/components/profile/OnboardingWizard";
import {
  BlueprintArt,
  OptionIcon,
  QuestionArt,
  type ArtKind,
} from "@/components/onboarding/OnboardingArt";
import {
  TRACK_QUESTION,
  blueprintLines,
  optionFor,
  questionsFor,
  type OnboardingAnswers,
  type OnboardingTrack,
  type ScriptQuestion,
} from "@/lib/onboarding-script";
import type { UserProfile } from "@/lib/profile";
import type { CoachingStyleId } from "@/lib/profile";

/**
 * ── THE FIRST CONVERSATION ──────────────────────────────────────────
 * Four or five questions, one per screen, each answered in one tap
 * and each answered BACK before the next one appears. Then the
 * blueprint, then the fields the coach genuinely needs, then the
 * paywall.
 *
 * ── WHY THE OLD WIZARD IS STILL IN HERE ─────────────────────────────
 * It is, and deliberately. `OnboardingWizard` collects name, age,
 * weight, goals, activities, where they train and what they own —
 * none of which is optional, because a coach that does not know
 * someone's equipment prescribes a cable machine to a person in a
 * bedroom. That form works. Rewriting seven hundred lines of
 * validated input handling to make the FRONT of onboarding engaging
 * would have been a rewrite of the wrong half.
 *
 * So the script runs first and the form runs after it, by which point
 * the person has had five exchanges with something that answered
 * them and is filling in a form for a plan they watched get built —
 * rather than being handed a form by a stranger.
 *
 * The script's last question is the coaching style, which the wizard
 * also asks on its final step. It arrives pre-selected rather than
 * removed: somebody who picked "hold me to it" and then read the
 * three descriptions in full is allowed to change their mind, and
 * the wizard is the only place that shows all three.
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

type Phase = "script" | "blueprint" | "essentials";

/** How long each blueprint line holds before the next appears. */
const BLUEPRINT_STEP_MS = 620;

/** How long the coach's reply holds before the next question. */
const FEEDBACK_MS = 2600;

const ART_FOR_QUESTION: Record<string, ArtKind> = {
  track: "branch",
  friction: "friction",
  vision: "vision",
  effortSense: "effort",
  roadblock: "roadblock",
  coachingStyle: "style",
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
  const total = trackQuestions.length;
  /** 0 on the branch screen, 1-based within the track after it. */
  const position = index;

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

      const isLast = index >= questions.length - 1 && Boolean(next.track);

      // The branch question has no reply — see TRACK_QUESTION. Moving
      // straight on keeps the first tap feeling instant.
      if (!option?.feedback) {
        if (isLast) setPhase("blueprint");
        else setIndex(index + 1);
        return;
      }

      setFeedback(option.feedback);
      window.setTimeout(() => {
        setFeedback(null);
        if (isLast) setPhase("blueprint");
        else setIndex((current) => current + 1);
      }, FEEDBACK_MS);
    },
    [question, feedback, answers, index, questions.length],
  );

  function back() {
    if (feedback !== null || index === 0) return;
    setIndex(index - 1);
  }

  /* ── The essentials, with the script's answers folded in ───────── */
  if (phase === "essentials") {
    return (
      <OnboardingWizard
        displayName={displayName}
        initialProfile={
          {
            // A partial standing in for a profile that does not exist
            // yet: the wizard reads these as defaults and writes the
            // real document itself. Only the fields the script
            // actually collected are set, so every input it validates
            // still starts empty.
            coachingStyle: answers.coachingStyle as CoachingStyleId | undefined,
          } as UserProfile
        }
        onComplete={(profile) =>
          onComplete({
            ...profile,
            ...(answers.track ? { track: answers.track } : {}),
            ...(answers.friction ? { friction: answers.friction } : {}),
            ...(answers.vision ? { vision: answers.vision } : {}),
            ...(answers.effortSense
              ? { effortSense: answers.effortSense }
              : {}),
            ...(answers.roadblock ? { roadblock: answers.roadblock } : {}),
          })
        }
      />
    );
  }

  /* ── The blueprint ─────────────────────────────────────────────── */
  if (phase === "blueprint") {
    return (
      <Blueprint
        answers={answers}
        onDone={() => setPhase("essentials")}
      />
    );
  }

  /* ── A question ────────────────────────────────────────────────── */
  if (!question) return null;

  return (
    <section className="mx-auto w-full max-w-xl">
      {/* Progress as a rule rather than a number: "2 of 5" invites
          someone to decide whether five is too many. */}
      {total > 0 && (
        <>
          <div className="flex items-center gap-1.5" aria-hidden>
            {/*
              Three states, not two. Filling the current segment solid
              would make "on the last question" and "finished" look
              identical — a full bar with a question still on screen.
              Answered segments are solid, the one being answered is
              the same colour at a third strength, the rest are rule.
            */}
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
            Question {position} of {total}
          </p>
        </>
      )}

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
                setFeedback(null);
                if (index >= questions.length - 1) setPhase("blueprint");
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
