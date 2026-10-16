// scripts/state-of-play.mjs
/**
 * ── THE FIVE NUMBERS ────────────────────────────────────────────────
 * STRICTLY READ-ONLY. No setter, no write path, no mutation. Run it
 * as often as you like.
 *
 *   node scripts/state-of-play.mjs
 *
 * One command instead of four, because the four questions share the
 * same two expensive walks — every auth user, and every user's
 * workouts — and running them separately pays for both twice.
 *
 * WHAT IT ANSWERS
 *   1  Paying subscribers today, by plan
 *   2  Trials started, and the real trial-to-paid rate
 *   3  Ever-logged as a share of accounts        (was 16/40 on 21 Sep)
 *   4  Distinct users logging in the last 7 days (was 2, one of them you)
 *   5  Measured AI cost per user — the Firestore side of it
 *
 * ON NUMBER 5. `usageDaily` has recorded real token spend and real
 * dollar cost on every coach message since the ops dashboard shipped,
 * so this reports measured COGS rather than the PRD's $2.00–2.50
 * estimate. It is NOT a substitute for platform.claude.com/cost: this
 * counts only what the chat route recorded, and the platform counts
 * every call including anything made outside it. Read both. If they
 * disagree by more than a little, something is calling the API
 * without going through `recordAiUsage`, and that is worth knowing.
 *
 * It also prints how many DAYS of data it actually has. The
 * instrumentation is recent; dividing a part-month of spend by thirty
 * would understate COGS, which is the direction that makes a
 * referral programme look affordable when it is not.
 *
 * NO EMAILS, NO UIDS in the output. Everything here is a count or an
 * average, so the file can be pasted anywhere.
 * ─────────────────────────────────────────────────────────────────────
 */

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
  console.error("Missing Firebase admin credentials in .env.local");
  process.exit(1);
}

if (getApps().length === 0) {
  initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
}

const db = getFirestore();
const auth = getAuth();

/* ── Helpers ──────────────────────────────────────────────────────── */

const pct = (n, d) => (d > 0 ? `${((n / d) * 100).toFixed(1)}%` : "—");
const usd = (n) => `$${n.toFixed(2)}`;

function daysAgo(n) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Every auth account, paged. Auth is the source of truth for "account". */
async function allUsers() {
  const users = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

/* ── The report ───────────────────────────────────────────────────── */

async function main() {
  const users = await allUsers();
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = daysAgo(7);

  // Paying / trials / logging, gathered in ONE pass per user.
  const planMix = {};
  const statusMix = {};
  let trialsStarted = 0;
  let everPaid = 0;
  let payingNow = 0;

  let everLogged = 0;
  let totalWorkouts = 0;
  const loggedLast7 = new Set();
  const loggedLast30 = new Set();

  for (const user of users) {
    const [billingSnap, workoutSnap] = await Promise.all([
      db.doc(`users/${user.uid}/billing/subscription`).get(),
      db.collection(`users/${user.uid}/workouts`).get(),
    ]);

    if (billingSnap.exists) {
      const status = billingSnap.get("status") ?? "none";
      const plan = billingSnap.get("plan") ?? null;
      const lastPaymentAt = billingSnap.get("lastPaymentAt") ?? null;

      statusMix[status] = (statusMix[status] ?? 0) + 1;

      /*
       * A trial begins the first time `getOrCreateBilling` reads for
       * an account, so a billing document IS a started trial. This is
       * a better source than PostHog, where `trial_started` never
       * fires — see the PMF assessment §2.2.
       */
      trialsStarted += 1;

      // `lastPaymentAt` is the only field that means "money arrived",
      // and its own comment says so. Status alone cannot tell you:
      // `cancelled` covers both a churned payer and a lapsed trial.
      if (lastPaymentAt) everPaid += 1;

      if (status === "active" || status === "past_due") {
        payingNow += 1;
        const key = plan ?? "(no plan recorded)";
        planMix[key] = (planMix[key] ?? 0) + 1;
      }
    }

    if (!workoutSnap.empty) {
      everLogged += 1;
      totalWorkouts += workoutSnap.size;
      for (const doc of workoutSnap.docs) {
        const date = doc.get("date");
        if (typeof date !== "string") continue;
        if (date >= weekAgo && date <= today) loggedLast7.add(user.uid);
        if (date >= daysAgo(30) && date <= today) loggedLast30.add(user.uid);
      }
    }
  }

  // ── 5. Measured AI cost ───────────────────────────────────────────
  const costDocs = await Promise.all(
    Array.from({ length: 30 }, (_, i) => db.doc(`usageDaily/${daysAgo(i)}`).get()),
  );
  let costUsd = 0;
  let requests = 0;
  let daysWithData = 0;
  for (const doc of costDocs) {
    if (!doc.exists) continue;
    daysWithData += 1;
    costUsd += doc.get("costUsd") ?? 0;
    requests += doc.get("requests") ?? 0;
  }

  /* ── Output ─────────────────────────────────────────────────────── */

  const line = (s = "") => console.log(s);
  line();
  line(`ADIMFIT — STATE OF PLAY   ${today}`);
  line("=".repeat(62));

  line();
  line(`ACCOUNTS  ${users.length}`);

  line();
  line("1. PAYING SUBSCRIBERS, BY PLAN");
  if (payingNow === 0) {
    line("   none");
  } else {
    for (const [plan, count] of Object.entries(planMix).sort((a, b) => b[1] - a[1])) {
      line(`   ${plan.padEnd(22)} ${count}`);
    }
  }
  line(`   ${"TOTAL PAYING".padEnd(22)} ${payingNow}`);
  line();
  line("   all billing statuses:");
  for (const [status, count] of Object.entries(statusMix).sort((a, b) => b[1] - a[1])) {
    line(`     ${status.padEnd(20)} ${count}`);
  }

  line();
  line("2. TRIAL TO PAID");
  line(`   trials started        ${trialsStarted}`);
  line(`   ever paid             ${everPaid}`);
  line(`   trial-to-paid         ${pct(everPaid, trialsStarted)}`);
  line(`   still paying today    ${payingNow}   (${pct(payingNow, everPaid)} of payers retained)`);

  line();
  line("3. EVER LOGGED A WORKOUT");
  line(`   ever logged           ${everLogged} / ${users.length}   ${pct(everLogged, users.length)}`);
  line(`   never logged          ${users.length - everLogged} / ${users.length}   ${pct(users.length - everLogged, users.length)}`);
  line(`   total workouts        ${totalWorkouts}`);
  line(`   (21 Sep baseline: 16 / 40 ever logged, 60% never)`);

  line();
  line("4. ACTIVE LOGGERS");
  line(`   last 7 days           ${loggedLast7.size}`);
  line(`   last 30 days          ${loggedLast30.size}`);
  line(`   (21 Sep baseline: 2 in the last 7 days, one of them the founder)`);

  line();
  line("5. MEASURED AI COST  (usageDaily — the chat route only)");
  if (daysWithData === 0) {
    line("   no usageDaily rows — instrumentation may not be deployed yet");
  } else {
    const perDay = costUsd / daysWithData;
    line(`   days with data        ${daysWithData} of the last 30`);
    line(`   recorded spend        ${usd(costUsd)}  over ${requests} coach requests`);
    line(`   per day               ${usd(perDay)}`);
    line(`   projected 30 days     ${usd(perDay * 30)}`);
    if (loggedLast30.size > 0) {
      line(`   per ACTIVE user/mo    ${usd((perDay * 30) / loggedLast30.size)}   (${loggedLast30.size} who logged in 30d)`);
    }
    if (users.length > 0) {
      line(`   per ACCOUNT/mo        ${usd((perDay * 30) / users.length)}   (all ${users.length} accounts)`);
    }
    line();
    line("   Cross-check against platform.claude.com/cost. This counts");
    line("   only what the chat route recorded; the platform counts");
    line("   everything. A gap means something bypasses recordAiUsage.");
  }

  line();
  line("=".repeat(62));
  line("Read-only. Nothing above was written.");
  line();
}

main().catch((error) => {
  console.error("\nFailed:", error?.message ?? error);
  if (String(error?.code ?? "").includes("invalid-credential")) {
    console.error(
      "app/invalid-credential usually means this machine cannot reach\n" +
        "oauth2.googleapis.com — run it from a network that can.",
    );
  }
  process.exit(1);
});
