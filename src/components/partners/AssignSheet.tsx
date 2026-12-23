// src/components/partners/AssignSheet.tsx
"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2, Plus, Trash2, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { ACTIVITIES } from "@/lib/profile";
import { INTENSITIES } from "@/lib/workouts";
import {
  COACH_ASSIGN_MAX_DATES,
  COACH_ASSIGN_MAX_EXERCISES,
} from "@/lib/coach-link";
import { shiftISO } from "@/lib/data-grants";

/**
 * ── THE COMPOSER ────────────────────────────────────────────────────
 * What a trainer fills in to set a session: the movements, the
 * prescription, how long, how hard, which days, and a line to the
 * client.
 *
 * ── SETS AND REPS ARE FREE TEXT, ON PURPOSE ─────────────────────────
 * `prescription` is a string — "3 × 10", "4 × 8 @ 60kg", "2 × 30s",
 * "15 min easy". Three numeric fields (sets, reps, load) would have
 * been tidier to validate and would have made half of real coaching
 * unsayable: a timed hold has no reps, a pyramid has no single rep
 * count, and "as many as you can with good form" is a prescription a
 * coach actually gives. The log's `StrengthSet` is structured because
 * progressive overload needs arithmetic; an instruction to a human
 * does not.
 *
 * ── DAYS ARE CHIPS, NOT A DATE RANGE ────────────────────────────────
 * Because a training week is not contiguous. A trainer setting
 * Monday, Wednesday and Friday with a range picker has to do it three
 * times; with chips it is three taps. Past days are not offered at
 * all — the route refuses them, and an input that offers what the
 * server rejects is a bug waiting to be filed.
 * ─────────────────────────────────────────────────────────────────────
 */

interface ExerciseRow {
  name: string;
  prescription: string;
  note: string;
}

const BLANK: ExerciseRow = { name: "", prescription: "", note: "" };

/** Today plus the next thirteen days — the horizon a trainer plans on. */
function offerableDates(): string[] {
  const today = new Date().toISOString().slice(0, 10);
  return Array.from({ length: 14 }, (_, index) => shiftISO(today, index));
}

export function AssignSheet({
  clientCount,
  clientLabel,
  onClose,
  onSubmit,
}: {
  clientCount: number;
  /** "Tolu" for one, "4 clients" for several. */
  clientLabel: string;
  onClose: () => void;
  onSubmit: (payload: {
    dates: string[];
    title: string;
    activity: string;
    intensity: string;
    estimatedMinutes: number;
    exercises: { name: string; prescription: string; note?: string }[];
    note: string;
  }) => Promise<string | null>;
}) {
  const prefersReducedMotion = useReducedMotion();
  const dates = offerableDates();

  const [selectedDates, setSelectedDates] = useState<Set<string>>(
    new Set([dates[0]]),
  );
  const [title, setTitle] = useState("");
  const [activity, setActivity] = useState<string>("bodyweight");
  const [intensity, setIntensity] = useState<string>("moderate");
  const [minutes, setMinutes] = useState("40");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<ExerciseRow[]>([{ ...BLANK }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filled = rows.filter(
    (row) => row.name.trim() && row.prescription.trim(),
  );
  const canSubmit =
    !busy && filled.length > 0 && selectedDates.size > 0 && clientCount > 0;

  function toggleDate(date: string) {
    setSelectedDates((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else if (next.size < COACH_ASSIGN_MAX_DATES) next.add(date);
      return next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);

    const message = await onSubmit({
      dates: Array.from(selectedDates).sort(),
      title: title.trim(),
      activity,
      intensity,
      estimatedMinutes: Number(minutes) || 40,
      exercises: filled.map((row) => ({
        name: row.name.trim(),
        prescription: row.prescription.trim(),
        ...(row.note.trim() ? { note: row.note.trim() } : {}),
      })),
      note: note.trim(),
    });

    if (message) {
      setError(message);
      setBusy(false);
      return;
    }
    onClose();
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0 }}
        className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-0 sm:items-center sm:p-6"
      >
        <motion.form
          onSubmit={(event) => void submit(event)}
          initial={prefersReducedMotion ? false : { y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { y: 16, opacity: 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 32 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-sheet-heading"
          className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-lg border border-rule bg-paper-raised p-6 sm:rounded-lg sm:p-7"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
                Set the work
              </p>
              <h2
                id="assign-sheet-heading"
                className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink"
              >
                For {clientLabel}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-rule text-ink-faint outline-none transition-colors hover:bg-paper-sunken hover:text-ink-muted"
            >
              <X className="size-3.5" strokeWidth={2} />
            </button>
          </div>

          {/* ── Days ──────────────────────────────────────────────── */}
          <fieldset className="mt-6">
            <legend className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
              Which days
            </legend>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {dates.map((date) => {
                const on = selectedDates.has(date);
                const day = new Date(`${date}T00:00:00Z`);
                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => toggleDate(date)}
                    aria-pressed={on}
                    className={cn(
                      "rounded-full border px-3 py-2 text-[12px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-moss",
                      on
                        ? "border-moss bg-lime-wash text-moss"
                        : "border-rule text-ink-muted hover:bg-paper-sunken hover:text-ink",
                    )}
                  >
                    <span className="font-mono uppercase tracking-wider">
                      {day.toLocaleDateString(undefined, {
                        weekday: "short",
                        timeZone: "UTC",
                      })}
                    </span>{" "}
                    {day.getUTCDate()}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* ── Shape ─────────────────────────────────────────────── */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Text
              label="Session name"
              value={title}
              onChange={setTitle}
              placeholder="Lower body · week 2"
            />
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Minutes"
                value={minutes}
                onChange={setMinutes}
                options={["20", "30", "40", "45", "60", "75", "90"].map(
                  (value) => ({ value, label: value }),
                )}
              />
              <Select
                label="Effort"
                value={intensity}
                onChange={setIntensity}
                options={INTENSITIES.map((item) => ({
                  value: item.id,
                  label: item.label,
                }))}
              />
            </div>
            <Select
              label="Activity"
              value={activity}
              onChange={setActivity}
              options={ACTIVITIES.map((item) => ({
                value: item.id,
                label: item.label,
              }))}
            />
          </div>

          {/* ── Movements ─────────────────────────────────────────── */}
          <fieldset className="mt-6">
            <legend className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
              Movements
            </legend>
            <div className="mt-2.5 space-y-2.5">
              {rows.map((row, index) => (
                <div
                  key={index}
                  className="rounded-md border border-rule bg-paper-sunken p-3"
                >
                  <div className="flex gap-2">
                    <input
                      value={row.name}
                      maxLength={60}
                      onChange={(event) =>
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === index
                              ? { ...item, name: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="Goblet squat"
                      aria-label={`Movement ${index + 1}`}
                      className="min-w-0 flex-[3] rounded-md border border-rule bg-paper px-3 py-2.5 text-[14px] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-moss focus-visible:ring-2 focus-visible:ring-moss"
                    />
                    <input
                      value={row.prescription}
                      maxLength={60}
                      onChange={(event) =>
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === index
                              ? { ...item, prescription: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="3 × 10 @ 16kg"
                      aria-label={`Prescription ${index + 1}`}
                      className="min-w-0 flex-[2] rounded-md border border-rule bg-paper px-3 py-2.5 font-mono text-[13px] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-moss focus-visible:ring-2 focus-visible:ring-moss"
                    />
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) =>
                            prev.filter((_, i) => i !== index),
                          )
                        }
                        aria-label={`Remove movement ${index + 1}`}
                        className="flex size-10 shrink-0 items-center justify-center rounded-md border border-rule text-ink-faint outline-none transition-colors hover:bg-paper hover:text-danger"
                      >
                        <Trash2 className="size-3.5" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                  <input
                    value={row.note}
                    maxLength={160}
                    onChange={(event) =>
                      setRows((prev) =>
                        prev.map((item, i) =>
                          i === index
                            ? { ...item, note: event.target.value }
                            : item,
                        ),
                      )
                    }
                    placeholder="Cue, tempo, or a substitution (optional)"
                    aria-label={`Note for movement ${index + 1}`}
                    className="mt-2 w-full rounded-md border border-rule bg-paper px-3 py-2 text-[13px] text-ink-muted outline-none transition-colors placeholder:text-ink-faint focus:border-moss focus-visible:ring-2 focus-visible:ring-moss"
                  />
                </div>
              ))}
            </div>

            {rows.length < COACH_ASSIGN_MAX_EXERCISES && (
              <button
                type="button"
                onClick={() => setRows((prev) => [...prev, { ...BLANK }])}
                className="mt-2.5 flex items-center gap-1.5 rounded-full border border-rule px-4 py-2 text-[13px] text-ink-muted outline-none transition-colors hover:bg-paper-sunken hover:text-ink"
              >
                <Plus className="size-3.5" strokeWidth={2.5} />
                Add movement
              </button>
            )}
          </fieldset>

          {/* ── A line to the client ──────────────────────────────── */}
          <label className="mt-6 block">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
              Note to {clientLabel} (optional)
            </span>
            <textarea
              value={note}
              maxLength={400}
              rows={2}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Warm up properly before the squats — 5 min on the bike."
              className="mt-1.5 w-full resize-y rounded-md border border-rule bg-paper px-3.5 py-3 text-[14px] leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-moss focus-visible:ring-2 focus-visible:ring-moss"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-md border border-danger/25 bg-laterite-wash px-3.5 py-2.5 text-[13px] leading-relaxed text-danger"
            >
              {error}
            </p>
          )}

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-rule pt-5">
            <p className="text-[12px] leading-relaxed text-ink-faint">
              {filled.length === 0
                ? "Add at least one movement."
                : `${filled.length} movement${filled.length === 1 ? "" : "s"} · ${selectedDates.size} day${selectedDates.size === 1 ? "" : "s"}`}
            </p>
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-3 text-[15px] font-semibold text-on-lime outline-none transition-all hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px disabled:opacity-40"
            >
              {busy && (
                <Loader2 className="size-4 animate-spin" strokeWidth={2.5} />
              )}
              Send it
            </button>
          </div>
        </motion.form>
      </motion.div>
    </AnimatePresence>
  );
}

/* ── Bits ─────────────────────────────────────────────────────────── */

function Text({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
        {label}
      </span>
      <input
        type="text"
        value={value}
        maxLength={80}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-md border border-rule bg-paper px-3.5 py-2.5 text-[14px] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-moss focus-visible:ring-2 focus-visible:ring-moss"
      />
    </label>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-md border border-rule bg-paper px-3 py-2.5 text-[14px] text-ink outline-none transition-colors focus:border-moss focus-visible:ring-2 focus-visible:ring-moss"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
