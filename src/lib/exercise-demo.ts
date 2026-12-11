// src/lib/exercise-demo.ts
import {
  resolveExerciseMedia,
  type ExerciseMedia,
  type MuscleGroup,
} from "@/lib/exercise-library";
import {
  findExerciseVideo,
  findMovementId,
  type ExerciseVideo,
} from "@/lib/exercise-videos";

/**
 * ── ONE ANSWER TO "SHOW ME HOW" ─────────────────────────────────────
 * Every surface that names an exercise — plan rows, the live session,
 * coach replies — asks this function, so the preference order lives in
 * exactly one place:
 *
 *   animation  → self-hosted loop from the licensed pack. Preferred:
 *                ~30 KB, no third-party request, cannot be deleted by a
 *                channel owner.
 *   video      → the curated YouTube demo or search fallback, for
 *                movements the pack does not cover yet.
 *   null       → nothing recognisable; the UI shows no control rather
 *                than a broken one.
 * ─────────────────────────────────────────────────────────────────────
 */

export type { MuscleGroup };

export type ExerciseDemo =
  | { kind: "animation"; media: ExerciseMedia }
  | { kind: "video"; video: ExerciseVideo };

export function resolveDemo(name: string): ExerciseDemo | null {
  const media = resolveExerciseMedia(name, findMovementId(name));
  if (media) return { kind: "animation", media };

  const video = findExerciseVideo(name);
  return video ? { kind: "video", video } : null;
}

/**
 * Muscle tags for movements the animation pack does not cover yet, so
 * the Workout tab's "target muscles" chips are right for every plan,
 * not only shoulder days. Keyed by exercise-videos.ts movement id.
 */
const MOVEMENT_MUSCLES: Record<string, MuscleGroup[]> = {
  "oblique-v-up": ["core"], "v-up": ["core"], "reverse-crunch": ["core"],
  "bicycle-crunch": ["core"], crunch: ["core"], "sit-up": ["core"],
  "hollow-hold": ["core"], "flutter-kick": ["core"], "leg-raise": ["core"],
  "hip-raise": ["core"], "russian-twist": ["core"], "dead-bug": ["core"],
  "bird-dog": ["core"], superman: ["back", "core"], "pallof-press": ["core"],
  "toe-touch": ["core"], "mountain-climber": ["core", "full-body"], plank: ["core"],
  "bulgarian-split-squat": ["legs", "glutes"], "jump-squat": ["legs"],
  "wall-sit": ["legs"], "leg-press": ["legs"], "leg-curl": ["legs"],
  "leg-extension": ["legs"], "nordic-curl": ["legs"], deadlift: ["legs", "back", "glutes"],
  "good-morning": ["back", "legs"], "hip-thrust": ["glutes"], "step-up": ["legs", "glutes"],
  "box-jump": ["legs"], "calf-raise": ["legs"], clamshell: ["glutes"],
  "fire-hydrant": ["glutes"], "glute-kickback": ["glutes"], "hip-bridge": ["glutes"],
  lunge: ["legs", "glutes"], squat: ["legs", "glutes"],
  "pike-push-up": ["shoulders", "arms"], "bench-press": ["chest", "arms"],
  "overhead-press": ["shoulders"], dip: ["chest", "arms"], "chest-fly": ["chest"],
  "rear-delt-fly": ["shoulders"], "lateral-raise": ["shoulders"], "front-raise": ["shoulders"],
  "upright-row": ["shoulders"], "tricep-extension": ["arms"], "shoulder-tap": ["core", "shoulders"],
  "push-up": ["chest", "arms"], "pull-up": ["back", "arms"], "chin-up": ["back", "arms"],
  "lat-pulldown": ["back"], "face-pull": ["shoulders", "back"], shrug: ["back"],
  "bicep-curl": ["arms"], row: ["back"],
  burpee: ["full-body"], "jumping-jack": ["full-body"], "high-knees": ["full-body"],
  "jump-rope": ["full-body"], "kettlebell-swing": ["glutes", "full-body"], thruster: ["full-body"],
  "bear-crawl": ["full-body"], inchworm: ["full-body"], skater: ["legs"],
  "farmers-carry": ["full-body"], "battle-ropes": ["full-body"], "rowing-machine": ["full-body"],
};

export function musclesFor(name: string): MuscleGroup[] {
  const media = resolveExerciseMedia(name, findMovementId(name));
  if (media) return media.muscles;
  const movement = findMovementId(name);
  return movement ? (MOVEMENT_MUSCLES[movement] ?? []) : [];
}

/** Distinct muscle groups across a session, most-worked first. */
export function targetMuscles(names: string[]): MuscleGroup[] {
  const counts = new Map<MuscleGroup, number>();
  for (const name of names) {
    for (const muscle of musclesFor(name)) {
      counts.set(muscle, (counts.get(muscle) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([muscle]) => muscle);
}

export function muscleLabel(muscle: MuscleGroup): string {
  return muscle === "full-body" ? "Full body" : muscle.charAt(0).toUpperCase() + muscle.slice(1);
}
