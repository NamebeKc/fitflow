// src/app/api/referral/sweep/route.ts
import { NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";

import { getAdminDb } from "@/lib/firebase-admin";
import { getBilling } from "@/lib/billing-admin";
import { recordReferralConversion } from "@/lib/referral";
import { PARTNER_QUALIFY_DAYS } from "@/lib/partner-terms";

/**
 * ── THE QUALIFYING SWEEP ────────────────────────────────────────────
 * Turns `referralPending` rows into bounties once the client has been
 * subscribed for `PARTNER_QUALIFY_DAYS`, and writes off the ones that
 * did not last.
 *
 * WHY THE BOUNTY MOVED OFF THE CHECKOUT PATH. It used to accrue the
 * instant `/api/billing/verify` confirmed a payment, which meant:
 *
 *   - a client could subscribe, trigger the bounty, and refund inside
 *     the 7-day guarantee, with the obligation already on the books;
 *   - a chargeback cost us the subscription AND the bounty, which is
 *     the one fraud vector self-serve partner signup opened;
 *   - and we paid the same for a client who left in week one as for
 *     one who stayed, in a product where 60% of accounts never log a
 *     single workout.
 *
 * Thirty days is long enough to clear the refund window with room,
 * and short enough that a trainer is paid inside the month they
 * earned it.
 *
 * NOTHING IS LOST BY A FAILED SWEEP. A row left `waiting` is picked
 * up by the next run, and `referralEvents/{slug}__{uid}` is still the
 * idempotency key — a double run cannot pay twice.
 *
 * Attach to the existing scheduler:
 *
 *   gcloud scheduler jobs create http adimfit-referral-sweep \
 *     --location=europe-west1 --schedule='"20 9 * * *"' \
 *     --time-zone=Africa/Lagos \
 *     --uri=https://adimfit.com/api/referral/sweep --http-method=POST \
 *     --headers=x-cron-secret=SECRET --message-body='"{}"' \
 *     --attempt-deadline=300s
 *
 * Twenty past, after the metrics rollup, so a slow sweep cannot delay
 * the numbers that describe it.
 */

export const dynamic = "force-dynamic";

/** Bounded so one run cannot time out on a backlog. */
const MAX_PER_RUN = 200;

/**
 * Subscription states that count as "still a customer" at day 30.
 *
 * `past_due` is INCLUDED, deliberately. A failed card is a dunning
 * problem, not a churned client, and the retry usually succeeds — a
 * trainer should not lose a bounty because their client's bank
 * declined a renewal on the wrong Tuesday. If the account later
 * lapses for good, that is a clawback decision, not a reason to
 * withhold at day 30.
 *
 * `trialing` is excluded: a pending row only exists after a payment
 * cleared, so a trialing record at day 30 means the billing document
 * has been reset or healed, and that is worth a human looking.
 */
const QUALIFYING = new Set(["active", "past_due"]);

export async function POST(request: Request) {
  if (request.headers.get("x-cron-secret") !== process.env.PUSH_CRON_SECRET) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const db = getAdminDb();
  const now = Timestamp.now();

  let accrued = 0;
  let lapsed = 0;
  let skipped = 0;
  const failures: string[] = [];

  try {
    // Needs a composite index: referralPending — status ASC,
    // eligibleAt ASC. Declared in firestore.indexes.json.
    const due = await db
      .collection("referralPending")
      .where("status", "==", "waiting")
      .where("eligibleAt", "<=", now)
      .limit(MAX_PER_RUN)
      .get();

    for (const row of due.docs) {
      const uid: string = row.get("uid");
      const txRef: string = row.get("txRef");
      const percent: number | undefined = row.get("percent");
      const chargeAmount: number = row.get("chargeAmount");
      const chargeCurrency: string = row.get("chargeCurrency");

      try {
        const billing = await getBilling(uid);
        const status = billing?.status ?? "none";

        if (!QUALIFYING.has(status)) {
          await row.ref.update({
            status: "lapsed",
            reason: `subscription_${status}`,
            resolvedAt: now,
          });
          lapsed += 1;
          continue;
        }

        const result = await recordReferralConversion(
          uid,
          txRef,
          { amount: chargeAmount, currency: chargeCurrency },
          percent,
        );

        if (result.recorded) {
          await row.ref.update({
            status: "accrued",
            reason: null,
            resolvedAt: now,
          });
          accrued += 1;
          continue;
        }

        /*
         * A refusal that can never change — the partner is gone, the
         * window expired, the cap is full — is resolved rather than
         * retried forever. `error` is left `waiting` on purpose: it is
         * the only reason that might be transient.
         */
        if (result.reason === "error") {
          skipped += 1;
        } else {
          await row.ref.update({
            status: "lapsed",
            reason: result.reason,
            resolvedAt: now,
          });
          lapsed += 1;
        }
      } catch (error) {
        console.error("[referral/sweep] Row failed:", row.id, error);
        failures.push(row.id);
      }
    }
  } catch (error) {
    console.error("[referral/sweep] Query failed:", error);
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  return NextResponse.json({
    qualifyDays: PARTNER_QUALIFY_DAYS,
    accrued,
    lapsed,
    skipped,
    failures: failures.length,
  });
}
