// src/lib/workout-session.ts
import { planToNotes, type DayPlan } from "@/lib/plans";
import { elapsedToMinutes } from "@/lib/session-timer";
import type { StrengthSet, WorkoutEntry } from "@/lib/workouts";

/**
 * ── LIVE SESSION ────────────────────────────────────────────────────
 * The set-by-set tracker behind the Workout tab's "Start workout".
 *
 * A plan says "Lateral raise — 3 × 12". A session turns that into three
 * rows the user ticks off, each with the weight and reps they actually
 * did. When the session finishes, those rows become the `strength`
 * field of a normal WorkoutEntry, so the coach sees real loads for
 * progressive overload instead of the prescription echoed back.
 *
 * PERSISTENCE. localStorage, for the reason session-timer.ts gives: a
 * session lasts 45 minutes with the phone in a pocket, and the PWA will
 * be backgrounded and likely reloaded before it ends. Everything needed
 * to resume — including the start TIMESTAMP, never an elapsed counter —
 * is on disk after every change. Firestore sees the session once, as a
 * finished workout; half-done sessions are not history.
 *
 * ONE SESSION AT A TIME, keyed to the plan's date. Starting a different
 * day's plan while one is running asks first (see the page).
 * ─────────────────────────────────────────────────────────────────────
 */

const STORAGE_KEY = "adimfit:active-session:v1";

/** Same ceiling as the session stopwatch: older than this was abandoned. */
const MAX_SESSION_MS = 12 * 60 * 60 * 1000;

export const DEFAULT_REST_SECONDS = 60;

export interface SessionSet {
  /** What the plan asked for, shown greyed in the input. */
  targetReps: number | null;
  /** Timed sets ("30s hold") have a duration instead of reps. */
  targetSeconds: number | null;
  weightKg: number | null;
  reps: number | null;
  done: boolean;
}

export interface SessionExercise {
  name: string;
  prescription: string;
  note?: string;
  sets: SessionSet[];
}

export interface ActiveSession {
  planDate: string;
  title: string;
  activity: DayPlan["activity"];
  intensity: DayPlan["intensity"];
  estimatedMinutes: number;
  startedAt: number;
  restSeconds: number;
  exercises: SessionExercise[];
}

/* ══ Prescription parsing ═════════════════════════════════════════ */

interface ParsedPrescription {
  sets: number;
  reps: number | null;
  seconds: number | null;
  weightKg: number | null;
}

/**
 * Reads the coach's prescription strings. The coach is told to write
 * "3 × 10", "4 × 8 @ 60kg", "2 × 30s hold" or "20 min steady"; anything
 * else becomes ONE set with no target, which still ticks and logs.
 * Over-parsing is the risk here, not under-parsing: a wrong target is
 * worse than an empty one.
 */
export function parsePrescription(prescription: string): ParsedPrescription {
  const text = prescription.toLowerCase().replace(/\s+/g, " ").trim();

  const weightMatch = text.match(/@\s*(\d+(?:\.\d+)?)\s*kg/);
  const weightKg = weightMatch ? Number(weightMatch[1]) : null;

  // "3 × 10", "3x10", "3 x 8-12" (lower bound becomes the target).
  const setsReps = text.match(/(\d+)\s*[×x*]\s*(\d+)(?:\s*[-–]\s*\d+)?\s*(s|sec|secs|seconds|min|mins)?\b/);
  if (setsReps) {
    const sets = clamp(Number(setsReps[1]), 1, 10);
    const value = Number(setsReps[2]);
    const unit = setsReps[3];
    if (unit && unit.startsWith("min")) {
      return { sets, reps: null, seconds: value * 60, weightKg };
    }
    if (unit) return { sets, reps: null, seconds: value, weightKg };
    return { sets, reps: value, seconds: null, weightKg };
  }

  const minutes = text.match(/^(\d+)\s*(min|mins|minutes)\b/);
  if (minutes) {
    return { sets: 1, reps: null, seconds: Number(minutes[1]) * 60, weightKg };
  }

  const seconds = text.match(/^(\d+)\s*(s|sec|secs|seconds)\b/);
  if (seconds) {
    return { sets: 1, reps: null, seconds: Number(seconds[1]), weightKg };
  }

  const repsOnly = text.match(/^(\d+)\s*(reps?)?\b/);
  if (repsOnly) {
    return { sets: 1, reps: Number(repsOnly[1]), seconds: null, weightKg };
  }

  return { sets: 1, reps: null, seconds: null, weightKg };
}

/** "60s rest", "rest 90 seconds", "2 min rest" → seconds. */
export function parseRest(note: string | undefined): number | null {
  if (!note) return null;
  const text = note.toLowerCase();
  if (!text.includes("rest")) return null;
  const match = text.match(/(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds|min|mins|minutes)\b/);
  if (!match) return null;
  const value = Number(match[1]);
  return match[2].startsWith("m") ? Math.round(value * 60) : Math.round(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* ══ Construction ═════════════════════════════════════════════════ */

export function sessionFromPlan(plan: DayPlan): ActiveSession {
  const rests: number[] = [];

  const exercises = plan.exercises.map<SessionExercise>((exercise) => {
    const parsed = parsePrescription(exercise.prescription);
    const rest = parseRest(exercise.note);
    if (rest) rests.push(rest);

    return {
      name: exercise.name,
      prescription: exercise.prescription,
      ...(exercise.note ? { note: exercise.note } : {}),
      sets: Array.from({ length: parsed.sets }, () => ({
        targetReps: parsed.reps,
        targetSeconds: parsed.seconds,
        weightKg: parsed.weightKg,
        reps: null,
        done: false,
      })),
    };
  });

  return {
    planDate: plan.date,
    title: plan.title,
    activity: plan.activity,
    intensity: plan.intensity,
    estimatedMinutes: plan.estimatedMinutes,
    startedAt: Date.now(),
    // The plan's own rest prescription when it gives one; the first
    // stated rest is the working-set rest in practice.
    restSeconds: rests[0] ?? DEFAULT_REST_SECONDS,
    exercises,
  };
}

/* ══ Progress ═════════════════════════════════════════════════════ */

export function sessionProgress(session: ActiveSession): {
  done: number;
  total: number;
  ratio: number;
} {
  let done = 0;
  let total = 0;
  for (const exercise of session.exercises) {
    for (const set of exercise.sets) {
      total += 1;
      if (set.done) done += 1;
    }
  }
  return { done, total, ratio: total === 0 ? 0 : done / total };
}

/** Index of the first exercise with an unfinished set, or the last. */
export function currentExerciseIndex(session: ActiveSession): number {
  const index = session.exercises.findIndex((exercise) =>
    exercise.sets.some((set) => !set.done),
  );
  return index === -1 ? Math.max(0, session.exercises.length - 1) : index;
}

/* ══ Finishing ════════════════════════════════════════════════════ */

/**
 * The workout this session produces. Only COMPLETED sets count: a set
 * the user skipped was not lifted, and logging it would teach the coach
 * a load the user never moved.
 */
export function sessionToWorkout(
  session: ActiveSession,
  plan: DayPlan | null,
  nowIso: string,
): WorkoutEntry {
  const strength: StrengthSet[] = [];

  for (const exercise of session.exercises) {
    const done = exercise.sets.filter((set) => set.done);
    if (done.length === 0) continue;
    // Timed holds have no reps; they are described in the notes instead.
    const reps = done
      .map((set) => set.reps ?? set.targetReps)
      .filter((value): value is number => typeof value === "number" && value > 0);
    if (reps.length === 0) continue;

    const weights = done
      .map((set) => set.weightKg)
      .filter((value): value is number => typeof value === "number" && value > 0);

    strength.push({
      exercise: exercise.name,
      sets: done.length,
      // The typical set, not the best one: the coach progresses from
      // what was repeatable.
      reps: mode(reps),
      ...(weights.length > 0 ? { weightKg: Math.max(...weights) } : {}),
    });
  }

  const { done, total } = sessionProgress(session);
  const summary = `Completed ${done} of ${total} sets in the live tracker.`;

  return {
    id: crypto.randomUUID(),
    activity: session.activity,
    title: session.title,
    date: session.planDate,
    durationMin: elapsedToMinutes(Date.now() - session.startedAt),
    intensity: session.intensity,
    notes: plan ? `${planToNotes(plan)}\n\n${summary}` : summary,
    ...(strength.length > 0 ? { strength } : {}),
    createdAt: nowIso,
  };
}

function mode(values: number[]): number {
  const counts = new Map<number, number>();
  let best = values[0];
  let bestCount = 0;
  for (const value of values) {
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/* ══ Storage ══════════════════════════════════════════════════════ */

export function readActiveSession(): ActiveSession | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const session = JSON.parse(raw) as ActiveSession;
    const age = Date.now() - session.startedAt;
    if (
      !Array.isArray(session.exercises) ||
      !Number.isFinite(session.startedAt) ||
      age < 0 ||
      age > MAX_SESSION_MS
    ) {
      clearActiveSession();
      return null;
    }
    return session;
  } catch {
    clearActiveSession();
    return null;
  }
}

export function writeActiveSession(session: ActiveSession): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Private mode or full storage: the session still runs for this
    // page's lifetime, it just won't survive a reload.
  }
}

export function clearActiveSession(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing useful to do.
  }
}
