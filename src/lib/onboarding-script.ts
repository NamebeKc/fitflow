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
  roadblock?: RoadblockId;
  coachingStyle?: "gentle" | "balanced" | "drill";
}

/**
 * The questions for a track, in order.
 *
 * The returning track has five rather than four: it gets the
 * wearable question, because somebody who has trained seriously
 * before is the person most likely to think they need a watch — and
 * telling them they do not, with a reason, is the moment the
 * methodology becomes credible rather than cheap.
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

/* ── The blueprint ────────────────────────────────────────────────── */

/**
 * ── THE LOADING SEQUENCE ────────────────────────────────────────────
 * Four lines, each naming something the person actually told us.
 *
 * WHY A LOADING SCREEN AT ALL, when the work takes no time. Because
 * the four answers do get assembled into something — they are written
 * to the profile and read by the coach's system prompt on every
 * message afterwards — and a transition that names them is the only
 * moment the person sees that happen. A spinner with invented
 * technical verbs would be theatre; these lines are a receipt.
 *
 * It is also, deliberately, the slowest part of the flow. Everything
 * before it is one tap per screen.
 */
export function blueprintLines(answers: OnboardingAnswers): string[] {
  const lines: string[] = [];

  const track = answers.track ?? "starting";
  lines.push(
    track === "starting"
      ? "Setting a first-four-weeks baseline"
      : "Reading your training history as experienced",
  );

  const friction: Partial<Record<FrictionId, string>> = {
    time: "Building the week out of short sessions",
    energy: "Starting at an intensity you will finish",
    confusion: "Attaching demo videos to every movement",
    boredom: "Removing the gym assumption",
    chaos: "Making the plan survive an interrupted week",
    momentum: "Taking the daily decision off you",
    equipment: "Letting the session follow the kit you have",
    "too-basic": "Programming against your logged loads",
  };
  if (answers.friction) lines.push(friction[answers.friction]!);

  const vision: Record<VisionId, string> = {
    clothes: "Tracking measurements, not just the scale",
    stamina: "Weighting the plan towards conditioning",
    clearhead: "Keeping how each session felt",
    strong: "Setting up progressive overload on your lifts",
  };
  if (answers.vision) lines.push(vision[answers.vision]);

  const roadblock: Record<RoadblockId, string> = {
    slow: "Turning on the progress record you were missing",
    restrictive: "Removing streaks and anything you can fail",
    derailed: "Adding the injury and illness guardrails",
    alone: "Switching on check-ins between sessions",
  };
  if (answers.roadblock) lines.push(roadblock[answers.roadblock]);

  const style: Record<"gentle" | "balanced" | "drill", string> = {
    gentle: "Setting your coach's voice to patient",
    balanced: "Setting your coach's voice to direct",
    drill: "Setting your coach's voice to blunt",
  };
  if (answers.coachingStyle) lines.push(style[answers.coachingStyle]);

  return lines;
}

/**
 * The three things the paywall promises, chosen by their answers.
 *
 * NOT A FEATURE LIST. Each line answers the specific objection the
 * person raised two screens earlier, which is the only reason they
 * would read it. Every one describes behaviour that ships today —
 * same bar as the feedback copy above.
 */
export function pitchFor(answers: OnboardingAnswers): string[] {
  const lines: string[] = [];

  const byFriction: Partial<Record<FrictionId, string>> = {
    time: "Sessions sized to the time you actually have, down to fifteen minutes.",
    energy: "A first week built to be finished, not survived.",
    confusion: "Every movement named in plain words, with a demo video attached.",
    boredom: "No gym assumed, ever — it programmes for wherever you are.",
    chaos: "Miss a week and it starts from where you are, with no catch-up.",
    momentum: "It decides the next session, so you do not have to.",
    equipment: "Tell it what kit you have today and the session uses that.",
    "too-basic": "It reads your logged sets and loads and programmes against them.",
  };
  if (answers.friction && byFriction[answers.friction]) {
    lines.push(byFriction[answers.friction]!);
  }

  if (answers.track === "returning") {
    lines.push(
      "No watch and no tracker needed — you log what you moved and how hard it felt.",
    );
  } else {
    lines.push(
      "One tap to log a session, and the coach remembers every one of them.",
    );
  }

  const byRoadblock: Record<RoadblockId, string> = {
    slow: "A record that lets week six be compared with week one instead of remembered.",
    restrictive: "Nothing to fail: no streaks, no guilt, no all-or-nothing.",
    derailed: "Guardrails that stop a session when something is wrong.",
    alone: "Check-ins between sessions, so somebody is expecting something.",
  };
  if (answers.roadblock) lines.push(byRoadblock[answers.roadblock]);

  return lines;
}
