// src/components/workout/ActiveSessionView.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Minus,
  Plus,
  Smartphone,
  SkipForward,
  Timer,
  Trash2,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { resolveDemo } from "@/lib/exercise-demo";
import { formatElapsed } from "@/lib/session-timer";
import { useWakeLock } from "@/lib/use-wake-lock";
import {
  currentExerciseIndex,
  sessionProgress,
  type ActiveSession,
  type SessionExercise,
  type SessionSet,
} from "@/lib/workout-session";
import { DemoLoop } from "@/components/exercise/DemoLoop";
import { ExercisePoster } from "@/components/exercise/ExerciseDemo";
import { ExerciseVideoLink } from "@/components/coach/ExerciseVideoLink";

interface ActiveSessionViewProps {
  session: ActiveSession;
  onChange: (session: ActiveSession) => void;
  /** Hide the tracker; the session keeps running on disk. */
  onMinimize: () => void;
  /** Log the completed sets as a workout. */
  onFinish: () => Promise<void>;
  onDiscard: () => void;
}

const MAX_SETS = 10;

/**
 * The live tracker: full screen, one job.
 *
 * Exercises stack top to bottom; the one you are on is open with its
 * animation looping above the set table, the rest are collapsed to a
 * thumbnail and a count. Ticking a set starts the rest countdown in a
 * bar that docks above the thumb zone, and the next set is already
 * where your eye lands when it ends.
 *
 * Every edit goes straight to `onChange`, which writes to disk — see
 * workout-session.ts for why a 45-minute session cannot live in state.
 */
export function ActiveSessionView({
  session,
  onChange,
  onMinimize,
  onFinish,
  onDiscard,
}: ActiveSessionViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const wakeLock = useWakeLock();

  const [now, setNow] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(() => currentExerciseIndex(session));
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restTotal, setRestTotal] = useState(session.restSeconds);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const cardRefs = useRef<(HTMLLIElement | null)[]>([]);

  const progress = sessionProgress(session);
  const percent = Math.round(progress.ratio * 100);

  /* ── Clock: one 250ms tick drives both the stopwatch and the rest
     countdown, each derived from a timestamp so neither can drift. */
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const restRemaining = restEndsAt === null ? 0 : Math.max(0, restEndsAt - now);

  useEffect(() => {
    if (restEndsAt === null || restRemaining > 0) return;
    setRestEndsAt(null);
    try {
      navigator.vibrate?.([180, 90, 180]);
    } catch {
      // Unsupported (iOS Safari) — the bar disappearing is the signal.
    }
  }, [restEndsAt, restRemaining]);

  /* ── Edits ─────────────────────────────────────────────────────── */

  const updateExercise = useCallback(
    (index: number, update: (exercise: SessionExercise) => SessionExercise) => {
      onChange({
        ...session,
        exercises: session.exercises.map((exercise, i) => (i === index ? update(exercise) : exercise)),
      });
    },
    [onChange, session],
  );

  function updateSet(exerciseIndex: number, setIndex: number, patch: Partial<SessionSet>) {
    updateExercise(exerciseIndex, (exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set, i) => (i === setIndex ? { ...set, ...patch } : set)),
    }));
  }

  function toggleSet(exerciseIndex: number, setIndex: number) {
    const exercise = session.exercises[exerciseIndex];
    const set = exercise.sets[setIndex];
    const nowDone = !set.done;

    // Ticking without typing means "did what was asked": fill reps from
    // the target so the log records a number rather than a blank.
    updateSet(exerciseIndex, setIndex, {
      done: nowDone,
      ...(nowDone && set.reps === null && set.targetReps !== null ? { reps: set.targetReps } : {}),
    });

    if (!nowDone) return;
    track("session_set_completed", { exercise: exercise.name, set: setIndex + 1 });

    const exerciseFinished = exercise.sets.every((s, i) => (i === setIndex ? true : s.done));
    const isLastExercise = exerciseIndex === session.exercises.length - 1;

    if (exerciseFinished && !isLastExercise) {
      // Move on, and bring the next movement into view.
      const next = exerciseIndex + 1;
      setExpanded(next);
      window.setTimeout(() => {
        cardRefs.current[next]?.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "start",
        });
      }, 120);
    }

    if (!(exerciseFinished && isLastExercise)) {
      setRestTotal(session.restSeconds);
      setRestEndsAt(Date.now() + session.restSeconds * 1000);
    }
  }

  function addSet(exerciseIndex: number) {
    updateExercise(exerciseIndex, (exercise) => {
      if (exercise.sets.length >= MAX_SETS) return exercise;
      const last = exercise.sets[exercise.sets.length - 1];
      return {
        ...exercise,
        sets: [
          ...exercise.sets,
          {
            targetReps: last?.targetReps ?? null,
            targetSeconds: last?.targetSeconds ?? null,
            weightKg: last?.weightKg ?? null,
            reps: null,
            done: false,
          },
        ],
      };
    });
  }

  function removeSet(exerciseIndex: number, setIndex: number) {
    updateExercise(exerciseIndex, (exercise) =>
      exercise.sets.length <= 1
        ? exercise
        : { ...exercise, sets: exercise.sets.filter((_, i) => i !== setIndex) },
    );
  }

  function adjustRest(delta: number) {
    const nextSeconds = Math.min(600, Math.max(15, session.restSeconds + delta));
    onChange({ ...session, restSeconds: nextSeconds });
    if (restEndsAt !== null) {
      setRestEndsAt(Math.max(Date.now() + 1000, restEndsAt + delta * 1000));
      setRestTotal((total) => Math.max(15, total + delta));
    }
  }

  async function finish() {
    setFinishing(true);
    try {
      await onFinish();
    } finally {
      setFinishing(false);
      setConfirmFinish(false);
    }
  }

  const slide = prefersReducedMotion
    ? { initial: false as const }
    : {
        initial: { y: 24, opacity: 0 },
        animate: { y: 0, opacity: 1 },
        exit: { y: 24, opacity: 0 },
        transition: { duration: 0.24, ease: "easeOut" as const },
      };

  return (
    <motion.div
      {...slide}
      role="dialog"
      aria-modal="true"
      aria-label={`${session.title} — live session`}
      className="fixed inset-0 z-50 flex flex-col bg-paper"
    >
      {/* ── Top bar ─────────────────────────────────────────────── */}
      <header className="border-b border-rule bg-paper-raised pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-3 py-2.5 sm:px-5">
          <Button
            variant="ghost"
            size="icon-lg"
            onClick={onMinimize}
            aria-label="Minimise — your session keeps running"
            className="text-ink-muted hover:text-ink"
          >
            <ChevronDown className="size-5" strokeWidth={2} />
          </Button>

          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-sm font-semibold tracking-[-0.01em] text-ink">{session.title}</p>
            <p className="font-mono text-xs tabular-nums text-moss" aria-live="off">
              {formatElapsed(now - session.startedAt)}
            </p>
          </div>

          {wakeLock.supported && (
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={() => void wakeLock.toggle()}
              aria-pressed={wakeLock.active}
              aria-label={wakeLock.active ? "Let the screen sleep" : "Keep the screen on"}
              className={cn(wakeLock.active ? "text-moss" : "text-ink-muted hover:text-ink")}
            >
              <Smartphone className="size-5" strokeWidth={2} />
            </Button>
          )}

          <Button
            onClick={() => setConfirmFinish(true)}
            className="h-9 rounded-md bg-lime px-4 text-sm font-semibold text-on-lime hover:bg-lime-press"
          >
            Finish
          </Button>
        </div>

        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pb-3 sm:px-6">
          <Progress value={percent} aria-label="Sets completed" className="flex-1" />
          <span className="font-mono text-[11px] tabular-nums text-ink-muted">
            {progress.done}/{progress.total} sets
          </span>
        </div>
      </header>

      {/* ── Exercises ───────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">
        <ol className="mx-auto flex max-w-2xl flex-col gap-3 px-3 py-4 pb-40 sm:px-5">
          {session.exercises.map((exercise, index) => (
            <li
              key={`${exercise.name}-${index}`}
              ref={(node) => {
                cardRefs.current[index] = node;
              }}
              className="scroll-mt-4"
            >
              <ExerciseCard
                exercise={exercise}
                index={index}
                expanded={expanded === index}
                onExpand={() => setExpanded(expanded === index ? -1 : index)}
                onToggleSet={(setIndex) => toggleSet(index, setIndex)}
                onUpdateSet={(setIndex, patch) => updateSet(index, setIndex, patch)}
                onAddSet={() => addSet(index)}
                onRemoveSet={(setIndex) => removeSet(index, setIndex)}
              />
            </li>
          ))}

          <li className="pt-2">
            <Button
              variant="ghost"
              onClick={() => setConfirmDiscard(true)}
              className="h-11 w-full gap-2 rounded-md text-sm text-ink-muted hover:bg-laterite-wash hover:text-danger"
            >
              <Trash2 className="size-4" strokeWidth={2} />
              Discard this session
            </Button>
          </li>
        </ol>
      </div>

      {/* ── Rest bar ────────────────────────────────────────────── */}
      <AnimatePresence>
        {restEndsAt !== null && (
          <motion.div
            initial={prefersReducedMotion ? false : { y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: 80, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-x-0 bottom-0 z-10 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5"
            role="timer"
            aria-label="Rest timer"
          >
            <div className="mx-auto max-w-2xl overflow-hidden rounded-lg border border-ink bg-ink text-paper shadow-[var(--shadow-modal)]">
              <div className="flex items-center gap-3 px-4 py-3">
                <Timer className="size-5 shrink-0 text-lime" strokeWidth={2} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-paper/60">Rest</p>
                  <p className="text-2xl font-semibold tabular-nums leading-none tracking-[-0.02em]">
                    {formatElapsed(restRemaining + 999)}
                  </p>
                </div>
                <RestButton label="15 seconds less" onClick={() => adjustRest(-15)}>
                  <Minus className="size-4" strokeWidth={2.5} />
                </RestButton>
                <RestButton label="15 seconds more" onClick={() => adjustRest(15)}>
                  <Plus className="size-4" strokeWidth={2.5} />
                </RestButton>
                <Button
                  onClick={() => setRestEndsAt(null)}
                  className="h-10 gap-1.5 rounded-md bg-lime px-3.5 text-sm font-semibold text-on-lime hover:bg-lime-press"
                >
                  <SkipForward className="size-4" strokeWidth={2.25} />
                  Skip
                </Button>
              </div>
              <div className="h-1 bg-paper/15">
                <div
                  className="h-full bg-lime transition-[width] duration-200 ease-linear"
                  style={{ width: `${Math.min(100, (restRemaining / (restTotal * 1000)) * 100)}%` }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Confirmations ──────────────────────────────────────── */}
      <Dialog open={confirmFinish} onOpenChange={setConfirmFinish}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-[-0.02em] text-ink">Finish workout?</DialogTitle>
            <DialogDescription className="text-sm text-ink-muted">
              {progress.done === 0
                ? "No sets are ticked yet. Tick what you did, or discard the session instead."
                : `${progress.done} of ${progress.total} sets done in ${formatElapsed(now - session.startedAt)}. Only ticked sets are saved to your history.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmFinish(false)} className="h-11 rounded-md border-rule">
              Keep going
            </Button>
            <Button
              onClick={() => void finish()}
              disabled={progress.done === 0 || finishing}
              className="h-11 rounded-md bg-lime font-semibold text-on-lime hover:bg-lime-press"
            >
              {finishing ? "Saving…" : "Save workout"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-[-0.02em] text-ink">Discard this session?</DialogTitle>
            <DialogDescription className="text-sm text-ink-muted">
              The sets you ticked are cleared and nothing is saved. Your plan stays, so you can start it again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmDiscard(false)} className="h-11 rounded-md border-rule">
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmDiscard(false);
                onDiscard();
              }}
              className="h-11 rounded-md"
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

function RestButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-10 items-center justify-center rounded-md border border-paper/20 text-paper outline-none transition-colors hover:bg-paper/10 focus-visible:ring-2 focus-visible:ring-lime"
    >
      {children}
    </button>
  );
}

/* ══ One exercise ══════════════════════════════════════════════════ */

interface ExerciseCardProps {
  exercise: SessionExercise;
  index: number;
  expanded: boolean;
  onExpand: () => void;
  onToggleSet: (setIndex: number) => void;
  onUpdateSet: (setIndex: number, patch: Partial<SessionSet>) => void;
  onAddSet: () => void;
  onRemoveSet: (setIndex: number) => void;
}

function ExerciseCard({
  exercise,
  index,
  expanded,
  onExpand,
  onToggleSet,
  onUpdateSet,
  onAddSet,
  onRemoveSet,
}: ExerciseCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const demo = useMemo(() => resolveDemo(exercise.name), [exercise.name]);
  const doneCount = exercise.sets.filter((set) => set.done).length;
  const complete = doneCount === exercise.sets.length;
  const timed = exercise.sets.some((set) => set.targetSeconds !== null);

  return (
    <article
      className={cn(
        "overflow-hidden rounded-lg border bg-paper-raised transition-colors",
        expanded ? "border-rule-strong" : "border-rule",
      )}
    >
      <button
        type="button"
        onClick={onExpand}
        aria-expanded={expanded}
        className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-moss"
      >
        <span className="relative size-12 shrink-0 overflow-hidden rounded-md border border-rule bg-white">
          {demo?.kind === "animation" ? (
            <ExercisePoster media={demo.media} />
          ) : (
            <span className="flex size-full items-center justify-center bg-paper-sunken font-mono text-sm tabular-nums text-ink-muted">
              {String(index + 1).padStart(2, "0")}
            </span>
          )}
          {complete && (
            <span className="absolute inset-0 flex items-center justify-center bg-lime/85 text-on-lime">
              <Check className="size-5" strokeWidth={3} />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[15px] font-semibold tracking-[-0.01em]", complete ? "text-ink-muted" : "text-ink")}>
            {exercise.name}
          </span>
          <span className="mt-0.5 block font-mono text-xs tabular-nums text-ink-muted">
            {doneCount}/{exercise.sets.length} sets · {exercise.prescription}
          </span>
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-ink-faint transition-transform", expanded && "rotate-180")}
          strokeWidth={2}
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="border-t border-rule">
              {demo?.kind === "animation" ? (
                <div className="bg-white px-4 py-3">
                  <DemoLoop media={demo.media} className="mx-auto max-w-[260px]" />
                </div>
              ) : demo?.kind === "video" ? (
                <div className="flex items-center gap-3 bg-paper px-4 py-3 text-sm text-ink-muted">
                  <ExerciseVideoLink video={demo.video} />
                </div>
              ) : null}

              {exercise.note && (
                <p className="border-t border-rule bg-paper px-4 py-2.5 text-sm text-ink-muted">{exercise.note}</p>
              )}

              <div className="border-t border-rule px-2 py-2 sm:px-3">
                <div className="grid grid-cols-[2.25rem_1fr_1fr_1fr_2.75rem] items-center gap-2 px-2 pb-1.5 pt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  <span>Set</span>
                  <span>Target</span>
                  <span>kg</span>
                  <span>{timed ? "Secs" : "Reps"}</span>
                  <span className="sr-only">Done</span>
                </div>

                <ul className="flex flex-col gap-1">
                  {exercise.sets.map((set, setIndex) => (
                    <li
                      key={setIndex}
                      className={cn(
                        "group grid grid-cols-[2.25rem_1fr_1fr_1fr_2.75rem] items-center gap-2 rounded-md px-2 py-1.5 transition-colors",
                        set.done && "bg-lime-wash",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onRemoveSet(setIndex)}
                        disabled={exercise.sets.length <= 1 || set.done}
                        aria-label={`Remove set ${setIndex + 1}`}
                        title={exercise.sets.length > 1 && !set.done ? "Remove set" : undefined}
                        className="flex size-8 items-center justify-center rounded-sm font-mono text-sm font-semibold tabular-nums text-ink outline-none enabled:hover:bg-laterite-wash enabled:hover:text-danger focus-visible:ring-2 focus-visible:ring-moss disabled:cursor-default"
                      >
                        {setIndex + 1}
                      </button>
                      <span className="truncate font-mono text-xs tabular-nums text-ink-muted">
                        {targetLabel(set)}
                      </span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step={0.5}
                        aria-label={`Set ${setIndex + 1} weight in kilograms`}
                        placeholder="—"
                        value={set.weightKg ?? ""}
                        onChange={(event) =>
                          onUpdateSet(setIndex, {
                            weightKg: event.target.value === "" ? null : Math.max(0, Number(event.target.value)),
                          })
                        }
                        className={inputClass}
                      />
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        aria-label={`Set ${setIndex + 1} ${timed ? "seconds" : "reps"}`}
                        placeholder={
                          set.targetReps !== null
                            ? String(set.targetReps)
                            : set.targetSeconds !== null
                              ? String(set.targetSeconds)
                              : "—"
                        }
                        value={set.reps ?? ""}
                        onChange={(event) =>
                          onUpdateSet(setIndex, {
                            reps: event.target.value === "" ? null : Math.max(0, Math.round(Number(event.target.value))),
                          })
                        }
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => onToggleSet(setIndex)}
                        aria-pressed={set.done}
                        aria-label={set.done ? `Mark set ${setIndex + 1} not done` : `Mark set ${setIndex + 1} done`}
                        className={cn(
                          "flex size-10 items-center justify-center rounded-md border outline-none transition-all focus-visible:ring-2 focus-visible:ring-moss active:scale-95",
                          set.done
                            ? "border-moss bg-lime text-on-lime"
                            : "border-rule bg-paper text-ink-faint hover:border-moss/40 hover:text-moss",
                        )}
                      >
                        <Check className="size-5" strokeWidth={set.done ? 3 : 2.25} />
                      </button>
                    </li>
                  ))}
                </ul>

                <Button
                  variant="ghost"
                  onClick={onAddSet}
                  disabled={exercise.sets.length >= MAX_SETS}
                  className="mt-1 h-10 w-full gap-1.5 rounded-md text-sm font-medium text-moss hover:bg-lime-wash hover:text-moss-deep"
                >
                  <Plus className="size-4" strokeWidth={2.25} />
                  Add set
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
}

const inputClass =
  "h-10 rounded-md border-rule bg-paper px-2 text-center font-mono text-[15px] tabular-nums text-ink shadow-none placeholder:text-ink-faint focus-visible:border-moss focus-visible:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

function targetLabel(set: SessionSet): string {
  const load = set.weightKg && !set.done ? ` @${set.weightKg}` : "";
  if (set.targetReps !== null) return `${set.targetReps} reps${load}`;
  if (set.targetSeconds !== null) {
    return set.targetSeconds >= 120 && set.targetSeconds % 60 === 0
      ? `${set.targetSeconds / 60} min`
      : `${set.targetSeconds}s`;
  }
  return "—";
}
