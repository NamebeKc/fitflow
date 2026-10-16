// scripts/payout-run.mjs
/**
 * ── MONTHLY PARTNER PAYOUTS ─────────────────────────────────────────
 * Groups accrued bounties by partner, writes a payout record, marks
 * the events paid, and prints a CSV you can reconcile against the
 * transfers you actually send.
 *
 * DELIBERATELY A LOCAL SCRIPT, for the same reason as
 * grant-access.mjs: an endpoint that marks money owed is a permanent
 * attack surface, and nothing here needs to run unattended for ten
 * partners. Same service-account credentials the server uses.
 *
 * MARKING PAID IS NOT SENDING MONEY. This flips events to `paid` and
 * creates a `payouts/{id}` with status `pending`. You then make the
 * transfers by hand and record the reference:
 *
 *   node scripts/payout-run.mjs --dry-run      ← look first, always
 *   node scripts/payout-run.mjs
 *   node scripts/payout-run.mjs --settle <payoutId> <transferRef>
 *   node scripts/payout-run.mjs --ignore-minimum   ← pay small balances
 *
 * Run the dry run first. It is the only cheap moment to notice that a
 * partner's numbers look wrong.
 * ─────────────────────────────────────────────────────────────────────
 */

import { readFileSync } from "node:fs";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";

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

function db() {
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
  return getFirestore();
}

const money = (amount, currency) =>
  `${currency} ${Number(amount).toLocaleString()}`;

/* ── The run ──────────────────────────────────────────────────────── */

/*
 * ── THE PAYOUT FLOOR ────────────────────────────────────────────────
 * Mirrors PARTNER_PAYOUT_MINIMUM in src/lib/partner-terms.ts, which
 * is what /trainers publishes and what the partner dashboard shows.
 *
 * DUPLICATED HERE ON PURPOSE, and this is the one place in this
 * repository where a second copy of a number is the right call: these
 * scripts are plain .mjs run against a service-account key and cannot
 * import from the TypeScript app without a build step. The guard is
 * the env vars — set PARTNER_PAYOUT_MIN_NGN / _USD and both sides read
 * the same value. The literals below are the fallback, and they must
 * match partner-terms.ts.
 */
const PAYOUT_MINIMUM = {
  NGN: Number(process.env.PARTNER_PAYOUT_MIN_NGN) || 10000,
  USD: Number(process.env.PARTNER_PAYOUT_MIN_USD) || 50,
};

async function run({ dryRun, periodEnd, ignoreMinimum }) {
  const store = db();

  // Needs the composite index in firestore.indexes.json:
  // referralEvents — status ASC, convertedAt ASC.
  const snapshot = await store
    .collection("referralEvents")
    .where("status", "==", "accrued")
    .where("convertedAt", "<=", Timestamp.fromDate(periodEnd))
    .get();

  if (snapshot.empty) {
    console.log("Nothing accrued up to", periodEnd.toISOString().slice(0, 10));
    return;
  }

  const byPartner = new Map();
  for (const doc of snapshot.docs) {
    const slug = doc.get("partnerSlug");
    byPartner.set(slug, [...(byPartner.get(slug) ?? []), doc]);
  }

  console.log("\npartner,conversions,total,currency,earliest,latest");

  for (const [slug, events] of byPartner) {
    const total = events.reduce((sum, e) => sum + (e.get("amount") ?? 0), 0);
    const currency = events[0].get("currency");

    /*
     * THE GATE THAT REPLACED INVITE-ONLY.
     *
     * Partner signup used to be impossible by design: an open form
     * lets anyone mint a referral code and refer themselves. Signup
     * is now self-serve at /trainers, and this is where that rule
     * actually lives instead.
     *
     * A self-serve partner is active from their first second, so
     * their link counts and their bounties accrue — accrual is a
     * number in a document. Money only leaves here, and only for a
     * partner a human has approved with
     * `partner-add.mjs --slug <x> --approve`.
     *
     * Their events are NOT marked paid, so nothing is lost: approve
     * them and the next run picks the same events up. Invited
     * partners created before this flag existed have no
     * `payoutApproved` field, and `=== false` deliberately lets them
     * through — the migration is "approve the new ones", not "stop
     * paying the old ones".
     */
    const partner = await store.doc(`partners/${slug}`).get();
    if (partner.get("payoutApproved") === false) {
      console.error(
        `\n!! ${slug}: ${money(total, currency)} accrued over ` +
          `${events.length} conversion(s), NOT APPROVED FOR PAYOUT — skipped.\n` +
          `   Review, then: node scripts/partner-add.mjs --slug ${slug} --approve`,
      );
      continue;
    }

    // A partner's terms fix one currency, so a split here means data
    // has drifted — pay it by hand rather than summing nonsense.
    const mixed = events.some((e) => e.get("currency") !== currency);
    if (mixed) {
      console.error(`\n!! ${slug}: mixed currencies in one period — skipped.`);
      continue;
    }

    /*
     * BELOW THE FLOOR, IT ROLLS OVER.
     *
     * Every transfer costs roughly the same whatever it carries, so
     * sending one monthly conversion — ₦2,370, or $2.39 — can lose a
     * material fraction of itself in fees. The events are left
     * `accrued`, so nothing is forfeited and nothing is lost: the
     * balance simply appears in the next run, and the partner's
     * dashboard goes on showing it as owed.
     *
     * --ignore-minimum sends it anyway, for the partner who has
     * stopped referring and just wants their balance.
     */
    const floor = PAYOUT_MINIMUM[currency] ?? 0;
    if (!ignoreMinimum && total < floor) {
      console.error(
        `\n   ${slug}: ${money(total, currency)} is below the ` +
          `${money(floor, currency)} payout minimum — rolls over to the ` +
          `next run. (--ignore-minimum to send it now.)`,
      );
      continue;
    }

    const times = events
      .map((e) => e.get("convertedAt")?.toDate?.())
      .filter(Boolean)
      .sort((a, b) => a - b);
    const earliest = times[0]?.toISOString().slice(0, 10) ?? "";
    const latest = times[times.length - 1]?.toISOString().slice(0, 10) ?? "";

    console.log(
      `${slug},${events.length},${total},${currency},${earliest},${latest}`,
    );

    if (dryRun) continue;

    const periodStart = times[0] ?? periodEnd;
    const payoutRef = store.collection("payouts").doc();

    // Firestore caps a batch at 500 writes. Ten partners will never
    // approach it; the guard is here so a good month doesn't silently
    // truncate a payout.
    if (events.length + 1 > 500) {
      console.error(`!! ${slug}: ${events.length} events exceeds one batch.`);
      continue;
    }

    const batch = store.batch();
    batch.create(payoutRef, {
      partnerSlug: slug,
      periodStart: Timestamp.fromDate(periodStart),
      periodEnd: Timestamp.fromDate(periodEnd),
      eventIds: events.map((e) => e.id),
      totalAmount: total,
      currency,
      status: "pending",
      transferReference: null,
      sentAt: null,
      createdAt: Timestamp.now(),
    });
    for (const event of events) {
      batch.update(event.ref, { status: "paid", payoutId: payoutRef.id });
    }

    // Mirrors the total onto the partner so their dashboard can show
    // what is still OWED rather than what has ever been earned. Doing
    // it as a counter avoids querying referralEvents by partner and
    // status on every dashboard load, which would need its own
    // composite index — and it lands in the same batch as the events
    // it describes, so the two cannot disagree.
    batch.update(store.doc(`partners/${slug}`), {
      "counters.paidAmount": FieldValue.increment(total),
    });
    await batch.commit();

    console.log(`  → payout ${payoutRef.id} (${money(total, currency)})`);
  }

  if (dryRun) {
    console.log("\nDry run — nothing written.");
  }
}

/* ── Recording a transfer you've actually sent ────────────────────── */

async function settle(payoutId, transferReference) {
  const store = db();
  const ref = store.doc(`payouts/${payoutId}`);
  const snapshot = await ref.get();

  if (!snapshot.exists) {
    console.error("No such payout:", payoutId);
    process.exit(1);
  }
  if (snapshot.get("status") === "sent") {
    console.error("Already settled:", payoutId);
    process.exit(1);
  }

  await ref.update({
    status: "sent",
    transferReference,
    sentAt: Timestamp.now(),
  });

  console.log(
    `${payoutId} → sent (${money(
      snapshot.get("totalAmount"),
      snapshot.get("currency"),
    )}, ref ${transferReference})`,
  );
}

/* ── Entry ────────────────────────────────────────────────────────── */

const args = process.argv.slice(2);

if (args[0] === "--settle") {
  const [, payoutId, transferReference] = args;
  if (!payoutId || !transferReference) {
    console.error("Usage: node scripts/payout-run.mjs --settle <id> <ref>");
    process.exit(1);
  }
  await settle(payoutId, transferReference);
} else {
  await run({
    dryRun: args.includes("--dry-run"),
    ignoreMinimum: args.includes("--ignore-minimum"),
    periodEnd: new Date(),
  });
}
