// scripts/revoke-access.mjs
/**
 * ── CORRECT OR REVOKE COMPLIMENTARY ACCESS ──────────────────────────
 * Companion to grant-access.mjs, for undoing or adjusting a grant.
 *
 * IMPORTANT, AND THE REASON THIS SCRIPT DEFAULTS TO READ-ONLY:
 * grant-access.mjs does NOT accumulate. It computes an absolute
 * expiry (`Date.now() + days`) and overwrites `compedUntil`. Running
 * it twice with 90 days therefore yields 90 days from the SECOND run,
 * not 180. So before correcting anything, look at the stored date.
 *
 * Reads the same service-account credentials the server uses — anyone
 * who can run it already has database access.
 *
 * USAGE (from the project root):
 *   node scripts/revoke-access.mjs someone@example.com
 *       → inspect only. No write. Always do this first.
 *
 *   node scripts/revoke-access.mjs someone@example.com --revoke
 *       → clear the grant entirely
 *
 *   node scripts/revoke-access.mjs someone@example.com --until 2026-11-14
 *       → set an exact expiry date (the whole named day is included)
 *
 *   node scripts/revoke-access.mjs someone@example.com --trim 90
 *       → subtract 90 days from the stored expiry; if that lands in
 *         the past, the grant is revoked instead of back-dated
 *
 *   node scripts/revoke-access.mjs a@x.com,b@x.com --revoke
 *       → several accounts, one per line of output
 * ─────────────────────────────────────────────────────────────────────
 */

import { readFileSync } from "node:fs";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

/* ── Load credentials from .env.local ─────────────────────────────── */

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
// Private keys are stored with literal \n sequences in .env files.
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

const DAY_MS = 86_400_000;

/* ── Helpers ──────────────────────────────────────────────────────── */

function billingRef(uid) {
  return db
    .collection("users")
    .doc(uid)
    .collection("billing")
    .doc("subscription");
}

function dayStamp(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : "—";
}

/** Whole-day inclusive expiry, so `--until 2026-11-14` covers the 14th. */
function endOfDayISO(yyyyMmDd) {
  return new Date(`${yyyyMmDd}T23:59:59.999Z`).toISOString();
}

function daysFromNow(iso) {
  return Math.round((new Date(iso).getTime() - Date.now()) / DAY_MS);
}

/* ── Read current state ───────────────────────────────────────────── */

/**
 * Loads everything needed to make a decision, without writing. Paid
 * state is reported alongside the grant because clearing comp access
 * on an account that is also paying is almost certainly a mistake.
 */
async function inspect(email) {
  let user;
  try {
    user = await auth.getUserByEmail(email);
  } catch {
    return { email, ok: false, note: "no account with that address" };
  }

  const snapshot = await billingRef(user.uid).get();

  if (!snapshot.exists) {
    return {
      email,
      ok: true,
      uid: user.uid,
      note: "no billing document — nothing granted",
      comped: null,
    };
  }

  const data = snapshot.data();

  return {
    email,
    ok: true,
    uid: user.uid,
    comped: data.compedUntil ?? null,
    reason: data.compedReason ?? null,
    status: data.status ?? "—",
    plan: data.plan ?? null,
    periodEnd: data.currentPeriodEnd ?? null,
    flwSubscriptionId: data.flwSubscriptionId ?? null,
  };
}

function report(state) {
  if (!state.ok) {
    console.log(`  SKIP  ${state.email.padEnd(34)} ${state.note}`);
    return;
  }

  const live = state.comped && new Date(state.comped) > new Date();

  console.log(`\n  ${state.email}`);
  console.log(`    uid              ${state.uid}`);
  console.log(`    billing status   ${state.status}`);

  if (state.plan) {
    console.log(
      `    paid plan        ${state.plan}` +
        `${state.periodEnd ? ` — period ends ${dayStamp(state.periodEnd)}` : ""}`,
    );
  }
  if (state.flwSubscriptionId) {
    console.log(`    flw subscription ${state.flwSubscriptionId}`);
  }

  if (!state.comped) {
    console.log(`    comp grant       none`);
    return;
  }

  console.log(
    `    comp grant       ${live ? "ACTIVE" : "EXPIRED"} until ` +
      `${dayStamp(state.comped)}` +
      `${live ? ` (${daysFromNow(state.comped)} days left)` : ""}`,
  );
  if (state.reason) console.log(`    reason           ${state.reason}`);
}

/* ── Writes ───────────────────────────────────────────────────────── */

async function clearGrant(uid, reasonSuffix) {
  await billingRef(uid).set(
    {
      compedUntil: null,
      compedReason: reasonSuffix ?? null,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

async function setGrantEnd(uid, iso, reason) {
  await billingRef(uid).set(
    {
      compedUntil: iso,
      ...(reason ? { compedReason: reason } : {}),
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

/* ── Entry point ──────────────────────────────────────────────────── */

const args = process.argv.slice(2);

if (args.length === 0 || args[0] === "--help") {
  console.log(
    "\nCorrect or revoke complimentary AdimFit access.\n\n" +
      "  node scripts/revoke-access.mjs <email>                 inspect only\n" +
      "  node scripts/revoke-access.mjs <email> --revoke        clear the grant\n" +
      "  node scripts/revoke-access.mjs <email> --until <date>  set exact expiry\n" +
      "  node scripts/revoke-access.mjs <email> --trim <days>   subtract days\n\n" +
      "Note: grant-access.mjs overwrites rather than accumulates, so\n" +
      "granting 90 days twice gives 90 days from the second run — not 180.\n" +
      "Inspect before correcting.\n",
  );
  process.exit(0);
}

const target = args[0];

if (target.startsWith("--")) {
  console.error("First argument must be an email address (or --help).");
  process.exit(1);
}

const emails = target
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);

const invalid = emails.filter((email) => !email.includes("@"));
if (invalid.length > 0) {
  console.error("Not email addresses:", invalid.join(", "));
  process.exit(1);
}

/* Parse the mutually exclusive actions. */

const rest = args.slice(1);
const wantsRevoke = rest.includes("--revoke");

const untilIndex = rest.indexOf("--until");
const untilArg = untilIndex === -1 ? null : rest[untilIndex + 1];

const trimIndex = rest.indexOf("--trim");
const trimArg = trimIndex === -1 ? null : rest[trimIndex + 1];

const actions = [wantsRevoke, untilArg !== null, trimArg !== null].filter(
  Boolean,
).length;

if (actions > 1) {
  console.error("Pick one of --revoke, --until, --trim.");
  process.exit(1);
}

if (untilArg !== null && !/^\d{4}-\d{2}-\d{2}$/.test(untilArg ?? "")) {
  console.error("--until needs a date as YYYY-MM-DD.");
  process.exit(1);
}

const trimDays = trimArg === null ? null : Number(trimArg);
if (trimDays !== null && (!Number.isFinite(trimDays) || trimDays <= 0)) {
  console.error("--trim needs a positive number of days.");
  process.exit(1);
}

/* Inspect every account first, always. */

console.log(`\nCurrent state — ${emails.length} account(s):`);

const states = [];
for (const email of emails) {
  const state = await inspect(email);
  states.push(state);
  report(state);
}

if (actions === 0) {
  console.log(
    "\nRead-only. Add --revoke, --until <YYYY-MM-DD> or --trim <days> to change it.\n",
  );
  process.exit(0);
}

/* Apply. */

console.log("\nApplying:\n");

for (const state of states) {
  if (!state.ok) {
    console.log(`  SKIP  ${state.email.padEnd(34)} ${state.note}`);
    continue;
  }

  if (state.plan && state.status === "active") {
    console.log(
      `  WARN  ${state.email.padEnd(34)} has a PAID plan (${state.plan}) — ` +
        `comp change does not affect paid access`,
    );
  }

  if (wantsRevoke) {
    await clearGrant(state.uid, "revoked");
    console.log(`  OK    ${state.email.padEnd(34)} grant cleared`);
    continue;
  }

  if (untilArg !== null) {
    const iso = endOfDayISO(untilArg);
    if (new Date(iso) <= new Date()) {
      await clearGrant(state.uid, "revoked — corrected expiry already past");
      console.log(
        `  OK    ${state.email.padEnd(34)} ${untilArg} is in the past — grant cleared`,
      );
      continue;
    }
    await setGrantEnd(state.uid, iso, state.reason ?? undefined);
    console.log(
      `  OK    ${state.email.padEnd(34)} now expires ${untilArg} ` +
        `(${daysFromNow(iso)} days)`,
    );
    continue;
  }

  // --trim
  if (!state.comped) {
    console.log(`  SKIP  ${state.email.padEnd(34)} no grant to trim`);
    continue;
  }

  const trimmed = new Date(new Date(state.comped).getTime() - trimDays * DAY_MS);

  if (trimmed <= new Date()) {
    await clearGrant(state.uid, "revoked — trimmed below today");
    console.log(
      `  OK    ${state.email.padEnd(34)} trimming ${trimDays} days lands ` +
        `on ${dayStamp(trimmed.toISOString())} — grant cleared instead`,
    );
    continue;
  }

  await setGrantEnd(state.uid, trimmed.toISOString(), state.reason ?? undefined);
  console.log(
    `  OK    ${state.email.padEnd(34)} ${dayStamp(state.comped)} → ` +
      `${dayStamp(trimmed.toISOString())} (${daysFromNow(trimmed.toISOString())} days left)`,
  );
}

console.log("");
process.exit(0);
