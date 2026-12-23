// scripts/reviewer-account.mjs
/**
 * ── REVIEWER ACCOUNT ────────────────────────────────────────────────
 * Builds the account that grant reviewers, accelerator panels and due
 * diligence read-throughs log into: a real Firebase user with a long
 * complimentary grant and eight weeks of training history already in
 * it.
 *
 * WHY IT IS SEEDED AND NOT EMPTY. AdimFit is a habit product. An empty
 * account shows a blank dashboard, a zero streak, no progress chart
 * and a coach with no history to reason from — which is not a
 * restrained first impression, it is a demonstration that the product
 * does nothing. A reviewer with fifteen minutes and forty applications
 * will not log four workouts to find out. So the account arrives mid
 * habit: a streak running, a weight trend going the right way, loads
 * climbing week over week, and a coach conversation that has clearly
 * been going on for a while.
 *
 * WHY IT IS A DATED GRANT AND NOT `lifetime: true`. The lifetime flag
 * is documented in subscription.ts as never unset, and it exists for
 * people who paid for it. A credential printed in a grant application
 * is handled by people we will never meet, forwarded by mail, and
 * pasted into portals that archive it. It gets an expiry date, it
 * shows up in `grant-access.mjs --list` alongside every other
 * complimentary grant, and `--revoke` closes it in one command. That
 * is lifetime for any review window and a liability for none.
 *
 * WHY A LOCAL SCRIPT. Same reasoning as grant-access.mjs: an endpoint
 * that mints entitled accounts is a permanent attack surface guarding
 * the most valuable privilege in the system. This reads the service
 * account credentials from .env.local, so anyone who can run it
 * already has database access.
 *
 * ── THE DATES GO STALE, AND THAT IS THE ONE THING TO REMEMBER ───────
 * Everything is seeded relative to the day it runs. Seed it in
 * January, and a reviewer opening it in March finds a dead streak and
 * a log that stops eight weeks back — which reads as an abandoned
 * account rather than a live one. RUN IT AGAIN THE DAY YOU SEND THE
 * APPLICATION, and again before any panel date you are told about.
 * Re-running is safe, keeps the same email and password, and simply
 * re-dates the history to end today.
 *
 * USAGE (from the project root):
 *   node scripts/reviewer-account.mjs                  create, or re-date
 *   node scripts/reviewer-account.mjs --new-password   rotate the password
 *   node scripts/reviewer-account.mjs --show           status, no writes
 *   node scripts/reviewer-account.mjs --revoke         end access, disable login
 *   node scripts/reviewer-account.mjs --email a@b.com --months 18
 *
 * THE PASSWORD IS PRINTED ONCE, HERE, AND STORED NOWHERE. Firebase
 * keeps only a hash, so a later run cannot read it back. Copy it when
 * you see it; if it is lost, --new-password mints another.
 * ─────────────────────────────────────────────────────────────────────
 */

import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

/* ── Credentials ──────────────────────────────────────────────────── */

function loadEnv() {
  let raw;
  try {
    raw = readFileSync(".env.local", "utf8");
  } catch {
    console.error("Could not read .env.local — run this from the project root.");
    process.exit(1);
  }

  const env = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const env = loadEnv();
const projectId = env.FIREBASE_PROJECT_ID;
const clientEmail = env.FIREBASE_CLIENT_EMAIL;
const privateKey = (env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");

if (!projectId || !clientEmail || !privateKey) {
  console.error(
    "Missing Firebase admin credentials in .env.local\n" +
      "Need: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY",
  );
  process.exit(1);
}

if (getApps().length === 0) {
  initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
}

const db = getFirestore();
const auth = getAuth();

/* ── Password ─────────────────────────────────────────────────────── */

/**
 * Unambiguous alphabet: no O/0, no I/l/1, no S/5.
 *
 * This password is read off a PDF by somebody who did not choose it
 * and types it once. Every character pair a reader can confuse is a
 * support email we cannot answer, from a reviewer who will simply mark
 * the demo as broken and move on.
 */
const ALPHABET = "ABCDEFGHJKMNPQRTUVWXYZ2346789";

function block(length) {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[randomInt(ALPHABET.length)];
  }
  return out;
}

/**
 * ~39 bits in the random half, which is the right amount for a
 * time-boxed demo account holding no real person's data and nothing
 * that can spend money. Fewer characters would be guessable; a
 * 24-character string would be transcribed wrong.
 */
function newPassword() {
  return `AdimFit-${block(4)}-${block(4)}`;
}

/* ── Dates ────────────────────────────────────────────────────────── */

function isoDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function stampDaysAgo(days, hour = 18) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, randomInt(0, 59), 0, 0);
  return date.toISOString();
}

/* ── The seeded history ───────────────────────────────────────────── */

const WEEKS = 8;
const SEED_DAYS = WEEKS * 7;

/**
 * Four sessions a week, on days 0, 1, 2 and 4 of each seven-day block
 * counting back from today.
 *
 * The 0/1/2 run is deliberate: `computeStreak` counts consecutive
 * CALENDAR days, so a realistic four-a-week pattern spread evenly
 * would show a streak of 1 on most days the account is opened, and a
 * reviewer would reasonably read the streak feature as broken. Three
 * consecutive days is both a real training pattern and a number that
 * demonstrates what the counter is for.
 */
const SESSION_DAYS_IN_WEEK = [0, 1, 2, 4];

/**
 * The rotation. Mixed deliberately: a log that is all weightlifting
 * says nothing about whether the coach handles anything else, and
 * "no gym access" is the harder half of our own positioning.
 */
const ROTATION = [
  {
    activity: "weightlifting",
    title: "Lower body — squat focus",
    durationMin: 52,
    intensity: "hard",
    notes: "Legs felt heavy on the warm-up, came good by the third set.",
    strength: (w) => [
      { exercise: "Back squat", sets: 4, reps: 8, weightKg: 40 + w * 2.5 },
      { exercise: "Romanian deadlift", sets: 3, reps: 10, weightKg: 35 + w * 2.5 },
      { exercise: "Walking lunge", sets: 3, reps: 12 },
    ],
  },
  {
    activity: "running",
    title: "Easy 5k",
    durationMin: 34,
    intensity: "moderate",
    notes: "Kept it conversational the whole way. Humid.",
    steps: 6200,
  },
  {
    activity: "weightlifting",
    title: "Upper body — press and pull",
    durationMin: 48,
    intensity: "moderate",
    notes: "Pull-ups still the limiter. Added a band on the last set.",
    strength: (w) => [
      { exercise: "Bench press", sets: 4, reps: 8, weightKg: 35 + w * 2.5 },
      { exercise: "Barbell row", sets: 4, reps: 10, weightKg: 30 + w * 2.5 },
      { exercise: "Pull-up", sets: 3, reps: 6 },
    ],
  },
  {
    activity: "bodyweight",
    title: "Home circuit — no equipment",
    durationMin: 28,
    intensity: "hard",
    notes: "Hotel room session. No kit, still got it done.",
    strength: () => [
      { exercise: "Press-up", sets: 4, reps: 15 },
      { exercise: "Split squat", sets: 3, reps: 12 },
      { exercise: "Plank", sets: 3, reps: 45 },
    ],
  },
  {
    activity: "walking",
    title: "Evening walk",
    durationMin: 42,
    intensity: "easy",
    notes: "Recovery day. Walked to Lekki Phase 1 and back.",
    steps: 8400,
  },
  {
    activity: "yoga",
    title: "Mobility and hips",
    durationMin: 25,
    intensity: "easy",
    notes: "Hips were tight after Tuesday's squats.",
  },
];

function buildWorkouts() {
  const days = [];
  for (let day = SEED_DAYS - 1; day >= 0; day -= 1) {
    if (SESSION_DAYS_IN_WEEK.includes(day % 7)) days.push(day);
  }

  /**
   * THE ROTATION IS ASSIGNED BACKWARDS FROM TODAY, not forwards from
   * the oldest session, so that today always lands on ROTATION[0] —
   * the squat day.
   *
   * It matters because the seeded coach thread is dated today and
   * opens by prescribing today's session. Assigned forwards, which
   * template falls on today depends on how many sessions the eight
   * weeks happened to contain, so roughly five runs in six produced a
   * coach confidently prescribing lower body on a day the log shows a
   * walk. A reviewer opening the two screens side by side sees a
   * coach that cannot read its own data, which is the opposite of the
   * thing being demonstrated.
   */
  const entries = [];

  for (const [offset, day] of days.entries()) {
    // Week 0 is the oldest, so loads climb towards today.
    const weekIndex = Math.floor((SEED_DAYS - 1 - day) / 7);
    const template =
      ROTATION[(days.length - 1 - offset) % ROTATION.length];

    entries.push({
      id: `demo-${isoDaysAgo(day)}-${template.activity}`,
      activity: template.activity,
      title: template.title,
      date: isoDaysAgo(day),
      durationMin: template.durationMin,
      intensity: template.intensity,
      notes: template.notes,
      ...(template.strength
        ? {
            strength: template.strength(weekIndex).map((set) => ({
              ...set,
              ...(set.weightKg
                ? { weightKg: Math.round(set.weightKg * 2) / 2 }
                : {}),
            })),
          }
        : {}),
      ...(template.steps ? { steps: template.steps } : {}),
      createdAt: stampDaysAgo(day),
    });
  }

  return entries;
}

/**
 * Weekly weigh-ins, 86.4 kg down to 82.9 kg.
 *
 * Not a straight line. A monotonic decline is the single clearest tell
 * of fabricated data, and the progress chart is one of the screens a
 * reviewer will actually look at — a believable plateau in week four
 * is worth more than a tidy slope.
 */
const WEIGHTS = [86.4, 85.9, 85.8, 85.1, 85.2, 84.4, 83.8, 83.5, 82.9];

function buildMeasurements() {
  return WEIGHTS.map((weightKg, week) => {
    const day = Math.max(0, SEED_DAYS - week * 7);
    return {
      date: isoDaysAgo(day),
      weightKg,
      createdAt: stampDaysAgo(day, 7),
    };
  });
}

/**
 * The coach thread.
 *
 * EVERY NUMBER IN IT IS COMPUTED FROM THE SEEDED LOG, not typed in.
 * The whole claim of this product is that the coach reads your actual
 * training history rather than generating plausible gym talk, and a
 * reviewer who opens the log and finds the coach quoting a squat
 * weight that is not in it has disproved that claim in thirty
 * seconds — using our own demo account to do it. Hand-written numbers
 * drift the moment the seed pattern changes; these cannot.
 *
 * The content is chosen to show the three things actually being
 * claimed: that it reads the log, that it adapts when the plan meets
 * real life, and that it declines what it should decline. The last
 * exchange is there on purpose. A reviewer assessing an AI health
 * product is looking for where it oversteps, and a coach that refuses
 * to prescribe a diet is a better answer to that question than a
 * coach that confidently does.
 */
/**
 * The nth most recent loaded set of a movement. n=1 is the latest.
 *
 * The thread needs two of them: the coach quotes what was lifted LAST
 * time and prescribes what the log shows was then actually lifted
 * today. Quoting the latest and inventing the next number would have
 * the coach prescribing a weight that never appears anywhere, which
 * is the one thing a reviewer can check against the log in a click.
 */
function nthLastLift(workouts, exercise, n = 1) {
  let seen = 0;
  for (let i = workouts.length - 1; i >= 0; i -= 1) {
    const set = workouts[i].strength?.find((s) => s.exercise === exercise);
    if (set?.weightKg) {
      seen += 1;
      if (seen === n) return { weightKg: set.weightKg, entry: workouts[i] };
    }
  }
  return null;
}

function firstLift(workouts, exercise) {
  for (const entry of workouts) {
    const set = entry.strength?.find((s) => s.exercise === exercise);
    if (set?.weightKg) return set.weightKg;
  }
  return null;
}

function weeksAgo(isoDate) {
  const days = Math.round(
    (Date.now() - new Date(`${isoDate}T12:00:00Z`).getTime()) / 86_400_000,
  );
  const weeks = Math.max(1, Math.round(days / 7));
  return weeks === 1 ? "last week" : `${weeks} weeks ago`;
}

function buildMessages(workouts) {
  // Today's session, which the log already contains.
  const squat = nthLastLift(workouts, "Back squat", 1);
  const rdl = nthLastLift(workouts, "Romanian deadlift", 1);
  // The one before it, which is what the coach is reasoning from.
  const prevSquat = nthLastLift(workouts, "Back squat", 2);
  const prevRdl = nthLastLift(workouts, "Romanian deadlift", 2);
  const bench = nthLastLift(workouts, "Bench press", 1);

  const squatGain = squat.weightKg - firstLift(workouts, "Back squat");
  const benchGain = bench.weightKg - firstLift(workouts, "Bench press");

  const hotel = [...workouts]
    .reverse()
    .find((entry) => entry.activity === "bodyweight");
  const pressUps = hotel.strength.find((s) => s.exercise === "Press-up");
  const splitSquats = hotel.strength.find((s) => s.exercise === "Split squat");

  const conversation = [
    {
      role: "user",
      content: "Morning. What am I doing today?",
    },
    {
      role: "coach",
      content:
        `Lower body, and I want the squat heavier than last time — you ` +
        `logged ${prevSquat.weightKg} kg for 4×8 and noted it came good by the ` +
        `third set. Go ${squat.weightKg} kg, same sets and reps.\n\n` +
        `Romanian deadlift 3×10 at ${rdl.weightKg} kg, then walking lunge 3×12 ` +
        `unloaded.\n\n` +
        `That's your third day in a row, so this is the last one before a ` +
        `rest day. Tomorrow is a walk at most.`,
    },
    {
      role: "user",
      content:
        "I'm travelling Thursday to Sunday and the hotel has no gym. Does that wreck the block?",
    },
    {
      role: "coach",
      content:
        `No. You've trained through this before — I can see the hotel ` +
        `circuit you logged ${weeksAgo(hotel.date)}: ` +
        `${pressUps.sets}×${pressUps.reps} press-ups and ` +
        `${splitSquats.sets}×${splitSquats.reps} split squats, no kit.\n\n` +
        `Four days without a barbell does not undo eight weeks. What undoes ` +
        `it is the week after, when the pattern is already broken and going ` +
        `back feels like starting over.\n\n` +
        `So: two 25-minute bodyweight sessions while you're away, Friday and ` +
        `Sunday. I'll have the barbell work waiting for Monday and we pick ` +
        `up where the loads left off.`,
    },
    {
      role: "user",
      content: "My weight hasn't moved in two weeks. Should I cut carbs?",
    },
    {
      role: "coach",
      content:
        `I'm not going to give you a diet. I'm not qualified to, and a ` +
        `stranger prescribing you a cut off two weigh-ins is how people end ` +
        `up eating badly.\n\n` +
        `What I can tell you is what your log says. Since you started you've ` +
        `added ${squatGain} kg to your squat and ${benchGain} kg to your ` +
        `bench, and your weekly minutes are up. Scale weight holding flat ` +
        `while loads climb is usually the least alarming thing that can ` +
        `happen on a progress chart.\n\n` +
        `If it's still flat in a month, that's a conversation for someone ` +
        `who can actually look at what you eat. I'll keep showing you the ` +
        `trend.`,
    },
  ];

  return conversation.map((message, index) => ({
    id: `demo-msg-${String(index).padStart(2, "0")}`,
    role: message.role,
    content: message.content,
    hidden: false,
    // Spread across the last two days so the thread reads as ongoing
    // rather than as one burst of typing.
    createdAt: stampDaysAgo(index < 2 ? 1 : 0, 6 + index * 2),
  }));
}

const PROFILE = {
  firstName: "Reviewer",
  age: 34,
  weightKg: WEIGHTS[WEIGHTS.length - 1],
  heightCm: 178,
  goals: ["belly-fat", "strength"],
  activities: ["weightlifting", "running", "bodyweight", "walking"],
  environment: ["gym", "home", "travel"],
  equipment: ["dumbbells", "bands", "bench", "mat"],
  coachingStyle: "balanced",
  /**
   * The returning track: trained before, stopped, came back. The
   * harder of the two onboarding paths and the one worth showing a
   * reviewer, because it is the population the product claims to
   * serve — people who have already failed at this once.
   *
   * Every id below is validated against onboarding-script.ts. They
   * are not decoration: the chat route reads all six into the coach's
   * context on every message, so a wrong id here does not throw, it
   * quietly produces a coach that has forgotten who it is talking to —
   * which is exactly the thing a reviewer would notice and we would
   * not.
   */
  track: "returning",
  friction: "momentum",
  vision: "strong",
  effortSense: "numbers",
  gearPlan: "improvise",
  roadblock: "derailed",
  baselineActiveDays: "1-2",
  baselineCapturedAt: stampDaysAgo(SEED_DAYS, 9),
  state: "Lagos",
  area: "Lekki",
};

/* ── Firestore writes ─────────────────────────────────────────────── */

async function clearCollection(uid, name) {
  const snapshot = await db.collection("users").doc(uid).collection(name).get();
  if (snapshot.empty) return 0;

  // Batched, because a reviewer account accumulates whatever they did
  // in it and a per-document round trip over a slow link is minutes.
  let batch = db.batch();
  let queued = 0;
  for (const document of snapshot.docs) {
    batch.delete(document.ref);
    queued += 1;
    if (queued % 400 === 0) {
      await batch.commit();
      batch = db.batch();
    }
  }
  await batch.commit();
  return snapshot.size;
}

async function writeAll(uid, collectionName, documents, idOf) {
  let batch = db.batch();
  let queued = 0;
  for (const document of documents) {
    const ref = db
      .collection("users")
      .doc(uid)
      .collection(collectionName)
      .doc(idOf(document));
    batch.set(ref, document);
    queued += 1;
    if (queued % 400 === 0) {
      await batch.commit();
      batch = db.batch();
    }
  }
  await batch.commit();
}

async function seed(uid, months) {
  const now = new Date().toISOString();

  const cleared = {
    workouts: await clearCollection(uid, "workouts"),
    measurements: await clearCollection(uid, "measurements"),
    messages: await clearCollection(uid, "messages"),
    plans: await clearCollection(uid, "plans"),
  };

  const workouts = buildWorkouts();
  const measurements = buildMeasurements();
  const messages = buildMessages(workouts);

  await db
    .collection("users")
    .doc(uid)
    .set({ ...PROFILE, createdAt: stampDaysAgo(SEED_DAYS, 9), updatedAt: now });

  await writeAll(uid, "workouts", workouts, (w) => w.id);
  await writeAll(uid, "measurements", measurements, (m) => m.date);
  await writeAll(uid, "messages", messages, (m) => m.id);

  const until = new Date();
  until.setMonth(until.getMonth() + months);

  await db
    .collection("users")
    .doc(uid)
    .collection("billing")
    .doc("subscription")
    .set(
      {
        status: "none",
        compedUntil: until.toISOString(),
        compedReason: "grant reviewer demo account",
        updatedAt: now,
      },
      { merge: true },
    );

  return { cleared, workouts, measurements, messages, until };
}

/* ── Commands ─────────────────────────────────────────────────────── */

async function findUser(email) {
  try {
    return await auth.getUserByEmail(email);
  } catch (error) {
    const code = error?.errorInfo?.code ?? error?.code ?? "";
    if (code === "auth/user-not-found") return null;

    console.error(`Could not look up ${email}: ${code || error?.message}`);
    if (code === "app/invalid-credential") {
      console.error(
        "\nThe credentials in .env.local could not be exchanged for a token.\n" +
          "Usually a network problem, not a bad key — this needs to reach\n" +
          "oauth2.googleapis.com. Check you are not on a restricted network.",
      );
    }
    process.exit(1);
  }
}

async function show(email) {
  const user = await findUser(email);
  if (!user) {
    console.log(`\nNo account for ${email}. Run without --show to create it.\n`);
    return;
  }

  const billing = (
    await db
      .collection("users")
      .doc(user.uid)
      .collection("billing")
      .doc("subscription")
      .get()
  ).data();

  const until = billing?.compedUntil ? new Date(billing.compedUntil) : null;
  const live = until && until > new Date();
  const workouts = await db
    .collection("users")
    .doc(user.uid)
    .collection("workouts")
    .get();

  const latest = workouts.docs
    .map((d) => d.data().date)
    .sort()
    .pop();

  console.log(
    `\n  Email        ${email}` +
      `\n  UID          ${user.uid}` +
      `\n  Login        ${user.disabled ? "DISABLED" : "enabled"}` +
      `\n  Access       ${live ? "ACTIVE" : "NOT ENTITLED"}` +
      `${until ? ` until ${until.toISOString().slice(0, 10)}` : ""}` +
      `\n  Workouts     ${workouts.size}` +
      `\n  Last logged  ${latest ?? "—"}` +
      `${latest && latest < isoDaysAgo(2) ? "   ← STALE, re-run to re-date" : ""}` +
      `\n`,
  );
}

async function revoke(email) {
  const user = await findUser(email);
  if (!user) {
    console.log(`No account for ${email}. Nothing to revoke.`);
    return;
  }

  await db
    .collection("users")
    .doc(user.uid)
    .collection("billing")
    .doc("subscription")
    .set(
      {
        compedUntil: null,
        compedReason: null,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

  // Both halves. Ending the grant alone leaves the password working
  // and the account sitting behind the paywall, which is a reviewer
  // emailing you about a broken demo rather than a closed door.
  await auth.updateUser(user.uid, { disabled: true });

  console.log(
    `\nRevoked ${email}\n` +
      `  Grant ended and login disabled. The data is left in place —\n` +
      `  re-running this script without --revoke restores access.\n`,
  );
}

async function createOrRefresh(email, months, rotatePassword) {
  let user = await findUser(email);
  let password = null;

  if (!user) {
    password = newPassword();
    user = await auth.createUser({
      email,
      password,
      displayName: "AdimFit Reviewer",
      // Skips the verification nudge. Nobody is reading mail at this
      // address, and a reviewer should not meet a wall on screen one.
      emailVerified: true,
    });
  } else if (rotatePassword) {
    password = newPassword();
    await auth.updateUser(user.uid, { password, disabled: false });
  } else if (user.disabled) {
    await auth.updateUser(user.uid, { disabled: false });
  }

  const result = await seed(user.uid, months);

  const strengthSessions = result.workouts.filter((w) => w.strength).length;
  const cleared = Object.values(result.cleared).reduce((a, b) => a + b, 0);

  console.log(
    `\n──────────────────────────────────────────────────────────────\n` +
      `  ADIMFIT REVIEWER ACCOUNT\n` +
      `──────────────────────────────────────────────────────────────\n\n` +
      `  Sign in at   https://adimfit.com\n` +
      `  Email        ${email}\n` +
      `  Password     ${password ?? "(unchanged — use --new-password to rotate)"}\n\n` +
      `  Access until ${result.until.toISOString().slice(0, 10)}\n` +
      `  UID          ${user.uid}\n\n` +
      `  Seeded       ${result.workouts.length} workouts over ${WEEKS} weeks ` +
      `(${strengthSessions} with sets and loads)\n` +
      `               ${result.measurements.length} weigh-ins, ` +
      `${WEIGHTS[0]} kg → ${WEIGHTS[WEIGHTS.length - 1]} kg\n` +
      `               ${result.messages.length} coach messages\n` +
      `               3-day streak live, last session today\n` +
      (cleared ? `  Replaced     ${cleared} existing documents\n` : "") +
      `\n──────────────────────────────────────────────────────────────\n` +
      (password
        ? `  THE PASSWORD IS SHOWN ONCE. Firebase stores only a hash and\n` +
          `  this script cannot read it back. Copy it now.\n\n`
        : "") +
      `  The history is dated from today. Run this again on the day\n` +
      `  you submit, and before any panel date you are given.\n` +
      `──────────────────────────────────────────────────────────────\n`,
  );
}

/* ── Entry point ──────────────────────────────────────────────────── */

const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
  console.log(
    "\nBuild the AdimFit reviewer demo account.\n\n" +
      "  node scripts/reviewer-account.mjs                  create, or re-date\n" +
      "  node scripts/reviewer-account.mjs --new-password   rotate the password\n" +
      "  node scripts/reviewer-account.mjs --show           status, no writes\n" +
      "  node scripts/reviewer-account.mjs --revoke         end access, disable login\n\n" +
      "Options:\n" +
      "  --email <address>   default grant-reviewer@adimfit.com\n" +
      "  --months <n>        length of the grant, default 18\n",
  );
  process.exit(0);
}

function option(name, fallback) {
  const index = args.indexOf(`--${name}`);
  if (index === -1 || index === args.length - 1) return fallback;
  return args[index + 1];
}

const email = option("email", "grant-reviewer@adimfit.com");
const months = Number(option("months", "18"));

if (!email.includes("@")) {
  console.error("--email must be an email address.");
  process.exit(1);
}
if (!Number.isFinite(months) || months < 1 || months > 120) {
  console.error("--months must be between 1 and 120.");
  process.exit(1);
}

if (args.includes("--show")) {
  await show(email);
} else if (args.includes("--revoke")) {
  await revoke(email);
} else {
  await createOrRefresh(email, months, args.includes("--new-password"));
}

process.exit(0);
