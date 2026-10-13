// scripts/activation-report.mjs
/**
 * ── WHERE PEOPLE STOP ───────────────────────────────────────────────
 * Counts the cohort nothing else counts: accounts that signed up and
 * never logged a single session.
 *
 * WHY IT IS INVISIBLE EVERYWHERE ELSE. The lapsed email deliberately
 * skips them — "someone who has never logged is an onboarding problem,
 * not a lapsed one" — which was the right call for email and means the
 * nightly run says nothing about them. The ops dashboard counts
 * workouts logged per day, not people who never started. PostHog can
 * see it, but only if someone thought to build that insight. So the
 * largest failure mode in a chat-first product has had no number
 * attached to it.
 *
 * READ-ONLY. It writes nothing, grants nothing and mutates nothing.
 * Safe to run whenever.
 *
 * MUST RUN ON A MACHINE THAT CAN REACH GOOGLE. Verified 13 October
 * 2026: the Linux VM behind the Claude device bridge cannot resolve
 * oauth2.googleapis.com, so firebase-admin fails there with
 * `app/invalid-credential` — a network fault wearing a credentials
 * costume. Run it natively.
 *
 *   node scripts/activation-report.mjs
 *   node scripts/activation-report.mjs --days 14   ← window for "quiet"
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
const privateKey = (env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");

if (!env.FIREBASE_PROJECT_ID || !env.FIREBASE_CLIENT_EMAIL || !privateKey) {
  console.error("Missing Firebase credentials in .env.local.");
  process.exit(1);
}

if (getApps().length === 0) {
  initializeApp({
    credential: cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey,
    }),
  });
}

const auth = getAuth();
const db = getFirestore();

/* ── Arguments ────────────────────────────────────────────────────── */

const args = process.argv.slice(2);
const quietAfterDays = (() => {
  const i = args.indexOf("--days");
  const n = i === -1 ? NaN : Number(args[i + 1]);
  return Number.isFinite(n) && n > 0 ? n : 7;
})();

const DAY = 86_400_000;
const today = new Date();
const dayKey = (d) => d.toISOString().slice(0, 10);

/* ── Gather ───────────────────────────────────────────────────────── */

async function allAccounts() {
  const users = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

async function workoutDatesFor(uid) {
  const snap = await db
    .collection("users")
    .doc(uid)
    .collection("workouts")
    .orderBy("date", "asc")
    .get();
  return snap.docs.map((doc) => doc.get("date")).filter(Boolean);
}

/** Runs `fn` over `items` a few at a time, so 200 accounts is not 200 round trips at once. */
async function mapLimit(items, limit, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += limit) {
    out.push(...(await Promise.all(items.slice(i, i + limit).map(fn))));
  }
  return out;
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const pct = (n, d) => (d > 0 ? `${((n / d) * 100).toFixed(0)}%` : "—");

/* ── Report ───────────────────────────────────────────────────────── */

async function main() {
  console.log("\nReading accounts…");
  const accounts = await allAccounts();

  const rows = await mapLimit(accounts, 10, async (user) => {
    const uid = user.uid;
    const [profile, billing, dates] = await Promise.all([
      db.collection("users").doc(uid).get(),
      db.collection("users").doc(uid).collection("billing").doc("subscription").get(),
      workoutDatesFor(uid),
    ]);

    const createdAt = user.metadata.creationTime
      ? new Date(user.metadata.creationTime)
      : null;
    const first = dates[0] ? new Date(`${dates[0]}T00:00:00Z`) : null;
    const last = dates.length
      ? new Date(`${dates[dates.length - 1]}T00:00:00Z`)
      : null;

    // Sessions logged inside the first seven days of the account.
    const firstWeekLogs = createdAt
      ? dates.filter((d) => {
          const t = new Date(`${d}T00:00:00Z`).getTime();
          return t >= createdAt.getTime() && t <= createdAt.getTime() + 7 * DAY;
        }).length
      : 0;

    return {
      uid,
      createdAt,
      onboarded: profile.exists,
      status: billing.exists ? (billing.get("status") ?? "unknown") : "none",
      logs: dates.length,
      firstLogAt: first,
      lastLogAt: last,
      firstWeekLogs,
      daysToFirstLog:
        createdAt && first
          ? Math.max(0, Math.round((first - createdAt) / DAY))
          : null,
      daysQuiet: last ? Math.floor((today - last) / DAY) : null,
    };
  });

  const total = rows.length;
  const onboarded = rows.filter((r) => r.onboarded);
  const neverLogged = rows.filter((r) => r.logs === 0);
  const neverLoggedOnboarded = neverLogged.filter((r) => r.onboarded);
  const logged = rows.filter((r) => r.logs > 0);
  const activated = rows.filter((r) => r.firstWeekLogs >= 2);
  const quiet = logged.filter((r) => r.daysQuiet >= quietAfterDays);
  const stillGoing = logged.filter((r) => r.daysQuiet < quietAfterDays);

  const line = (label, n, denom) =>
    console.log(`  ${label.padEnd(44)} ${String(n).padStart(5)}   ${pct(n, denom)}`);

  console.log("\n────────────────────────────────────────────────────────────");
  console.log(`  ACTIVATION, ${dayKey(today)}`);
  console.log("────────────────────────────────────────────────────────────\n");

  line("Accounts created (Firebase Auth)", total, total);
  line("…completed onboarding", onboarded.length, total);
  line("…never logged a single session", neverLogged.length, total);
  line("   of those, finished onboarding", neverLoggedOnboarded.length, total);
  line("…logged at least one", logged.length, total);
  line("…logged 2+ in their first 7 days", activated.length, total);

  console.log("");
  line(`Logged once, then quiet ${quietAfterDays}+ days`, quiet.length, total);
  line("Logged and still going", stillGoing.length, total);

  const d = median(logged.map((r) => r.daysToFirstLog).filter((v) => v !== null));
  console.log(
    `\n  Median days from signup to first logged session: ${d === null ? "—" : d}`,
  );

  console.log("\n  By billing status");
  const byStatus = {};
  for (const r of rows) {
    byStatus[r.status] ??= { total: 0, logged: 0 };
    byStatus[r.status].total += 1;
    if (r.logs > 0) byStatus[r.status].logged += 1;
  }
  for (const [status, v] of Object.entries(byStatus).sort(
    (a, b) => b[1].total - a[1].total,
  )) {
    console.log(
      `    ${status.padEnd(12)} ${String(v.total).padStart(4)} accounts, ` +
        `${String(v.logged).padStart(4)} have logged (${pct(v.logged, v.total)})`,
    );
  }

  // ── The verdict ──────────────────────────────────────────────────
  //
  // Stated as a comparison rather than a number, because the decision
  // this report exists to serve is binary: pour more people in, or fix
  // what happens to the ones already here.
  console.log("\n────────────────────────────────────────────────────────────");
  const neverShare = total > 0 ? neverLogged.length / total : 0;
  const activatedShare = total > 0 ? activated.length / total : 0;

  if (neverShare >= 0.4) {
    console.log(
      `  ${pct(neverLogged.length, total)} of accounts never logged anything.`,
    );
    console.log("  Distribution would multiply this. Fix activation first.");
  } else if (activatedShare < 0.25) {
    console.log(
      `  Only ${pct(activated.length, total)} log twice in their first week.`,
    );
    console.log("  People arrive and try it once. The second session is the gap.");
  } else {
    console.log(
      `  ${pct(activated.length, total)} log twice in week one, ` +
        `${pct(neverLogged.length, total)} never start.`,
    );
    console.log("  The funnel holds. More people at the top is a reasonable bet.");
  }
  console.log("────────────────────────────────────────────────────────────\n");
}

main().catch((error) => {
  const code = error?.errorInfo?.code ?? error?.code ?? "";
  console.error("\nFailed:", code || error?.message);
  if (code === "app/invalid-credential") {
    console.error(
      "Credentials could not be exchanged for a token — almost always a",
    );
    console.error(
      "network problem rather than a bad key. This needs to reach",
    );
    console.error("oauth2.googleapis.com. Run it on your own machine.\n");
  }
  process.exit(1);
});
