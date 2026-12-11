// src/components/workout/PlanBuilderSheet.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ArrowLeft, RefreshCw, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/components/providers/AuthProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import { saveMessage } from "@/lib/chat";
import { extractPlan, savePlan, type DayPlan } from "@/lib/plans";
import {
  BUILDER_EQUIPMENT,
  BUILDER_FOCUS,
  BUILDER_INTENSITY,
  BUILDER_MINUTES,
  MAX_BUILDER_NOTE,
  type BuilderEquipmentId,
  type BuilderFocusId,
  type BuilderIntensityId,
} from "@/lib/plan-builder";
import { addDays, friendlyDay, fromISODate } from "@/lib/week";
import { todayISO } from "@/lib/workouts";
import { PlanExerciseList } from "@/components/workout/PlanExerciseList";

interface PlanBuilderSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-selected date — the day showing on the Workout tab. */
  initialDate: string;
  /** Existing, unlogged plan for a date, so the user is told it will be replaced. */
  existingPlanFor: (date: string) => DayPlan | null;
  onSaved: (plan: DayPlan) => void;
}

type Phase =
  | { name: "form" }
  | { name: "building" }
  | { name: "preview"; plan: DayPlan; text: string; request: string; raw: string }
  | { name: "declined"; text: string }
  | { name: "error"; message: string };

/**
 * "Build with AI coach" — a short form that becomes one request to the
 * coach, then a preview the user accepts before anything is saved.
 *
 * Preview-then-save rather than save-on-return because a plan is one
 * per day: a new one silently replacing a plan the user was about to
 * start would be a nasty surprise. Accepting writes the plan AND both
 * turns into the Coach transcript, so the conversation knows what it
 * built and the user can say "make it shorter" there.
 */
export function PlanBuilderSheet({
  open,
  onOpenChange,
  initialDate,
  existingPlanFor,
  onSaved,
}: PlanBuilderSheetProps) {
  const prefersReducedMotion = useReducedMotion();
  const { user } = useAuth();
  const { profile } = useProfile();

  const today = todayISO();
  const dateOptions = useMemo(
    () => Array.from({ length: 4 }, (_, index) => addDays(today, index)),
    [today],
  );

  const [date, setDate] = useState(initialDate >= today ? initialDate : today);
  const [focus, setFocus] = useState<BuilderFocusId>("full-body");
  const [equipment, setEquipment] = useState<BuilderEquipmentId[]>(["none"]);
  const [minutes, setMinutes] = useState<number>(30);
  const [intensity, setIntensity] = useState<BuilderIntensityId>("moderate");
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState<Phase>({ name: "form" });
  const [saving, setSaving] = useState(false);

  // Each opening starts from the day on screen and the user's profile
  // equipment — the most likely answers, so most builds are two taps.
  useEffect(() => {
    if (!open) return;
    setDate(initialDate >= today ? initialDate : today);
    setPhase({ name: "form" });
    const fromProfile = profile?.equipment?.filter((id) => id !== "mat") ?? [];
    setEquipment(fromProfile.length > 0 ? fromProfile : ["none"]);
  }, [open, initialDate, today, profile?.equipment]);

  const replacing = existingPlanFor(date);

  async function build() {
    if (!user) return;
    setPhase({ name: "building" });
    track("plan_builder_submitted", { focus, minutes, intensity, equipment_count: equipment.length });

    try {
      const idToken = await user.getIdToken();
      const response = await fetch("/api/workout-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          date,
          focus,
          equipment,
          minutes,
          intensity,
          note: note.trim() || undefined,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });

      const data: { reply?: string; request?: string; error?: string } = await response
        .json()
        .catch(() => ({}));

      if (!response.ok || !data.reply || !data.request) {
        throw new Error(data.error ?? "Your coach couldn't build that just now.");
      }

      const { text, plan } = extractPlan(data.reply);
      if (!plan) {
        // The coach chose not to prescribe — usually a safety call on
        // something in the note. Show its words; never force a card.
        track("plan_builder_declined", { focus });
        setPhase({ name: "declined", text });
        return;
      }

      track("plan_builder_previewed", { exercise_count: plan.exercises.length });
      setPhase({ name: "preview", plan, text, request: data.request, raw: data.reply });
    } catch (error) {
      setPhase({
        name: "error",
        message: error instanceof Error ? error.message : "Something went wrong.",
      });
    }
  }

  async function accept() {
    if (!user || phase.name !== "preview") return;
    setSaving(true);
    try {
      await savePlan(user.uid, phase.plan);
      // Both turns, so the Coach tab shows the exchange and the card.
      const at = Date.now();
      await saveMessage(user.uid, {
        id: crypto.randomUUID(),
        role: "user",
        content: phase.request,
        createdAt: new Date(at).toISOString(),
      });
      await saveMessage(user.uid, {
        id: crypto.randomUUID(),
        role: "coach",
        content: phase.raw,
        // One millisecond later so ordering by timestamp is stable.
        createdAt: new Date(at + 1).toISOString(),
      });
      track("plan_prescribed", {
        activity: phase.plan.activity,
        intensity: phase.plan.intensity,
        exercise_count: phase.plan.exercises.length,
        estimated_minutes: phase.plan.estimatedMinutes,
        source: "plan_builder",
      });
      onSaved(phase.plan);
      onOpenChange(false);
    } catch (error) {
      console.error("[plan-builder] Failed to save plan:", error);
      setPhase({ name: "error", message: "Couldn't save the plan. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  const fade = prefersReducedMotion
    ? {}
    : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -6 }, transition: { duration: 0.18 } };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-lg border-rule bg-paper p-0 sm:mx-auto sm:max-w-xl"
      >
        <SheetHeader className="gap-1.5 border-b border-rule px-5 pb-4 pt-5 sm:px-6">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
            <Sparkles className="size-3" strokeWidth={2.25} />
            AI coach
          </p>
          <SheetTitle className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
            {phase.name === "preview" ? phase.plan.title : "Build a session"}
          </SheetTitle>
          <SheetDescription className="text-sm text-ink-muted">
            {phase.name === "preview"
              ? `${friendlyDay(phase.plan.date)} · ${phase.plan.estimatedMinutes} min`
              : "Your coach plans around your profile, recent training and anything you add below."}
          </SheetDescription>
        </SheetHeader>

        <AnimatePresence mode="wait" initial={false}>
          {phase.name === "form" && (
            <motion.div key="form" {...fade} className="flex flex-col gap-6 px-5 py-6 sm:px-6">
              <Field label="Day">
                <ChoiceGroup
                  value={date}
                  onChange={setDate}
                  options={dateOptions.map((iso) => ({ id: iso, label: dayChipLabel(iso, today) }))}
                />
              </Field>

              <Field label="Focus">
                <ChoiceGroup value={focus} onChange={(id) => setFocus(id as BuilderFocusId)} options={BUILDER_FOCUS} />
              </Field>

              <Field label="Equipment" hint="Pick everything you have today">
                <ToggleGroup
                  multiple
                  value={equipment}
                  onValueChange={(next) => setEquipment(nextEquipment(equipment, next as BuilderEquipmentId[]))}
                  className="flex flex-wrap justify-start gap-2"
                  spacing={2}
                >
                  {BUILDER_EQUIPMENT.filter((item) => item.id !== "mat").map((item) => (
                    <ToggleGroupItem key={item.id} value={item.id} className={chipClass}>
                      {equipmentChipLabel(item.id, item.label)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <Field label="Length">
                  <ChoiceGroup
                    value={String(minutes)}
                    onChange={(id) => setMinutes(Number(id))}
                    options={BUILDER_MINUTES.map((value) => ({ id: String(value), label: `${value}m` }))}
                  />
                </Field>
                <Field label="Intensity">
                  <ChoiceGroup value={intensity} onChange={(id) => setIntensity(id as BuilderIntensityId)} options={BUILDER_INTENSITY} />
                </Field>
              </div>

              <Field label="Anything else?" hint="Optional">
                <Textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value.slice(0, MAX_BUILDER_NOTE))}
                  placeholder="e.g. left knee is a bit sore, no jumping — I'm in a flat"
                  rows={2}
                  className="resize-none border-rule bg-paper-raised text-[15px] text-ink placeholder:text-ink-faint focus-visible:border-moss focus-visible:ring-0"
                />
              </Field>

              {replacing && !replacing.completedWorkoutId && (
                <p className="flex items-start gap-2 rounded-md border border-ochre/40 bg-laterite-wash px-3.5 py-3 text-sm text-ink">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-laterite" strokeWidth={2} />
                  {friendlyDay(date)} already has “{replacing.title}”. Accepting a new session replaces it.
                </p>
              )}
            </motion.div>
          )}

          {phase.name === "building" && (
            <motion.div key="building" {...fade} className="flex flex-col gap-4 px-5 py-6 sm:px-6" aria-busy aria-live="polite">
              <p className="text-sm text-ink-muted">Your coach is putting the session together…</p>
              <div className="space-y-2">
                <Skeleton className="h-4 w-11/12 rounded bg-paper-sunken" />
                <Skeleton className="h-4 w-8/12 rounded bg-paper-sunken" />
              </div>
              <div className="divide-y divide-rule rounded-lg border border-rule bg-paper-raised px-3">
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
            </motion.div>
          )}

          {phase.name === "preview" && (
            <motion.div key="preview" {...fade} className="flex flex-col gap-4 px-5 py-6 sm:px-6">
              {phase.text && <CoachNote text={phase.text} />}
              <PlanExerciseList exercises={phase.plan.exercises} />
            </motion.div>
          )}

          {(phase.name === "declined" || phase.name === "error") && (
            <motion.div key="message" {...fade} className="px-5 py-6 sm:px-6">
              {phase.name === "declined" ? (
                <CoachNote text={phase.text} />
              ) : (
                <p role="alert" className="flex items-start gap-2 rounded-md border border-danger/30 bg-laterite-wash px-3.5 py-3 text-sm text-ink">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" strokeWidth={2} />
                  {phase.message}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <SheetFooter className="sticky bottom-0 flex-row gap-2 border-t border-rule bg-paper px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6">
          {phase.name === "form" && (
            <Button onClick={() => void build()} className={primaryClass}>
              <Sparkles className="size-4" strokeWidth={2.25} />
              Build my session
            </Button>
          )}
          {phase.name === "building" && (
            <Button disabled className={primaryClass}>
              Building…
            </Button>
          )}
          {phase.name === "preview" && (
            <>
              <Button variant="outline" onClick={() => setPhase({ name: "form" })} className={secondaryClass} disabled={saving}>
                <ArrowLeft className="size-4" strokeWidth={2} />
                Change
              </Button>
              <Button onClick={() => void accept()} className={primaryClass} disabled={saving}>
                {saving ? "Saving…" : "Use this session"}
              </Button>
            </>
          )}
          {(phase.name === "declined" || phase.name === "error") && (
            <>
              <Button variant="outline" onClick={() => setPhase({ name: "form" })} className={secondaryClass}>
                <ArrowLeft className="size-4" strokeWidth={2} />
                Edit request
              </Button>
              <Button onClick={() => void build()} className={primaryClass}>
                <RefreshCw className="size-4" strokeWidth={2} />
                Try again
              </Button>
            </>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

const primaryClass =
  "h-12 flex-1 gap-2 rounded-md bg-lime text-[15px] font-semibold text-on-lime hover:bg-lime-press";
const secondaryClass =
  "h-12 gap-2 rounded-md border-rule bg-paper-raised px-4 text-[15px] font-medium text-ink hover:bg-paper-sunken";
const chipClass = cn(
  "h-9 rounded-md border border-rule bg-paper-raised px-3.5 text-sm font-medium text-ink-muted",
  "hover:border-rule-strong hover:bg-paper-raised hover:text-ink",
  "data-pressed:border-moss data-pressed:bg-lime-wash data-pressed:text-moss-deep aria-pressed:border-moss aria-pressed:bg-lime-wash aria-pressed:text-moss-deep",
);

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">{label}</span>
        {hint && <span className="text-xs text-ink-faint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** Single-select chips, built on ToggleGroup so keyboard and ARIA come free. */
function ChoiceGroup({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (id: string) => void;
  options: readonly { id: string; label: string }[];
}) {
  return (
    <ToggleGroup
      value={[value]}
      // Single-select must not be clearable — re-tapping the chosen
      // chip would otherwise leave the request without a value.
      onValueChange={(next) => {
        if (next.length > 0) onChange(String(next[next.length - 1]));
      }}
      className="flex flex-wrap justify-start gap-2"
      spacing={2}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.id} value={option.id} className={chipClass}>
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function CoachNote({ text }: { text: string }) {
  return (
    <div className="rounded-lg border border-moss/25 bg-lime-wash px-4 py-3.5">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">From your coach</p>
      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink">
        {text.replace(/\*\*(.+?)\*\*/g, "$1")}
      </p>
    </div>
  );
}

/** "Today", "Tomorrow", then short weekdays — chips have no room for dates. */
function dayChipLabel(iso: string, today: string): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, 1)) return "Tomorrow";
  return fromISODate(iso).toLocaleDateString(undefined, { weekday: "short" });
}

function equipmentChipLabel(id: string, label: string): string {
  if (id === "gym") return "Full gym";
  if (id === "none") return "Bodyweight only";
  return label;
}

/**
 * "Bodyweight only" and any piece of kit are mutually exclusive: picking
 * kit drops "none", picking "none" clears the kit, and an empty
 * selection falls back to "none" so the request is never ambiguous.
 */
function nextEquipment(
  previous: BuilderEquipmentId[],
  next: BuilderEquipmentId[],
): BuilderEquipmentId[] {
  const added = next.find((id) => !previous.includes(id));
  if (added === "none") return ["none"];
  const kit = next.filter((id) => id !== "none");
  return kit.length > 0 ? kit : ["none"];
}
