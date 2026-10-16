// src/content/use-cases.ts
import type { ContentEntry } from "@/content/collections";

/**
 * ── THE USE-CASE CLUSTER ────────────────────────────────────────────
 * `/for/<audience>` answers one question the guides do not: "does
 * this work for someone in my situation". That is a different search
 * from "can ChatGPT write a workout plan", and a reader who arrives
 * on one is further down the funnel — they have accepted the
 * category and are checking fit.
 *
 * WHY THESE THREE AND NOT TEN. Each one has to be true of the product
 * as it exists today, and each has to be a situation the others do
 * not already cover:
 *
 *   home-workouts  → "I have no gym and almost no equipment"
 *   gym-beginners  → "I have a gym and no idea what to do in it"
 *   busy-schedules → "I know what to do and cannot keep it up"
 *
 * Someone searching one is not searching the others. The failure mode
 * for this cluster is writing the same page three times with the
 * audience word swapped, which makes three pages compete for one
 * query and dilutes all of them.
 *
 * NO PAGE FOR RUNNERS, DELIBERATELY. It is the obvious fourth and it
 * cannot be written honestly: every runner page is a wearable-sync
 * page, and AdimFit does not ingest activity from a watch. The same
 * rules out any page built on form correction, photo calorie
 * tracking or voice input. When device ingestion ships, that page
 * becomes writable — not before.
 *
 * NO OUTCOME CLAIMS ANYWHERE. Not weight, not body composition, not
 * a timeline. These pages describe what the product does.
 * ─────────────────────────────────────────────────────────────────────
 */

export interface UseCase extends ContentEntry {
  /** Shown on the `/for` index card — who this is for, in four words. */
  audience: string;
}

export const USE_CASES: UseCase[] = [
  {
    slug: "home-workouts",
    audience: "Training at home",
    title: "An AI fitness coach for home workouts",
    h1: "Training at home, without a gym to copy",
    description:
      "A coach that builds home sessions from the equipment you actually own, remembers what you did last time, and progresses it. No gym required.",
    summary:
      "The hard part of training at home is not motivation. It is that every plan you find assumes a rack, a bench and a full dumbbell set — and nothing adjusts when you do not have them.",
    published: "2026-10-16",
    modified: "2026-10-16",
    readingMinutes: 4,
    faqs: [
      {
        question: "Do I need any equipment to use AdimFit at home?",
        answer:
          "No. You tell the coach what you have — nothing, a pair of dumbbells, a band, a bench — and it builds sessions from that. If you later buy something, you say so and the next session uses it.",
      },
      {
        question: "How does progression work without heavier weights?",
        answer:
          "Load is only one way to progress. With a fixed pair of dumbbells the coach moves reps, sets, tempo, rest and exercise difficulty instead, and it knows which of those it used last time because your sessions are logged.",
      },
      {
        question: "Does it show me videos of the exercises?",
        answer:
          "It links a demonstration video for exercises you have not done before. It does not watch you train or correct your form — no camera is involved at any point.",
      },
      {
        question: "What if I miss a week?",
        answer:
          "Nothing resets. The coach reads your log, sees the gap, and picks up from what you were actually doing rather than from where a 12-week plan says you should be.",
      },
    ],
    related: ["gym-beginners", "busy-schedules"],
  },
  {
    slug: "gym-beginners",
    audience: "New to the gym",
    title: "An AI fitness coach for gym beginners",
    h1: "You have a gym membership and no plan",
    description:
      "Walk in knowing exactly what to do. AdimFit builds a session from the equipment your gym has, and adapts it from what you logged last time.",
    summary:
      "Most people quit the gym in the first two months, and the reason is rarely effort. It is standing in the middle of a room full of machines with no idea which three to use today.",
    published: "2026-10-16",
    modified: "2026-10-16",
    readingMinutes: 4,
    faqs: [
      {
        question: "I do not know the names of any exercises. Is that a problem?",
        answer:
          "No. You can describe what you want in plain words, and the coach names the movement and links a demonstration. You can also tell it what a machine looks like if you do not know what it is called.",
      },
      {
        question: "What if my gym does not have the equipment it suggests?",
        answer:
          "Tell it, and it substitutes. The point of a coach that reads your log is that the correction only has to be made once — the next session is built from what your gym actually has.",
      },
      {
        question: "Is this safe if I have never lifted before?",
        answer:
          "The coach starts conservative and progresses from what you log. It is general fitness guidance, not medical advice, and it is not a substitute for a professional who can see you. If you have an injury or a medical condition, speak to a clinician before starting.",
      },
      {
        question: "How is this different from a free plan off the internet?",
        answer:
          "A free plan is written for nobody in particular and cannot change. This one is built from the sessions you logged, the equipment you have, and the days you actually trained.",
      },
    ],
    related: ["home-workouts", "busy-schedules"],
  },
  {
    slug: "busy-schedules",
    audience: "Training around work",
    title: "An AI fitness coach for a busy schedule",
    h1: "Training that survives a working week",
    description:
      "Sessions sized to the time you actually have, built from what you managed last week rather than what a 12-week plan expected of you.",
    summary:
      "Programmes assume four fixed days a week. Work does not. The failure is not skipping a session — it is that one skipped session puts you off-plan, and off-plan is where people stop.",
    published: "2026-10-16",
    modified: "2026-10-16",
    readingMinutes: 4,
    faqs: [
      {
        question: "What if I only have twenty minutes?",
        answer:
          "Say so and the session is built for twenty minutes. The coach decides what to cut rather than handing you a 60-minute session to improvise your way out of.",
      },
      {
        question: "Does missing days break my streak?",
        answer:
          "Rest days do not break a streak. The streak counts weeks in which you trained at least twice, because a streak that punishes a planned rest day teaches people to stop looking at it.",
      },
      {
        question: "I train at unpredictable times. Does that matter?",
        answer:
          "No. There is no schedule to fall behind. You log a session when you do one, and the next session is built from the log.",
      },
      {
        question: "How long does logging take?",
        answer:
          "Three taps — activity, duration, done. Everything else is optional, and repeating your last session is one tap.",
      },
    ],
    related: ["home-workouts", "gym-beginners"],
  },
];

export function useCase(slug: string): UseCase {
  const found = USE_CASES.find((entry) => entry.slug === slug);
  if (!found) throw new Error(`[use-cases] unknown slug: ${slug}`);
  return found;
}
