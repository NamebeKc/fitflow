// scripts/org-add.mjs
/**
 * ── GYMS AND HEALTH PLANS ───────────────────────────────────────────
 * Creates an organisation and enrols the members it supplied, so that
 * those members can be ASKED whether to connect. It grants nothing on
 * its own: an enrolment is standing to ask, and the answer is the
 * member's.
 *
 * DELIBERATELY A LOCAL SCRIPT, like payout-run.mjs and
 * grant-access.mjs. An endpoint that enrols people is a permanent
 * attack surface — a forged enrolment is a consent prompt in front of
 * somebody who has no relationship with the organisation asking, and
 * most people tap yes on anything that looks official. Nothing needs
 * to run unattended for two gyms.
 *
 *   node scripts/org-add.mjs --id lekki-fitness --name "Lekki Fitness" --kind gym
 *   node scripts/org-add.mjs --id lekki-fitness --enrol members.csv
 *   node scripts/org-add.mjs --id lekki-fitness --open
 *   node scripts/org-add.mjs --id lekki-fitness --close
 *   node scripts/org-add.mjs --id lekki-fitness --list
 *
 * `--enrol` takes a file of one email per line (a CSV's first column
 * is fine). Emails that match no AdimFit account are reported and
 * skipped, not stored: holding a list of people who are not users, on
 * an organisation's say-so, is data we have no basis for.
 *
 * `--open` is the switch that lets prompts appear. An organisation is
 * created closed, so enrolling a member list never asks anybody
 * anything until a human turns it on.
 */

import { readFileSync } from "node:fs";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

/** Must match GRANT_KINDS in src/lib/data-grants.ts, minus "trainer". */
const ORG_KINDS = new Set(["gym", "hmo"]);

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
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[trimmed.slice(0, eq).trim()] = value;
  }
  return env;
}

function init() {
  if (getApps().length === 0) {
    const env = loadEnv();
    const projectId = env.FIREBASE_PROJECT_ID;
    const clientEmail = env.FIREBASE_CLIENT_EMAIL;
    const privateKey = env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!projectId || !clientEmail || !privateKey) {
      console.error("Missing Firebase Admin credentials in .env.local.");
      process.exit(1);
    }
    initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  }
}

function arg(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? null : (process.argv[index + 1] ?? "");
}

const id = (arg("--id") ?? "").trim().toLowerCase();
if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(id)) {
  console.error("--id must be a slug: lowercase letters, digits and hyphens.");
  process.exit(1);
}

init();
const db = getFirestore();
const ref = db.doc(`organisations/${id}`);

/* ── Create ──────────────────────────────────────────────────────── */

const name = arg("--name");
const kind = arg("--kind");

if (name !== null) {
  if (!ORG_KINDS.has(kind)) {
    console.error(`--kind must be one of: ${[...ORG_KINDS].join(", ")}`);
    process.exit(1);
  }
  await ref.set(
    {
      name: name.trim(),
      kind,
      // CREATED CLOSED. Enrolling a member list must never put a
      // consent prompt in front of anybody until a human has looked
      // at the organisation and opened it.
      coaching: { enabled: false, updatedAt: Timestamp.now() },
      status: "active",
      authUids: [],
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
    { merge: true },
  );
  console.log(`${id}: ${kind} "${name.trim()}" — created, closed to prompts.`);
  console.log(`Open it when ready:  node scripts/org-add.mjs --id ${id} --open`);
}

/* ── Open / close ────────────────────────────────────────────────── */

if (process.argv.includes("--open") || process.argv.includes("--close")) {
  const enabled = process.argv.includes("--open");
  await ref.set(
    { coaching: { enabled, updatedAt: Timestamp.now() }, updatedAt: Timestamp.now() },
    { merge: true },
  );
  console.log(
    `${id}: prompts ${enabled ? "OPEN" : "CLOSED"}.` +
      (enabled
        ? " Enrolled members will be asked once, on their dashboard."
        : " Existing connections are untouched — only the member can end those."),
  );
}

/* ── Enrol ───────────────────────────────────────────────────────── */

const enrolFile = arg("--enrol");
if (enrolFile) {
  const org = await ref.get();
  if (!org.exists) {
    console.error(`No such organisation: ${id}. Create it with --name first.`);
    process.exit(1);
  }
  const orgKind = org.get("kind");
  if (!ORG_KINDS.has(orgKind)) {
    console.error(`${id} has no valid kind on its document.`);
    process.exit(1);
  }

  const emails = readFileSync(enrolFile, "utf8")
    .split("\n")
    .map((line) => line.split(",")[0].trim().toLowerCase())
    .filter((line) => line.includes("@"));

  if (emails.length === 0) {
    console.error("No email addresses found in", enrolFile);
    process.exit(1);
  }

  let enrolled = 0;
  const missing = [];

  for (const email of emails) {
    let uid;
    try {
      uid = (await getAuth().getUserByEmail(email)).uid;
    } catch {
      // No account. NOT STORED — see the header. An organisation's
      // list is not a basis for holding records on non-users.
      missing.push(email);
      continue;
    }

    await db.doc(`orgEnrolments/${id}__${uid}`).set(
      {
        orgId: id,
        // Written here rather than read from the organisation at
        // prompt time, so an organisation cannot widen its own scope
        // later by editing its document.
        kind: orgKind,
        uid,
        status: "enrolled",
        enrolledAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      },
      { merge: true },
    );
    enrolled += 1;
  }

  console.log(`${id}: ${enrolled} enrolled, ${missing.length} with no account.`);
  if (missing.length > 0) {
    console.log("No AdimFit account (not stored):");
    for (const email of missing) console.log(`  ${email}`);
  }
  if (org.get("coaching.enabled") !== true) {
    console.log(
      `\nPrompts are CLOSED, so nobody has been asked yet. Open with:\n  node scripts/org-add.mjs --id ${id} --open`,
    );
  }
}

/* ── List ────────────────────────────────────────────────────────── */

if (process.argv.includes("--list")) {
  const org = await ref.get();
  if (!org.exists) {
    console.error(`No such organisation: ${id}.`);
    process.exit(1);
  }

  const [enrolments, grants] = await Promise.all([
    db.collection("orgEnrolments").where("orgId", "==", id).get(),
    db.collection("dataGrants").where("counterpartyId", "==", id).get(),
  ]);

  const byStatus = {};
  for (const doc of grants.docs) {
    const status = doc.get("status") ?? "unknown";
    byStatus[status] = (byStatus[status] ?? 0) + 1;
  }

  console.log(`${id} — ${org.get("name")} (${org.get("kind")})`);
  console.log(`  status:    ${org.get("status")}`);
  console.log(`  prompts:   ${org.get("coaching.enabled") === true ? "open" : "closed"}`);
  console.log(`  enrolled:  ${enrolments.size}`);
  console.log(`  granted:   ${byStatus.granted ?? 0}`);
  console.log(`  declined:  ${byStatus.declined ?? 0}`);
  console.log(`  revoked:   ${byStatus.revoked ?? 0}`);
  // No uids and no emails. This script prints counts for the same
  // reason the partner dashboard does: an organisation's operator
  // learning WHO declined is the thing consent has to prevent.
  console.log(`  unanswered: ${Math.max(0, enrolments.size - grants.size)}`);
}
