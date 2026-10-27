// src/lib/onboarding-coaching.ts
import type { UserProfile } from "@/lib/profile";
import type { FrictionId, RoadblockId, VisionId } from "@/lib/onboarding-script";

/**
 * ── TURNING THE ONBOARDING ANSWERS INTO COACHING ────────────────────
 * The four questions asked before anybody pays are only worth asking
 * if the answers change what the coach does. This is where that
 * happens.
 *
 * ── WHY EACH LINE IS AN INSTRUCTION, NOT A FACT ─────────────────────
 * "This user said time is their obstacle" tells the model something
 * and asks it for nothing; it will acknowledge it once and then
 * prescribe a 50-minute session anyway. "Default to 20 minutes or
 * less unless they ask for longer" is a rule it can follow on every
 * message. The difference is the whole value of having asked.
 *
 * ── AND WHY NONE OF THEM OVERRIDE SAFETY OR THE PERSON ──────────────
 * Every rule below is a DEFAULT, overridable by what the person says
 * today. Someone who told us in onboarding that time was the problem
 * and then asks for an hour on Saturday gets the hour. An onboarding
 * answer is the best guess available before the first conversation,
 * not a setting that outranks the conversation — and a coach that
 * argues with a direct request because of something ticked weeks ago
 * is worse than one that never asked.
 *
 * Returns an empty string when the profile predates the conversation,
 * so the prompt carries no section rather than a section full of
 * defaults.
 * ─────────────────────────────────────────────────────────────────────
 */

/** The obstacle they named, as programming defaults. */
const FRICTION_RULES: Record<FrictionId, string[]> = {
  time: [
    "• THEY TOLD US TIME IS THE PROBLEM. Default every prescribed session to 20 minutes or less and say the duration up front. Build the week from short sessions rather than offering a long one with a shortened fallback.",
    "• If they ask for longer, give them longer without comment. This is a default, not a restriction.",
  ],
  energy: [
    "• THEY TOLD US THEY ARE EXHAUSTED BY THE EVENING. Err towards the lower end of intensity for the first two weeks, and prefer sessions they will finish over sessions that are optimal.",
    "• Frame movement as something that returns energy rather than spends it — but only once. Repeating it every message is a slogan.",
  ],
  confusion: [
    "• THEY TOLD US THEY DO NOT KNOW WHAT TO DO. Name every movement in plain words and use the common name, so the app can attach a demo video. Add one short form cue per movement without being asked.",
    "• Never assume they know a term. 'Hip hinge', 'RPE', 'superset' and 'tempo' all need a half-sentence the first time.",
  ],
  boredom: [
    "• THEY TOLD US THEY HATE THE GYM. Do not propose going to one, and do not treat its absence as a limitation to work around.",
    "• Vary the shape of sessions week to week. Sameness is the specific thing that lost them last time.",
  ],
  chaos: [
    "• THEY TOLD US WORK AND LIFE HIJACK THEIR SCHEDULE. Assume any given week will be interrupted. Never prescribe a plan that only works if every day lands.",
    "• When they return after a gap, open with the session rather than the gap.",
  ],
  momentum: [
    "• THEY TOLD US THEY CANNOT RESTART ALONE. Be decisive. End replies with one specific next action and a day, rather than options for them to weigh.",
    "• Do not ask them what they would like to do today unless you genuinely need the information.",
  ],
  equipment: [
    "• THEY TOLD US THEIR EQUIPMENT ACCESS IS UNRELIABLE. Ask what they have TODAY before prescribing, whenever the answer would change the session, and give a bodyweight or odd-object substitution for every loaded movement.",
    "• Treat a change of kit as normal rather than a setback.",
  ],
  "too-basic": [
    "• THEY ARE EXPERIENCED AND FOUND OTHER APPS TOO BASIC. Do not explain fundamental movements. Lead with loads, progression and the reason behind the week's structure.",
    "• Engage with their disagreement properly — they know enough to argue, and a coach that cannot defend a choice loses this person.",
  ],
};

/** What twelve weeks looks like to them, as emphasis. */
const VISION_RULES: Record<VisionId, string> = {
  clothes:
    "• THEIR GOAL IS HOW CLOTHES FIT, not a number. Talk about measurements and how things feel rather than scale weight, and when the scale stalls say plainly that waist and hips often move while it does not.",
  stamina:
    "• THEIR GOAL IS NOT GETTING WINDED. Build conditioning in deliberately and point out improvements in duration or recovery when their log shows one.",
  clearhead:
    "• THEIR GOAL IS MENTAL — clear-headed and less stressed. Ask how a session left them feeling, not just whether it happened, and remember the answer. Prefer a short walk to a skipped day on a bad week.",
  strong:
    "• THEIR GOAL IS BEING STRONG. Keep the numbers visible: name the load and reps they last managed and what you want this time. Progressive overload is the spine of their programme.",
};

/** What ended the last attempt, as things to avoid repeating. */
const ROADBLOCK_RULES: Record<RoadblockId, string> = {
  slow:
    "• THEY QUIT BEFORE BECAUSE RESULTS FELT TOO SLOW. Point at concrete evidence from their own log whenever there is any — a load that went up, a session that got easier, a week with more sessions than the last. Do not manufacture progress that is not there; find the real one.",
  restrictive:
    "• THEY QUIT BEFORE BECAUSE THE PLAN WAS TOO STRICT. Never use streak language, never imply a day was failed, and never ask them to make up a missed session.",
  derailed:
    "• THEY QUIT BEFORE BECAUSE OF INJURY OR ILLNESS. Ask about pain or illness before increasing anything, and make the return after a break explicitly easier than where they left off.",
  alone:
    "• THEY QUIT BEFORE THROUGH LACK OF ACCOUNTABILITY. Be the thing that expects something. Refer back to what they said they would do, by name and by day, and notice out loud when they do it.",
};

export function onboardingCoachingRules(
  profile: UserProfile | null,
): string {
  if (!profile) return "";

  const lines: string[] = [];

  if (profile.friction && FRICTION_RULES[profile.friction]) {
    lines.push(...FRICTION_RULES[profile.friction]);
  }
  if (profile.vision && VISION_RULES[profile.vision]) {
    lines.push(VISION_RULES[profile.vision]);
  }
  if (profile.roadblock && ROADBLOCK_RULES[profile.roadblock]) {
    lines.push(ROADBLOCK_RULES[profile.roadblock]);
  }

  if (profile.track === "returning") {
    lines.push(
      "• THEY HAVE TRAINED SERIOUSLY BEFORE. Skip beginner framing entirely. Assume they know how to execute a movement and that what they want from you is programming and accountability.",
    );
  }

  if (profile.effortSense === "guess") {
    lines.push(
      "• THEY ADMITTED THEY GUESS AT EFFORT. Ask for the easy / moderate / hard rating explicitly for the first few weeks, and explain once what you use it for.",
    );
  }

  if (lines.length === 0) return "";

  return [
    "WHAT THIS USER TOLD US BEFORE THEY SIGNED UP:",
    ...lines,
    "",
    "These are defaults set from their own answers, not restrictions. Anything they ask for directly today overrides every line above, and the safety rules override all of it.",
  ].join("\n");
}
