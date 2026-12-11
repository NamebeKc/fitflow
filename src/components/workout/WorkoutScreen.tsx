// src/components/workout/WorkoutScreen.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarPlus, MessageCircle, Play, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/components/providers/AuthProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import { ReminderPrompt } from "@/components/onboarding/ReminderPrompt";
import { ShareWorkoutDialog } from "@/components/share/ShareWorkoutDialog";
import { WorkoutForm } from "@/components/log/WorkoutForm";
import { WorkoutList } from "@/components/log/WorkoutList";
import { ActiveSessionView } from "@/components/workout/ActiveSessionView";
import { PlanBuilderSheet } from "@/components/workout/PlanBuilderSheet";
import { PlanExerciseList } from "@/components/workout/PlanExerciseList";
import { PlanHero } from "@/components/workout/PlanHero";
import { WeekStrip, type DayStatus } from "@/components/workout/WeekStrip";
import { nowISO } from "@/lib/chat";
import { targetMuscles } from "@/lib/exercise-demo";
import { computeWeekStreak } from "@/lib/measurements";
import { loadPlansForDates, markPlanCompleted, type DayPlan } from "@/lib/plans";
import { formatElapsed } from "@/lib/session-timer";
import { friendlyDay, weekOf } from "@/lib/week";
import {
  addWorkout,
  deleteWorkout,
  loadWorkouts,
  todayISO,
  type WorkoutEntry,
} from "@/lib/workouts";
import {
  clearActiveSession,
  readActiveSession,
  sessionFromPlan,
  sessionProgress,
  sessionToWorkout,
  writeActiveSession,
  type ActiveSession,
} from "@/lib/workout-session";

type TabId = "plan" | "history";

/**
 * ── WORKOUT TAB ─────────────────────────────────────────────────────
 * Replaces the Log tab. Laid out the way gym trackers people already
 * know are laid out: a week strip, the day's session as one card with a
 * single Start button, the movements as pictures, and a full-screen
 * tracker for doing it. Logging by hand moved to History — still one
 * tap away, still the permanent fallback (see workouts.ts).
 *
 * URL state: `?tab=history`, `?date=yyyy-mm-dd`, `?build=1`. The old
 * `/log` redirects to `?tab=history`, so links, the PWA shortcut and
 * the session-timer handoff keep working.
 * ─────────────────────────────────────────────────────────────────────
 */
export function WorkoutScreen() {
  const prefersReducedMotion = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { profile } = useProfile();

  const today = todayISO();
  const week = useMemo(() => weekOf(), []);

  const tab: TabId = searchParams.get("tab") === "history" ? "history" : "plan";
  const paramDate = searchParams.get("date");
  const [selected, setSelected] = useState<string>(
    paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : today,
  );

  const [workouts, setWorkouts] = useState<WorkoutEntry[] | null>(null);
  const [plans, setPlans] = useState<Map<string, DayPlan> | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [pendingStart, setPendingStart] = useState<DayPlan | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<WorkoutEntry | null>(null);
  const [promptReminders, setPromptReminders] = useState(false);
  const firstLogPending = useRef(false);
  const [now, setNow] = useState(() => Date.now());

  /* ── Load ──────────────────────────────────────────────────────── */
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    // The selected day may sit outside this week when deep-linked.
    const dates = Array.from(new Set([...week.map((day) => day.iso), selected]));

    Promise.all([loadWorkouts(user.uid), loadPlansForDates(user.uid, dates)]).then(
      ([loadedWorkouts, loadedPlans]) => {
        if (cancelled) return;
        setWorkouts(loadedWorkouts);
        setPlans(loadedPlans);
      },
    );

    return () => {
      cancelled = true;
    };
    // `selected` is intentionally read once: later selections stay
    // inside the loaded week.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, week]);

  useEffect(() => {
    setSession(readActiveSession());
    if (searchParams.get("build") === "1") setBuilderOpen(true);
    // Mount-only: these read the URL and disk once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Drives the minimised "in progress" pill's clock.
  useEffect(() => {
    if (!session || sessionOpen) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [session, sessionOpen]);

  const isLoading = workouts === null || plans === null;

  /* ── Derived ───────────────────────────────────────────────────── */
  const trainedDates = useMemo(
    () => new Set((workouts ?? []).map((workout) => workout.date)),
    [workouts],
  );

  const statusFor = useCallback(
    (iso: string): DayStatus => {
      const plan = plans?.get(iso);
      if (plan?.completedWorkoutId || trainedDates.has(iso)) return "done";
      if (plan) return "planned";
      return "none";
    },
    [plans, trainedDates],
  );

  const plan = plans?.get(selected) ?? null;
  const muscles = useMemo(
    () => (plan ? targetMuscles(plan.exercises.map((exercise) => exercise.name)) : []),
    [plan],
  );
  const sessionForSelected = session && plan && session.planDate === plan.date ? session : null;

  /* ── URL ───────────────────────────────────────────────────────── */
  function setTab(next: TabId) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "history") params.set("tab", "history");
    else params.delete("tab");
    params.delete("build");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    track("workout_tab_switched", { tab: next });
  }

  function selectDay(iso: string) {
    setSelected(iso);
    track("workout_day_selected", { relative: iso === today ? "today" : iso < today ? "past" : "future" });
  }

  /* ── Session lifecycle ─────────────────────────────────────────── */
  function updateSession(next: ActiveSession) {
    setSession(next);
    writeActiveSession(next);
  }

  function beginSession(target: DayPlan) {
    const fresh = sessionFromPlan(target);
    updateSession(fresh);
    setSessionOpen(true);
    track("session_started", {
      exercise_count: target.exercises.length,
      total_sets: sessionProgress(fresh).total,
    });
  }

  function handleStart() {
    if (!plan) return;
    if (session && session.planDate === plan.date) {
      setSessionOpen(true);
      track("session_resumed", { percent: Math.round(sessionProgress(session).ratio * 100) });
      return;
    }
    if (session) {
      setPendingStart(plan);
      return;
    }
    beginSession(plan);
  }

  function discardSession() {
    clearActiveSession();
    setSession(null);
    setSessionOpen(false);
    track("session_discarded");
  }

  async function finishSession() {
    if (!user || !session) return;

    const finishedPlan = plans?.get(session.planDate) ?? null;
    const entry = sessionToWorkout(session, finishedPlan, nowISO());
    const updated = await addWorkout(user.uid, entry);

    if (updated.length === 1) {
      track("workout_first_logged", { source: "live_session" });
      firstLogPending.current = true;
    }
    track("workout_log_completed", {
      activity: entry.activity,
      intensity: entry.intensity,
      duration_min: entry.durationMin,
      source: "live_session",
    });

    await markPlanCompleted(user.uid, session.planDate, entry.id).catch((error) => {
      console.error("[workout] Failed to mark plan complete:", error);
    });

    setWorkouts(updated);
    setPlans((current) => {
      const next = new Map(current ?? []);
      const existing = next.get(session.planDate);
      if (existing) next.set(session.planDate, { ...existing, completedWorkoutId: entry.id });
      return next;
    });

    clearActiveSession();
    setSession(null);
    setSessionOpen(false);

    track("share_dialog_opened", { trigger: "post_session" });
    setShareTarget(entry);
  }

  /* ── History handlers (moved verbatim from the Log tab) ────────── */
  async function handleAdd(entry: WorkoutEntry) {
    if (!user) return;
    const updated = await addWorkout(user.uid, entry);
    if (updated.length === 1) {
      track("workout_first_logged", { source: "manual" });
      firstLogPending.current = true;
    }
    setWorkouts(updated);
    track("share_dialog_opened", { trigger: "post_log" });
    setShareTarget(entry);
  }

  async function handleDelete(id: string) {
    if (!user) return;
    setWorkouts((current) => current?.filter((workout) => workout.id !== id) ?? null);
    setWorkouts(await deleteWorkout(user.uid, id));
  }

  const existingPlanFor = useCallback((date: string) => plans?.get(date) ?? null, [plans]);

  const sessionPlanLabel = session ? friendlyDay(session.planDate) : "";

  return (
    <div className="flex flex-col gap-6">
      {/* ── Header ──────────────────────────────────────────────── */}
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">Training</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Workout</h1>
        </div>
        <Button
          onClick={() => {
            setBuilderOpen(true);
            track("plan_builder_opened", { source: "header" });
          }}
          className="h-10 gap-2 rounded-md bg-lime px-4 text-sm font-semibold text-on-lime hover:bg-lime-press"
        >
          <Sparkles className="size-4" strokeWidth={2.25} />
          <span className="hidden sm:inline">Build with AI coach</span>
          <span className="sm:hidden">Build</span>
        </Button>
      </header>

      <Tabs value={tab} onValueChange={(value) => setTab(value as TabId)} className="gap-6">
        <TabsList className="h-10 w-full rounded-md bg-paper-sunken p-1 sm:w-80">
          <TabsTrigger value="plan" className="h-8 rounded-sm text-sm font-medium data-active:bg-paper-raised data-active:text-ink">
            My plan
          </TabsTrigger>
          <TabsTrigger value="history" className="h-8 rounded-sm text-sm font-medium data-active:bg-paper-raised data-active:text-ink">
            History
          </TabsTrigger>
        </TabsList>

        {/* ── My plan ───────────────────────────────────────────── */}
        <TabsContent value="plan" className="flex flex-col gap-4">
          {isLoading ? (
            <PlanSkeleton />
          ) : (
            <>
              <WeekStrip days={week} selected={selected} statusFor={statusFor} onSelect={selectDay} />

              {session && !sessionOpen && session.planDate !== selected && (
                <ResumePill
                  label={`${session.title} · ${sessionPlanLabel}`}
                  elapsed={formatElapsed(now - session.startedAt)}
                  onResume={() => {
                    setSelected(session.planDate);
                    setSessionOpen(true);
                  }}
                />
              )}

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selected}
                  initial={prefersReducedMotion ? false : { opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5"
                >
                  {plan ? (
                    <>
                      <div className="flex flex-col gap-4 lg:sticky lg:top-6 lg:col-span-2">
                        <PlanHero
                          plan={plan}
                          muscles={muscles}
                          progress={sessionForSelected ? sessionProgress(sessionForSelected).ratio : null}
                          completed={Boolean(plan.completedWorkoutId)}
                          canStart={plan.date >= today}
                          onStart={handleStart}
                        />
                        {!plan.completedWorkoutId && plan.date >= today && (
                          <AdjustLinks plan={plan} onRebuild={() => setBuilderOpen(true)} />
                        )}
                      </div>
                      <div className="lg:col-span-3">
                        <PlanExerciseList exercises={plan.exercises} />
                      </div>
                    </>
                  ) : (
                    <div className="lg:col-span-5">
                      <EmptyDay
                        date={selected}
                        trained={trainedDates.has(selected)}
                        isPast={selected < today}
                        onBuild={() => {
                          setBuilderOpen(true);
                          track("plan_builder_opened", { source: "empty_day" });
                        }}
                        onHistory={() => setTab("history")}
                      />
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </>
          )}
        </TabsContent>

        {/* ── History ───────────────────────────────────────────── */}
        <TabsContent value="history">
          <ReminderPrompt open={promptReminders} onDismiss={() => setPromptReminders(false)} />
          {workouts === null ? (
            <HistorySkeleton />
          ) : (
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
              <div className="lg:col-span-2">
                <WorkoutForm onAdd={(entry) => void handleAdd(entry)} />
              </div>
              <div className="lg:col-span-3">
                <WorkoutList
                  workouts={workouts}
                  onDelete={(id) => void handleDelete(id)}
                  onShare={(workout) => {
                    track("share_dialog_opened", { trigger: "history" });
                    setShareTarget(workout);
                  }}
                />
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ── Overlays ────────────────────────────────────────────── */}
      <AnimatePresence>
        {session && sessionOpen && (
          <ActiveSessionView
            key="session"
            session={session}
            onChange={updateSession}
            onMinimize={() => setSessionOpen(false)}
            onFinish={finishSession}
            onDiscard={discardSession}
          />
        )}
      </AnimatePresence>

      <PlanBuilderSheet
        open={builderOpen}
        onOpenChange={setBuilderOpen}
        initialDate={selected}
        existingPlanFor={existingPlanFor}
        onSaved={(saved) => {
          setPlans((current) => new Map(current ?? []).set(saved.date, saved));
          setSelected(saved.date);
          if (tab !== "plan") setTab("plan");
        }}
      />

      <Dialog open={pendingStart !== null} onOpenChange={(next) => !next && setPendingStart(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-[-0.02em] text-ink">
              A session is already running
            </DialogTitle>
            <DialogDescription className="text-sm text-ink-muted">
              “{session?.title}” for {sessionPlanLabel.toLowerCase()} is still in progress. Starting this one
              discards it — nothing from it is saved.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-11 rounded-md border-rule"
              onClick={() => {
                setPendingStart(null);
                if (session) {
                  setSelected(session.planDate);
                  setSessionOpen(true);
                }
              }}
            >
              Resume that one
            </Button>
            <Button
              variant="destructive"
              className="h-11 rounded-md"
              onClick={() => {
                const target = pendingStart;
                setPendingStart(null);
                clearActiveSession();
                if (target) beginSession(target);
              }}
            >
              Discard and start
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ShareWorkoutDialog
        workout={shareTarget}
        streakWeeks={computeWeekStreak(workouts ?? [], today)}
        name={profile?.firstName}
        open={shareTarget !== null}
        onOpenChange={(next) => {
          if (next) return;
          setShareTarget(null);
          if (firstLogPending.current) {
            firstLogPending.current = false;
            setPromptReminders(true);
          }
        }}
      />
    </div>
  );
}

/* ══ Pieces ════════════════════════════════════════════════════════ */

function ResumePill({ label, elapsed, onResume }: { label: string; elapsed: string; onResume: () => void }) {
  return (
    <button
      type="button"
      onClick={onResume}
      className="flex w-full items-center gap-3 rounded-lg border border-ink bg-ink px-4 py-3 text-left text-paper outline-none transition-transform focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px"
    >
      <span className="relative flex size-2.5 shrink-0">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-lime opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2.5 rounded-full bg-lime" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-paper/60">In progress</span>
        <span className="block truncate text-sm font-medium">{label}</span>
      </span>
      <span className="font-mono text-sm tabular-nums text-lime">{elapsed}</span>
      <Play className="size-4 fill-lime text-lime" strokeWidth={0} />
    </button>
  );
}

function AdjustLinks({ plan, onRebuild }: { plan: DayPlan; onRebuild: () => void }) {
  const prompt = `About my "${plan.title}" session for ${plan.date}: can you adjust it? `;
  return (
    <div className="flex items-center justify-center gap-1 text-sm">
      <Link
        href={`/coach?prompt=${encodeURIComponent(prompt)}`}
        className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 font-medium text-moss outline-none transition-colors hover:bg-lime-wash focus-visible:ring-2 focus-visible:ring-moss"
      >
        <MessageCircle className="size-4" strokeWidth={2} />
        Ask coach to adjust
      </Link>
      <span className="text-ink-faint" aria-hidden>·</span>
      <button
        type="button"
        onClick={onRebuild}
        className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 font-medium text-moss outline-none transition-colors hover:bg-lime-wash focus-visible:ring-2 focus-visible:ring-moss"
      >
        <Sparkles className="size-4" strokeWidth={2} />
        Rebuild
      </button>
    </div>
  );
}

function EmptyDay({
  date,
  trained,
  isPast,
  onBuild,
  onHistory,
}: {
  date: string;
  trained: boolean;
  isPast: boolean;
  onBuild: () => void;
  onHistory: () => void;
}) {
  const label = friendlyDay(date);

  return (
    <section className="flex flex-col items-center rounded-lg border border-dashed border-rule-strong bg-paper-raised px-6 py-12 text-center sm:py-16">
      <span className="flex size-12 items-center justify-center rounded-md border border-moss/25 bg-lime-wash text-moss">
        <CalendarPlus className="size-6" strokeWidth={1.75} />
      </span>

      {trained ? (
        <>
          <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-ink">You trained {label.toLowerCase()}</h2>
          <p className="mt-1.5 max-w-sm text-sm text-ink-muted">That session is in your history. No plan was set for this day.</p>
          <Button variant="outline" onClick={onHistory} className="mt-6 h-11 rounded-md border-rule px-5">
            View history
          </Button>
        </>
      ) : isPast ? (
        <>
          <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-ink">Nothing logged {label.toLowerCase()}</h2>
          <p className="mt-1.5 max-w-sm text-sm text-ink-muted">
            Rest days count too. If you did train, add it so your coach can plan around it.
          </p>
          <Button variant="outline" onClick={onHistory} className="mt-6 h-11 rounded-md border-rule px-5">
            Log a past session
          </Button>
        </>
      ) : (
        <>
          <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-ink">No session planned for {label.toLowerCase()}</h2>
          <p className="mt-1.5 max-w-sm text-sm text-ink-muted">
            Tell your coach the focus, time and kit you have. It builds the session around your profile and recent training.
          </p>
          <div className="mt-6 flex w-full max-w-xs flex-col gap-2 sm:max-w-none sm:flex-row sm:justify-center">
            <Button onClick={onBuild} className="h-11 gap-2 rounded-md bg-lime px-5 font-semibold text-on-lime hover:bg-lime-press">
              <Sparkles className="size-4" strokeWidth={2.25} />
              Build with AI coach
            </Button>
            <Link
              href={`/coach?prompt=${encodeURIComponent(`What should I do ${label.toLowerCase() === "today" ? "today" : `on ${label}`}?`)}`}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-2 rounded-md border border-rule bg-paper px-5 text-sm font-medium text-ink outline-none transition-colors",
                "hover:bg-paper-sunken focus-visible:ring-2 focus-visible:ring-moss",
              )}
            >
              <MessageCircle className="size-4" strokeWidth={2} />
              Talk it through
            </Link>
          </div>
        </>
      )}
    </section>
  );
}

/** Mirrors strip + hero + list geometry so load → content causes no shift. */
function PlanSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy aria-label="Loading your plan">
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: 7 }).map((_, index) => (
          <Skeleton key={index} className="h-[68px] rounded-md bg-paper-sunken" />
        ))}
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        <div className="rounded-lg border border-rule bg-paper-raised p-6 lg:col-span-2">
          <Skeleton className="h-3 w-32 rounded bg-paper-sunken" />
          <Skeleton className="mt-3 h-7 w-3/4 rounded bg-paper-sunken" />
          <Skeleton className="mt-5 h-[62px] w-full rounded-md bg-paper-sunken" />
          <div className="mt-5 flex gap-1.5">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-6 w-20 rounded-full bg-paper-sunken" />
            ))}
          </div>
          <Skeleton className="mt-6 h-12 w-full rounded-md bg-paper-sunken" />
        </div>
        <div className="rounded-lg border border-rule bg-paper-raised p-5 lg:col-span-3">
          <Skeleton className="h-3 w-20 rounded bg-paper-sunken" />
          <div className="mt-3 divide-y divide-rule">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3.5 py-3">
                <Skeleton className="size-14 shrink-0 rounded-md bg-paper-sunken" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2 rounded bg-paper-sunken" />
                  <Skeleton className="h-3 w-1/3 rounded bg-paper-sunken" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
      <div className="rounded-lg border border-rule bg-paper-raised p-6 lg:col-span-2">
        <Skeleton className="h-3 w-28 rounded bg-paper-sunken" />
        <div className="mt-6 flex flex-wrap gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-md bg-paper-sunken" />
          ))}
        </div>
        <Skeleton className="mt-6 h-11 w-full rounded-md bg-paper-sunken" />
        <Skeleton className="mt-4 h-20 w-full rounded-md bg-paper-sunken" />
      </div>
      <div className="rounded-lg border border-rule bg-paper-raised p-6 lg:col-span-3">
        <Skeleton className="h-3 w-20 rounded bg-paper-sunken" />
        <div className="mt-4 divide-y divide-rule">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-start gap-4 py-4">
              <Skeleton className="size-10 shrink-0 rounded-md bg-paper-sunken" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/5 rounded bg-paper-sunken" />
                <Skeleton className="h-3 w-3/5 rounded bg-paper-sunken" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
