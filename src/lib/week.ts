// src/lib/week.ts

/**
 * Local-calendar helpers for the Workout tab's week strip.
 *
 * Everything is yyyy-mm-dd in the DEVICE's zone, matching `todayISO()`
 * in workouts.ts and the date IDs plans are stored under. Mixing in a
 * UTC date here would put a Lagos user's 00:30 session on yesterday.
 */

export interface WeekDay {
  iso: string;
  /** "M", "T", … */
  letter: string;
  /** "Mon" */
  short: string;
  /** Day of month, "14". */
  dayOfMonth: string;
  isToday: boolean;
  isPast: boolean;
}

export function toISODate(date: Date): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function fromISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Monday-to-Sunday around `anchor`. Monday-first because the training
 * week people plan around starts on a workday, and the streak rule
 * ("2+ sessions in a week") reads naturally against it.
 */
export function weekOf(anchor: Date = new Date()): WeekDay[] {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset);

  const today = toISODate(new Date());

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const iso = toISODate(date);
    return {
      iso,
      letter: date.toLocaleDateString(undefined, { weekday: "narrow" }),
      short: date.toLocaleDateString(undefined, { weekday: "short" }),
      dayOfMonth: String(date.getDate()),
      isToday: iso === today,
      isPast: iso < today,
    };
  });
}

export function addDays(iso: string, days: number): string {
  const date = fromISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** "Today", "Tomorrow", or "Thursday 18 Dec". */
export function friendlyDay(iso: string): string {
  const today = toISODate(new Date());
  if (iso === today) return "Today";
  if (iso === addDays(today, 1)) return "Tomorrow";
  if (iso === addDays(today, -1)) return "Yesterday";
  return fromISODate(iso).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}
