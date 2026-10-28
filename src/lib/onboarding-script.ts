// src/lib/onboarding-script.ts

/**
 * ── THE ONBOARDING SCRIPT, AS DATA ──────────────────────────────────
 * Four questions, a branch at the top, and one line of coaching after
 * every answer. The questions are the product's first conversation
 * and they are written to do three things at once: collect what the
 * coach genuinely needs, answer the objection the person is already
 * holding, and prove the thing is listening before anybody is asked
 * for money.
 *
 * ── WHY IT IS DATA AND NOT JSX ──────────────────────────────────────
 * Because the copy is the feature. Held as a table it can be read end
 * to end by somebody deciding whether a claim is true, diffed when a
 * line changes, and fed to the coach so the answers steer the
 * coaching rather than decorating a form. Buried in a component it
 * would be eighteen screens of markup nobody audits.
 *
 * ── EVERY CLAIM BELOW IS ONE THE PRODUCT ACTUALLY KEEPS ─────────────
 * This matters more than the conversion rate, and the source script
 * did not clear the bar. It promised body-composition tracking, that
 * the coach would "track your cognitive and mood boosts post-workout,
 * dialing intensity up or down based on your daily stress levels", an
 * algorithm that "dynamically recalibrates your next 48 hours", and a
 * "Swap to Bodyweight / Fluid Gear button". None of those exist.
 *
 * What does exist, and is what the lines below say instead:
 *
 *   • Short sessions on request — the coach prescribes to the time
 *     available, and the plan block carries `estimatedMinutes`.
 *   • Measurements, not body composition — `measurements.ts` stores
 *     waist and the rest; there is no body-fat reading anywhere.
 *   • How a session FELT, kept — `intensity` plus the notes field,
 *     both of which go into the coach's context on every message.
 *   • Picking up after a gap — the system prompt is instructed to
 *     acknowledge a gap without judgement and make restarting easy.
 *     That is a real behaviour, not an algorithm, and the copy says
 *     "it starts from where you are" rather than naming a window.
 *   • Equipment adaptation — the prompt forbids prescribing kit the
 *     person does not own and requires naming a substitution. It
 *     happens in conversation, so the copy says "tell it what you
 *     have today", never "tap a button".
 *   • Perceived effort — easy / moderate / hard, a three-point scale.
 *     Not a 1–10 RPE reading, and the copy does not imply one.
 *   • Reminders — push and email both ship, so "it will check in" is
 *     true.
 *   • No wearable, ever — and that is positioning rather than an
 *     apology. See the long note on `steps` in `lib/workouts.ts`.
 *
 * A line added here that the product does not do is a refund request
 * in week two and a review that says the app lied.
 * ─────────────────────────────────────────────────────────────────────
 */

/** Which script runs. Chosen by the person, not inferred. */
export const ONBOARDING_TRACKS = ["starting", "returning"] as const;
export type OnboardingTrack = (typeof ONBOARDING_TRACKS)[number];

/** What they expect to get in the way. Track-specific. */
export const FRICTIONS = [
  "time",
  "energy",
  "confusion",
  "boredom",
  "chaos",
  "momentum",
  "equipment",
  "too-basic",
] as const;
export type FrictionId = (typeof FRICTIONS)[number];

/** What twelve weeks of this actually looks like to them. */
export const VISIONS = ["clothes", "stamina", "clearhead", "strong"] as const;
export type VisionId = (typeof VISIONS)[number];

/** What went wrong last time. */
export const ROADBLOCKS = [
  "slow",
  "restrictive",
  "derailed",
  "alone",
] as const;
export type RoadblockId = (typeof ROADBLOCKS)[number];

/** How they judge whether a session counted. Returning track only. */
export const EFFORT_SENSES = ["pump", "gassed", "numbers", "guess"] as const;
export type EffortSenseId = (typeof EFFORT_SENSES)[number];

/**
 * What they do when the equipment is not there. Returning track only.
 *
 * The strongest beat in the source script and the one this build
 * originally dropped. It is a SCENARIO rather than a preference —
 * "you turn up and there is nothing, what happens" — and every answer
 * is a version of losing the week. Asking it makes the person say the
 * failure out loud, which is what makes the reply land instead of
 * reading as a feature.
 */
export const GEAR_PLANS = ["skip", "improvise", "cobble"] as const;
export type GearPlanId = (typeof GEAR_PLANS)[number];

/** Names the SVG the flow draws beside an option. See OnboardingArt. */
export type OnboardingIcon =
  | "clock"
  | "battery"
  | "compass"
  | "yawn"
  | "calendar"
  | "chain"
  | "dumbbell"
  | "layers"
  | "shirt"
  | "lungs"
  | "head"
  | "lift"
  | "flatline"
  | "lock"
  | "stumble"
  | "alone"
  | "pump"
  | "sweat"
  | "ledger"
  | "shrug"
  | "feather"
  | "scales"
  | "whistle";

export interface ScriptOption<V extends string> {
  value: V;
  label: string;
  icon: OnboardingIcon;
  /**
   * The coach's reply, shown the instant they tap.
   *
   * Written in the coach's voice, second person, and specific enough
   * that it could not have been written for a different answer. A
   * generic "great choice!" is worse than nothing — it tells the
   * person the conversation is fake, on the screen where they are
   * deciding whether to trust it.
   */
  feedback: string;
}

export interface ScriptQuestion<V extends string> {
  id: string;
  prompt: string;
  /** One line of framing under the prompt. Optional. */
  sub?: string;
  options: ScriptOption<V>[];
}

/* ── The branch ───────────────────────────────────────────────────── */

export const TRACK_QUESTION: ScriptQuestion<OnboardingTrack> = {
  id: "track",
  prompt: "Where are you starting from?",
  sub: "There is no wrong answer, and it changes what we ask next.",
  options: [
    {
      value: "starting",
      label: "This is new to me",
      icon: "feather",
      // No feedback shown for the branch question: the next screen is
      // the reward, and a reply here would make the person tap twice
      // before the conversation has said anything.
      feedback: "",
    },
    {
      value: "returning",
      label: "I've trained before — it stopped",
      icon: "chain",
      feedback: "",
    },
  ],
};

/* ── Phase 1: the friction they are already expecting ─────────────── */

const FRICTION_STARTING: ScriptQuestion<FrictionId> = {
  id: "friction",
  prompt: "What do you think will get in the way first?",
  sub: "Name it now and your plan gets built around it.",
  options: [
    {
      value: "time",
      label: "Time — I'm completely swamped",
      icon: "clock",
      feedback:
        "Lack of time ends more of these than lack of willpower. So we build around short sessions — twenty minutes, sometimes fifteen. Tell your coach how long you have today and that is the session you get, not a shortened version of one you failed to finish.",
    },
    {
      value: "energy",
      label: "Energy — I'm wiped out by the evening",
      icon: "battery",
      feedback:
        "Fair, and the order is backwards from how it feels: you train to get the energy, not the other way round. Your first week starts deliberately easy — the point is finishing it, not surviving it.",
    },
    {
      value: "confusion",
      label: "Not knowing what to actually do",
      icon: "compass",
      feedback:
        "Then that part stops being your job. Your coach writes the session, names every movement in plain words, and the app attaches a demo video for the common ones so you are never guessing what a hip bridge is.",
    },
    {
      value: "boredom",
      label: "Boredom — I hate the gym",
      icon: "yawn",
      feedback:
        "You do not have to go to one. Tell your coach where you actually are — a room, a park, a corridor — and what you have, and it programmes for that. Nothing here assumes a gym.",
    },
  ],
};

const FRICTION_RETURNING: ScriptQuestion<FrictionId> = {
  id: "friction",
  prompt: "You've done this before. What broke the routine?",
  sub: "You already know the ropes, so we are not going to explain squats to you.",
  options: [
    {
      value: "chaos",
      label: "Work and life hijacked the schedule",
      icon: "calendar",
      feedback:
        "Then the plan has to survive a week it did not plan for. When you come back after four days off, your coach picks up from where you actually are rather than from the week you were supposed to have had — no catch-up, no lecture.",
    },
    {
      value: "momentum",
      label: "Lost momentum, hard to restart alone",
      icon: "chain",
      feedback:
        "Going from a structure — a team, a coach, a routine that just existed — to deciding it all yourself every day is the part nobody warns you about. Your coach decides the next session so you are not spending willpower on logistics.",
    },
    {
      value: "equipment",
      label: "No reliable gym or equipment access",
      icon: "dumbbell",
      feedback:
        "This is the one most apps are useless at. A plan that needs a cable machine is worthless in a room with two dumbbells. Yours asks what you have, and never prescribes kit you do not own — tell it what is available today and that is what the session uses.",
    },
    {
      value: "too-basic",
      label: "Generic apps are too basic to bother with",
      icon: "layers",
      feedback:
        "Then you have been using trackers, not coaching. This one reads your actual logged sets and loads and programmes the next session against them. You can also argue with it, which is the part a fixed programme cannot do.",
    },
  ],
};

/* ── Phase 2: the picture, not the number ─────────────────────────── */

const VISION_QUESTION: ScriptQuestion<VisionId> = {
  id: "vision",
  prompt: "Twelve weeks from now, it's working. What's different?",
  sub: "Pick the one you would actually notice.",
  options: [
    {
      value: "clothes",
      label: "My clothes fit the way I want",
      icon: "shirt",
      feedback:
        "That is a better target than a number on a scale, and it moves on a different schedule. So the app tracks your measurements alongside your weight — waist, hips, the rest — because those are what change when clothes start fitting, often while the scale sits still.",
    },
    {
      value: "stamina",
      label: "I can keep up without getting winded",
      icon: "lungs",
      feedback:
        "A concrete goal, and an easy one to see progress on. Your coach will build conditioning in deliberately and keep an eye on how long you can go and at what effort — so you can see the thing improving before you notice it on the stairs.",
    },
    {
      value: "clearhead",
      label: "Clear-headed and less stressed",
      icon: "head",
      feedback:
        "The most reliable return on exercise and the least talked about. Every session you log records how hard it felt and anything you want to write about it, and your coach reads that back — so when a hard week comes it already knows what usually helps you.",
    },
    {
      value: "strong",
      label: "Genuinely strong — lifting real weight",
      icon: "lift",
      feedback:
        "Then the numbers matter and we are going to keep them. Log your sets, reps and load and your coach programmes the next session against what you actually lifted — it will tell you you squatted 3 × 8 at 60kg last Tuesday and ask for ten.",
    },
  ],
};

/* ── Phase 2b: the wearable objection, turned round ───────────────── */

const EFFORT_QUESTION: ScriptQuestion<EffortSenseId> = {
  id: "effortSense",
  prompt: "Without a watch or a tracker, how do you tell a session was any good?",
  sub: "Be honest. The answer is not a problem.",
  options: [
    {
      value: "pump",
      label: "How the muscle felt working",
      icon: "pump",
      feedback:
        "Keep using that. AdimFit reads no watch and no health app — on purpose — and for lifting that is barely a loss: a wrist sensor cannot tell a hard set from an easy one. You log how hard it felt and what you moved, and that is a better signal than a heart-rate average.",
    },
    {
      value: "gassed",
      label: "Whether I was properly gassed",
      icon: "sweat",
      feedback:
        "That is a real measure and it is the one you will be logging: easy, moderate or hard, on every session. Your coach uses it to decide whether the next one goes up or holds — no wearable involved, because there isn't one.",
    },
    {
      value: "numbers",
      label: "The weights and reps I actually hit",
      icon: "ledger",
      feedback:
        "Then you already train the way this works. Sets, reps and load go in; the coach programmes against them. No watch is going to tell you more about a deadlift than the number on the bar did.",
    },
    {
      value: "guess",
      label: "Honestly? I guess",
      icon: "shrug",
      feedback:
        "Most people do, and it is why progress stalls without anyone knowing why. Logging takes about fifteen seconds — what you did, how long, how hard — and once there are two weeks of it your coach can see the pattern you cannot.",
    },
  ],
};

/* ── Phase 2c: the gear stress test ───────────────────────────────── */

/**
 * The "and that is exactly where it breaks" moment.
 *
 * Deliberately placed AFTER the wearable question and BEFORE the
 * roadblock one: by this point they have already been told their
 * judgement of effort is sound, so they are listening, and they have
 * not yet been asked to name their biggest failure. This is the screen
 * that earns that.
 */
const GEAR_QUESTION: ScriptQuestion<GearPlanId> = {
  id: "gearPlan",
  prompt: "You turn up to train and the gear you wanted isn't there. What actually happens?",
  sub: "Everyone has a default here. Most of them cost a session.",
  options: [
    {
      value: "skip",
      label: "I skip it and try again another day",
      icon: "lock",
      feedback:
        "And that is where the chain breaks — not in the session you skipped, but in the three days after it. Tell your coach what is actually available and it rewrites the same session for that. The target for the day does not change; the movements do.",
    },
    {
      value: "improvise",
      label: "Some press-ups or cardio, but it feels pointless",
      icon: "shrug",
      feedback:
        "Which is why it does not stick: you did something, but nothing that connects to last week or next week. Your coach translates the day's actual target into what you can do with what is there, so the session still counts towards the thing you are building.",
    },
    {
      value: "cobble",
      label: "I improvise something, but lose the progression",
      icon: "layers",
      feedback:
        "The honest answer, and the expensive one — the work happens and the progression quietly resets. Because your coach keeps the loads and reps you logged, it can hold the line across a week where the kit changed twice.",
    },
  ],
};

/* ── Phase 3: what went wrong last time ───────────────────────────── */

const ROADBLOCK_QUESTION: ScriptQuestion<RoadblockId> = {
  id: "roadblock",
  prompt: "Last time it fell apart — what actually happened?",
  sub: "This is the most useful thing you will tell us.",
  options: [
    {
      value: "slow",
      label: "Results were too slow and I lost interest",
      icon: "flatline",
      feedback:
        "Usually that is not slow progress, it is invisible progress — twelve weeks of real change with nothing recording it. Your log is the fix: sessions, loads and measurements, so week six can be compared with week one instead of remembered.",
    },
    {
      value: "restrictive",
      label: "It was too strict to keep up",
      icon: "lock",
      feedback:
        "That is the plan's fault, not yours. Rigid programmes break because weeks are not rigid. Yours has no streak to protect and nothing to fail — miss three days and your coach starts from where you are, not from where the schedule said you would be.",
    },
    {
      value: "derailed",
      label: "Injury, illness, or life threw a curveball",
      icon: "stumble",
      feedback:
        "Then the restart is the thing that has to be easy, and that is a conversation rather than a reset button. Tell your coach what happened and what hurts; it will programme around it and it will stop a session outright if something is wrong.",
    },
    {
      value: "alone",
      label: "Nobody was expecting anything of me",
      icon: "alone",
      feedback:
        "The honest answer, and the one we take most seriously — a human paying attention is the only thing that reliably keeps people training. Your coach will check in between sessions, and if you train with someone, they can connect to your log and set your sessions themselves.",
    },
  ],
};

/* ── Phase 4: how they want to be spoken to ───────────────────────── */

/**
 * Maps to `COACHING_STYLES` in `profile.ts` — same three ids, because
 * this answer is the profile field and the coach's system prompt
 * already branches on it in `coachingVoiceRules`. A fourth option here
 * would be a style the coach has no instructions for.
 */
const STYLE_QUESTION: ScriptQuestion<"gentle" | "balanced" | "drill"> = {
  id: "coachingStyle",
  prompt: "Last one. How should your coach talk to you?",
  sub: "You can change this later, and people do.",
  options: [
    {
      value: "gentle",
      label: "Gently — encourage me, keep it low pressure",
      icon: "feather",
      feedback:
        "Noted. Patient and encouraging, no guilt about a missed day, and it will not push intensity you did not ask for.",
    },
    {
      value: "balanced",
      label: "Straight — firm but fair, call me out",
      icon: "scales",
      feedback:
        "Noted. Warm but direct: it will say when you have drifted and then move straight on to what happens next.",
    },
    {
      value: "drill",
      label: "Hard — hold me to it, no excuses",
      icon: "whistle",
      feedback:
        "Noted. Blunt and high-energy, and it will hold you to the plan. The safety rules still bind it completely — pain still stops a session, and rest days are still part of the programme.",
    },
  ],
};

/* ── The flows ────────────────────────────────────────────────────── */

export interface OnboardingAnswers {
  track?: OnboardingTrack;
  friction?: FrictionId;
  vision?: VisionId;
  effortSense?: EffortSenseId;
  gearPlan?: GearPlanId;
  roadblock?: RoadblockId;
  coachingStyle?: "gentle" | "balanced" | "drill";
}

/**
 * The questions for a track, in order.
 *
 * The returning track has six rather than four. It gets the wearable
 * question, because somebody who has trained seriously before is the
 * person most likely to think they need a watch and telling them they
 * do not, with a reason, is where the methodology stops sounding
 * cheap. And it gets the gear stress test, which is the beat the
 * source script built the whole variant around.
 */
export function questionsFor(
  track: OnboardingTrack,
): ScriptQuestion<string>[] {
  const common = [ROADBLOCK_QUESTION, STYLE_QUESTION] as ScriptQuestion<string>[];
  return track === "starting"
    ? ([FRICTION_STARTING, VISION_QUESTION, ...common] as ScriptQuestion<string>[])
    : ([
        FRICTION_RETURNING,
        VISION_QUESTION,
        EFFORT_QUESTION,
        GEAR_QUESTION,
        ...common,
      ] as ScriptQuestion<string>[]);
}

/** The option a value came from, for replaying feedback and labels. */
export function optionFor(
  question: ScriptQuestion<string>,
  value: string | undefined,
): ScriptOption<string> | undefined {
  return question.options.find((option) => option.value === value);
}

/* ── The climax ───────────────────────────────────────────────────── */

const VISION_PHRASE: Record<VisionId, string> = {
  clothes: "wanting your clothes to fit the way you want them to",
  stamina: "wanting to keep up without getting winded",
  clearhead: "wanting a clearer head and less stress",
  strong: "wanting to be genuinely, measurably strong",
};

const FRICTION_PHRASE: Partial<Record<FrictionId, string>> = {
  time: "having no time",
  energy: "having nothing left by the evening",
  confusion: "not knowing what to do",
  boredom: "hating the gym",
  chaos: "a schedule that keeps getting hijacked",
  momentum: "having to restart on your own",
  equipment: "never knowing what equipment you will have",
  "too-basic": "apps that are too basic to be worth opening",
};

const STYLE_PHRASE: Record<"gentle" | "balanced" | "drill", string> = {
  gentle: "patient",
  balanced: "direct",
  drill: "blunt",
};

/**
 * ── THE LINE THAT NAMES THEM BACK ───────────────────────────────────
 * The source script's Phase 4 climax: "Profile locked in as [style].
 * Based on your goals to [vision] and your need to overcome
 * [friction], I have engineered your custom blueprint."
 *
 * This build shipped without it, which was the single biggest thing
 * missing. Everything before this screen is the person talking; this
 * is the first moment the product proves it was listening, by saying
 * three of their own answers back in one sentence. A blueprint that
 * appears without it is a loading animation.
 *
 * Returns null rather than a generic sentence when the answers are
 * not there — a recap that recaps nothing is worse than no recap.
 */
export function climaxFor(answers: OnboardingAnswers): {
  locked: string;
  recap: string;
} | null {
  if (!answers.coachingStyle || !answers.vision || !answers.friction) {
    return null;
  }

  const vision = VISION_PHRASE[answers.vision];
  const friction = FRICTION_PHRASE[answers.friction];
  if (!vision || !friction) return null;

  return {
    locked: `Profile locked — ${STYLE_PHRASE[answers.coachingStyle]} coaching, ${
      answers.track === "returning" ? "experienced track" : "first-weeks track"
    }.`,
    recap: `You told me this is about ${vision}, and that the thing most likely to stop you is ${friction}. Everything below is built around those two.`,
  };
}

/* ── The blueprint ────────────────────────────────────────────────── */

/**
 * ── THE LOADING SEQUENCE ────────────────────────────────────────────
 * Lines in the source script's own register — "Analyzing past
 * roadblocks…", "Optimizing time windows…", "Generating [style] coach
 * persona…" — each naming something the person actually said.
 *
 * WHY A LOADING SCREEN WHEN THE WORK TAKES NO TIME. Because the
 * answers do get assembled into something: they are written to the
 * profile and read into the coach's system prompt on every message
 * afterwards. This is the only moment the person sees that happen. A
 * spinner with invented technical verbs would be theatre; these are a
 * receipt, and every one names a real behaviour.
 *
 * It is the slowest screen in the flow on purpose. Everything before
 * it is one tap.
 */
export function blueprintLines(answers: OnboardingAnswers): string[] {
  const lines: string[] = [];

  lines.push(
    answers.track === "returning"
      ? "Reading your history as experienced — skipping the basics"
      : "Setting a first-four-weeks baseline",
  );

  const friction: Partial<Record<FrictionId, string>> = {
    time: "Optimising time windows — sizing sessions to 20 minutes",
    energy: "Calibrating starting intensity to something you will finish",
    confusion: "Attaching demo videos to every prescribed movement",
    boredom: "Removing the gym assumption from your programming",
    chaos: "Building a week that survives being interrupted",
    momentum: "Taking the daily what-do-I-do decision off you",
    equipment: "Calibrating the fluid-equipment rules",
    "too-basic": "Wiring progression to your logged loads, not templates",
  };
  if (answers.friction) lines.push(friction[answers.friction]!);

  if (answers.effortSense) {
    lines.push("Structuring perceived-effort progression — no wearable");
  }
  if (answers.gearPlan) {
    lines.push("Mapping substitutions for every loaded movement");
  }

  const vision: Record<VisionId, string> = {
    clothes: "Tracking measurements alongside the scale",
    stamina: "Weighting the plan towards conditioning",
    clearhead: "Keeping how each session felt, not just that it happened",
    strong: "Setting up progressive overload on your main lifts",
  };
  if (answers.vision) lines.push(vision[answers.vision]);

  const roadblock: Record<RoadblockId, string> = {
    slow: "Analysing past roadblocks — turning on the progress record",
    restrictive: "Analysing past roadblocks — removing streaks and failure states",
    derailed: "Analysing past roadblocks — adding injury and illness guardrails",
    alone: "Analysing past roadblocks — switching on check-ins",
  };
  if (answers.roadblock) lines.push(roadblock[answers.roadblock]);

  if (answers.coachingStyle) {
    lines.push(
      `Generating ${STYLE_PHRASE[answers.coachingStyle]} coach persona`,
    );
  }

  return lines;
}

/* ── The paywall ──────────────────────────────────────────────────── */

export interface StrategyLine {
  title: string;
  body: string;
}

/**
 * ── THE STRATEGY BLUEPRINT ──────────────────────────────────────────
 * The source script's paywall names three things rather than listing
 * features: "Fluid Programming", "Wearable-Free Analytics", "The
 * Inconsistency Antidote". Naming a capability makes it a thing the
 * person is buying; a bullet makes it a specification.
 *
 * Each one is chosen by an answer they gave, so the page argues with
 * the objection they raised themselves rather than with a generic
 * one. And each describes behaviour that ships today — same bar as
 * every other line in this file. "Fluid Programming" is the
 * equipment rules in the system prompt, not a button.
 */
export function strategyFor(answers: OnboardingAnswers): StrategyLine[] {
  const lines: StrategyLine[] = [];

  const byFriction: Partial<Record<FrictionId, StrategyLine>> = {
    time: {
      title: "Sessions sized to the time you have",
      body: "Tell it you have twenty minutes and you get a twenty-minute session, not a shortened version of an hour.",
    },
    energy: {
      title: "A first week built to be finished",
      body: "Starting intensity set low enough that you complete it, because the week you finish is the one that comes back.",
    },
    confusion: {
      title: "Nothing left for you to work out",
      body: "Every movement named in plain words, with a demo video attached to the common ones.",
    },
    boredom: {
      title: "No gym assumed, ever",
      body: "Tell it where you actually are — a room, a park, a corridor — and that is what it programmes for.",
    },
    chaos: {
      title: "A week that survives being interrupted",
      body: "Miss four days and it starts from where you are, with no catch-up session and nothing to make up.",
    },
    momentum: {
      title: "The decision taken off you",
      body: "It tells you what the next session is and when. You do not spend willpower on logistics.",
    },
    equipment: {
      title: "Fluid programming",
      body: "It never prescribes kit you do not own. Say what is available today and the session uses that instead.",
    },
    "too-basic": {
      title: "Programming, not tracking",
      body: "It reads the sets and loads you logged and writes the next session against them — and you can argue with it.",
    },
  };
  if (answers.friction && byFriction[answers.friction]) {
    lines.push(byFriction[answers.friction]!);
  }

  lines.push(
    answers.track === "returning"
      ? {
          title: "Wearable-free analytics",
          body: "No watch, no tracker, no health app. You log what you moved and how hard it felt, which is a better signal for lifting than a heart-rate average.",
        }
      : {
          title: "A log that takes fifteen seconds",
          body: "What you did, how long, how hard. One tap from the session your coach wrote, and it remembers every one.",
        },
  );

  const byRoadblock: Record<RoadblockId, StrategyLine> = {
    slow: {
      title: "The progress you could not see",
      body: "Sessions, loads and measurements kept, so week six can be compared with week one instead of remembered.",
    },
    restrictive: {
      title: "Nothing to fail",
      body: "No streaks, no guilt, no all-or-nothing. A missed day is a missed day and the plan carries on.",
    },
    derailed: {
      title: "Guardrails that actually stop you",
      body: "It asks about pain before adding load, and it will end a session outright if something is wrong.",
    },
    alone: {
      title: "The inconsistency antidote",
      body: "It checks in between sessions and refers back to what you said you would do. Somebody is expecting something.",
    },
  };
  if (answers.roadblock) lines.push(byRoadblock[answers.roadblock]);

  return lines;
}

/** Kept for callers that only want the bodies. */
export function pitchFor(answers: OnboardingAnswers): string[] {
  return strategyFor(answers).map((line) => `${line.title}. ${line.body}`);
}
