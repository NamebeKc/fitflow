// src/lib/plan-builder.ts
import { EQUIPMENT, type EquipmentId } from "@/lib/profile";

/**
 * ── PLAN BUILDER REQUEST ────────────────────────────────────────────
 * The shape the Workout tab's "Build with AI coach" sheet sends to
 * /api/workout-plan. Shared by client and server so both validate
 * against the same lists; the server never trusts the client's.
 *
 * The builder does not get its own prompt. It becomes one user turn
 * to the SAME coach — same safety rules, same profile, same history —
 * which is what makes it the coach building the plan rather than a
 * template engine wearing its name.
 * ─────────────────────────────────────────────────────────────────────
 */

export const BUILDER_FOCUS = [
  { id: "full-body", label: "Full body" },
  { id: "upper", label: "Upper body" },
  { id: "lower", label: "Lower body" },
  { id: "shoulders", label: "Shoulders" },
  { id: "core", label: "Core" },
  { id: "conditioning", label: "Conditioning" },
  { id: "mobility", label: "Mobility" },
] as const;

export type BuilderFocusId = (typeof BUILDER_FOCUS)[number]["id"];

/** Profile equipment, plus "a full gym", which the profile lacks. */
export const BUILDER_EQUIPMENT = [
  ...EQUIPMENT,
  { id: "gym", label: "Full gym — barbells, cables, machines" },
] as const;

export type BuilderEquipmentId = EquipmentId | "gym";

export const BUILDER_MINUTES = [15, 20, 30, 45, 60] as const;

export const BUILDER_INTENSITY = [
  { id: "easy", label: "Easy" },
  { id: "moderate", label: "Moderate" },
  { id: "hard", label: "Hard" },
] as const;

export type BuilderIntensityId = (typeof BUILDER_INTENSITY)[number]["id"];

export interface PlanBuilderRequest {
  /** yyyy-mm-dd, today or later in the user's zone. */
  date: string;
  focus: BuilderFocusId;
  equipment: BuilderEquipmentId[];
  minutes: number;
  intensity: BuilderIntensityId;
  /** Free text: "left knee is sore", "no jumping, flat downstairs". */
  note?: string;
  timeZone?: string;
}

export const MAX_BUILDER_NOTE = 280;

const FOCUS_IDS = new Set<string>(BUILDER_FOCUS.map((item) => item.id));
const EQUIPMENT_IDS = new Set<string>(BUILDER_EQUIPMENT.map((item) => item.id));
const INTENSITY_IDS = new Set<string>(BUILDER_INTENSITY.map((item) => item.id));

/** Server-side validation. Returns null for anything malformed. */
export function parseBuilderRequest(raw: unknown): PlanBuilderRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;

  const date = typeof body.date === "string" ? body.date : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const focus = typeof body.focus === "string" ? body.focus : "";
  if (!FOCUS_IDS.has(focus)) return null;

  const equipment = Array.isArray(body.equipment)
    ? body.equipment.filter(
        (item): item is BuilderEquipmentId =>
          typeof item === "string" && EQUIPMENT_IDS.has(item),
      )
    : [];

  const minutes = Number(body.minutes);
  if (!(BUILDER_MINUTES as readonly number[]).includes(minutes)) return null;

  const intensity = typeof body.intensity === "string" ? body.intensity : "";
  if (!INTENSITY_IDS.has(intensity)) return null;

  const note =
    typeof body.note === "string" && body.note.trim()
      ? body.note.trim().slice(0, MAX_BUILDER_NOTE)
      : undefined;

  return {
    date,
    focus: focus as BuilderFocusId,
    equipment: equipment.length > 0 ? Array.from(new Set(equipment)) : ["none"],
    minutes,
    intensity: intensity as BuilderIntensityId,
    ...(note ? { note } : {}),
    ...(typeof body.timeZone === "string" ? { timeZone: body.timeZone } : {}),
  };
}

function labelFor<T extends { id: string; label: string }>(
  list: readonly T[],
  id: string,
): string {
  return list.find((item) => item.id === id)?.label ?? id;
}

/**
 * The visible user turn, as it will appear in the Coach transcript.
 * Written in the first person because it IS the user's request — it
 * reads naturally if they scroll back through the conversation.
 */
export function builderRequestText(request: PlanBuilderRequest): string {
  const equipment = request.equipment
    .map((id) => labelFor(BUILDER_EQUIPMENT, id).toLowerCase())
    .join(", ");

  const lines = [
    `Build me a ${request.minutes}-minute ${labelFor(BUILDER_FOCUS, request.focus).toLowerCase()} session for ${request.date}.`,
    `Intensity: ${labelFor(BUILDER_INTENSITY, request.intensity).toLowerCase()}. Equipment I have: ${equipment}.`,
  ];
  if (request.note) lines.push(`Also: ${request.note}`);
  return lines.join("\n");
}
