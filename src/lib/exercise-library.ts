// src/lib/exercise-library.ts

/**
 * ── EXERCISE DEMO LIBRARY ───────────────────────────────────────────
 * Animated, self-hosted demonstrations that replace YouTube embeds.
 *
 * Source: the licensed workout-animation pack in Google Drive. Each
 * GIF (≈250 KB) is transcoded by `scripts/exercise-media/encode.sh` into
 * a looping H.264 MP4 (≈22 KB) plus a WebP poster (≈9 KB), served from
 * /public/exercises. On metered Nigerian mobile data that is the
 * difference between a demo that loads and one that is skipped.
 *
 * WHY A SEPARATE LAYER FROM exercise-videos.ts. That file answers "which
 * movement is this?" for any name the coach can write. This one answers
 * "do we have a picture of THIS variant?". Resolution runs specific →
 * general → fallback:
 *
 *   1. A library entry whose pattern matches the exact variant
 *      ("seated dumbbell shoulder press" → its own animation).
 *   2. The movement family's default animation
 *      ("shoulder press" → dumbbell shoulder press).
 *   3. The YouTube demo or search from exercise-videos.ts.
 *
 * ORDER: entries are sorted longest-name-first so a specific variant is
 * tested before any shorter name it contains ("single-arm cable lateral
 * raise" before "cable lateral raise").
 * `scripts/exercise-media/check-library.mjs` asserts that every entry
 * resolves to itself and has both assets.
 *
 * To add the next batch: see scripts/exercise-media/README.md, append
 * rows here, add any new movement default below, and run the check.
 * ─────────────────────────────────────────────────────────────────────
 */

export type Equipment =
  | "bodyweight"
  | "dumbbell"
  | "barbell"
  | "cable"
  | "machine"
  | "band"
  | "kettlebell";

export type MuscleGroup =
  | "shoulders"
  | "chest"
  | "back"
  | "arms"
  | "legs"
  | "glutes"
  | "core"
  | "full-body";

export interface ExerciseLibraryEntry {
  /** Stable key; also the asset filename stem in /public/exercises. */
  slug: string;
  /** Display name, and the exact string the coach is asked to use. */
  name: string;
  equipment: Equipment;
  /** Movement id from exercise-videos.ts this entry is a variant of. */
  movement: string;
  muscles: MuscleGroup[];
  pattern: RegExp;
}

export const EXERCISE_LIBRARY: ExerciseLibraryEntry[] = [
  { slug: "smith-behind-neck-press", name: "Smith machine behind-the-neck press", equipment: "machine", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bsmith (machine )?behind[- ]the[- ]neck press(es)?\b/i },
  { slug: "single-arm-shoulder-press", name: "Single-arm dumbbell shoulder press", equipment: "dumbbell", movement: "overhead-press", muscles: ["shoulders"], pattern: /\b(single|one)[- ]arm (dumbbell )?(shoulder|overhead) press(es)?\b/i },
  { slug: "single-arm-lateral-raise", name: "Single-arm dumbbell lateral raise", equipment: "dumbbell", movement: "lateral-raise", muscles: ["shoulders"], pattern: /\b(single|one)[- ]arm (dumbbell )?lateral raises?\b/i },
  { slug: "seated-rear-delt-raise", name: "Seated bent-over rear delt raise", equipment: "dumbbell", movement: "rear-delt-fly", muscles: ["shoulders"], pattern: /\bseated (bent[- ]over )?rear delt (raise|fly|flies)\b/i },
  { slug: "single-arm-upright-row", name: "Single-arm dumbbell upright row", equipment: "dumbbell", movement: "upright-row", muscles: ["shoulders"], pattern: /\b(single|one)[- ]arm (dumbbell )?upright rows?\b/i },
  { slug: "cable-cross-lateral-raise", name: "Cable cross-body lateral raise", equipment: "cable", movement: "lateral-raise", muscles: ["shoulders"], pattern: /\bcable (cross[- ]?body |crossover )lateral raises?\b/i },
  { slug: "seated-dumbbell-press", name: "Seated dumbbell shoulder press", equipment: "dumbbell", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bseated dumbbell (shoulder|overhead) press(es)?\b/i },
  { slug: "single-arm-cable-lateral-raise", name: "Single-arm cable lateral raise", equipment: "cable", movement: "lateral-raise", muscles: ["shoulders"], pattern: /\b(single|one)[- ]arm cable lateral raises?\b/i },
  { slug: "bent-over-reverse-fly", name: "Bent-over dumbbell reverse fly", equipment: "dumbbell", movement: "rear-delt-fly", muscles: ["shoulders"], pattern: /\bbent[- ]over (dumbbell )?reverse fl(y|ies)\b|\bdumbbell rear delt fl(y|ies)\b/i },
  { slug: "seated-dumbbell-lateral-raise", name: "Seated dumbbell lateral raise", equipment: "dumbbell", movement: "lateral-raise", muscles: ["shoulders"], pattern: /\bseated (dumbbell )?lateral raises?\b/i },
  { slug: "seated-barbell-press", name: "Seated barbell overhead press", equipment: "barbell", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bseated barbell (shoulder|overhead) press(es)?\b/i },
  { slug: "wide-grip-upright-row", name: "Wide-grip barbell upright row", equipment: "barbell", movement: "upright-row", muscles: ["shoulders"], pattern: /\bwide[- ]grip (barbell )?upright rows?\b/i },
  { slug: "behind-neck-press", name: "Behind-the-neck barbell press", equipment: "barbell", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bbehind[- ]the[- ]neck (barbell )?press(es)?\b/i },
  { slug: "high-cable-reverse-fly", name: "High-pulley cable reverse fly", equipment: "cable", movement: "rear-delt-fly", muscles: ["shoulders"], pattern: /\bhigh[- ]pulley (cable )?reverse fl(y|ies)\b/i },
  { slug: "single-arm-cable-front-raise", name: "Single-arm cable front raise", equipment: "cable", movement: "front-raise", muscles: ["shoulders"], pattern: /\b(cable|band) front raises?\b/i },
  { slug: "smith-shoulder-press", name: "Smith machine shoulder press", equipment: "machine", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bsmith (machine )?(shoulder|overhead) press(es)?\b/i },
  { slug: "standing-cable-reverse-fly", name: "Standing cable reverse fly", equipment: "cable", movement: "rear-delt-fly", muscles: ["shoulders"], pattern: /(?<!lying )\b(standing )?cable (reverse|rear delt) fl(y|ies)\b/i },
  { slug: "seated-smith-press", name: "Seated Smith machine press", equipment: "machine", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bseated smith (machine )?press(es)?\b/i },
  { slug: "incline-reverse-fly", name: "Incline bench reverse fly", equipment: "dumbbell", movement: "rear-delt-fly", muscles: ["shoulders"], pattern: /\b(incline|chest[- ]supported) (bench )?reverse fl(y|ies)\b/i },
  { slug: "seated-rack-press", name: "Seated rack barbell press", equipment: "barbell", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bseated rack (barbell )?press(es)?\b/i },
  { slug: "dumbbell-shoulder-press", name: "Dumbbell shoulder press", equipment: "dumbbell", movement: "overhead-press", muscles: ["shoulders"], pattern: /\b(standing )?dumbbell (shoulder|overhead) press(es)?\b/i },
  { slug: "lying-cable-reverse-fly", name: "Lying cable reverse fly", equipment: "cable", movement: "rear-delt-fly", muscles: ["shoulders"], pattern: /\blying cable reverse fl(y|ies)\b/i },
  { slug: "barbell-overhead-press", name: "Barbell overhead press", equipment: "barbell", movement: "overhead-press", muscles: ["shoulders"], pattern: /\b(standing )?barbell (shoulder|overhead) press(es)?\b|\bmilitary press(es)?\b/i },
  { slug: "machine-shoulder-press", name: "Machine shoulder press", equipment: "machine", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bmachine (shoulder|overhead) press(es)?\b|\bshoulder press machine\b/i },
  { slug: "dumbbell-lateral-raise", name: "Dumbbell lateral raise", equipment: "dumbbell", movement: "lateral-raise", muscles: ["shoulders"], pattern: /\b(standing )?dumbbell lateral raises?\b/i },
  { slug: "barbell-rear-delt-row", name: "Barbell rear delt row", equipment: "barbell", movement: "rear-delt-fly", muscles: ["shoulders"], pattern: /\b(barbell )?rear delt rows?\b|\bwide[- ]grip bent[- ]over rows?\b/i },
  { slug: "machine-lateral-raise", name: "Machine lateral raise", equipment: "machine", movement: "lateral-raise", muscles: ["shoulders"], pattern: /\bmachine lateral raises?\b|\blateral raise machine\b/i },
  { slug: "dumbbell-front-raise", name: "Dumbbell front raise", equipment: "dumbbell", movement: "front-raise", muscles: ["shoulders"], pattern: /\b(alternating )?dumbbell front raises?\b/i },
  { slug: "cable-shoulder-press", name: "Cable shoulder press", equipment: "cable", movement: "overhead-press", muscles: ["shoulders"], pattern: /\bcable (shoulder|overhead) press(es)?\b/i },
  { slug: "dumbbell-upright-row", name: "Dumbbell upright row", equipment: "dumbbell", movement: "upright-row", muscles: ["shoulders"], pattern: /\bdumbbell upright rows?\b/i },
  { slug: "barbell-front-raise", name: "Barbell front raise", equipment: "barbell", movement: "front-raise", muscles: ["shoulders"], pattern: /\b(barbell|landmine|plate) front raises?\b/i },
  { slug: "cable-lateral-raise", name: "Cable lateral raise", equipment: "cable", movement: "lateral-raise", muscles: ["shoulders"], pattern: /\b(bilateral )?cable lateral raises?\b/i },
  { slug: "barbell-upright-row", name: "Barbell upright row", equipment: "barbell", movement: "upright-row", muscles: ["shoulders"], pattern: /\bbarbell upright rows?\b/i },
  { slug: "ez-bar-upright-row", name: "EZ-bar upright row", equipment: "barbell", movement: "upright-row", muscles: ["shoulders"], pattern: /\bez[- ]?bar upright rows?\b/i },
  { slug: "cable-upright-row", name: "Cable upright row", equipment: "cable", movement: "upright-row", muscles: ["shoulders"], pattern: /\bcable upright rows?\b/i },
  { slug: "reverse-pec-deck", name: "Reverse pec deck", equipment: "machine", movement: "rear-delt-fly", muscles: ["shoulders"], pattern: /\breverse pec deck\b|\brear delt machine\b/i },
  { slug: "arnold-press", name: "Arnold press", equipment: "dumbbell", movement: "overhead-press", muscles: ["shoulders"], pattern: /\barnold press(es)?\b|\bshoulder press with rotation\b/i },
];

/**
 * The animation shown when only the movement is known — "lateral
 * raise" with no equipment named. Chosen as the variant a beginner
 * with the most common home equipment would actually do.
 */
const MOVEMENT_DEFAULTS: Record<string, string> = {
  "overhead-press": "dumbbell-shoulder-press",
  "lateral-raise": "dumbbell-lateral-raise",
  "front-raise": "dumbbell-front-raise",
  "rear-delt-fly": "bent-over-reverse-fly",
  "upright-row": "dumbbell-upright-row",
};

export interface ExerciseMedia {
  slug: string;
  name: string;
  equipment: Equipment;
  muscles: MuscleGroup[];
  /** Looping, muted MP4. */
  video: string;
  /** Still frame; also the thumbnail. */
  poster: string;
}

const BY_SLUG = new Map(EXERCISE_LIBRARY.map((entry) => [entry.slug, entry]));

function toMedia(entry: ExerciseLibraryEntry): ExerciseMedia {
  return {
    slug: entry.slug,
    name: entry.name,
    equipment: entry.equipment,
    muscles: entry.muscles,
    video: `/exercises/${entry.slug}.mp4`,
    poster: `/exercises/${entry.slug}.webp`,
  };
}

/** Step 1 only: an exact variant match, or null. */
export function findLibraryEntry(name: string): ExerciseLibraryEntry | null {
  for (const entry of EXERCISE_LIBRARY) {
    if (entry.pattern.test(name)) return entry;
  }
  return null;
}

/**
 * Steps 1 and 2. `movementId` is the result of exercise-videos.ts's
 * movement match, passed in rather than imported so this module stays
 * a pure data file that the server prompt can import too.
 */
export function resolveExerciseMedia(
  name: string,
  movementId: string | null,
): ExerciseMedia | null {
  const exact = findLibraryEntry(name);
  if (exact) return toMedia(exact);

  const fallbackSlug = movementId ? MOVEMENT_DEFAULTS[movementId] : undefined;
  const fallback = fallbackSlug ? BY_SLUG.get(fallbackSlug) : undefined;
  return fallback ? toMedia(fallback) : null;
}

export function equipmentLabel(equipment: Equipment): string {
  return {
    bodyweight: "Bodyweight",
    dumbbell: "Dumbbells",
    barbell: "Barbell",
    cable: "Cable",
    machine: "Machine",
    band: "Band",
    kettlebell: "Kettlebell",
  }[equipment];
}
