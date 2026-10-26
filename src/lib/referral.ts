// src/lib/referral.ts
import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { getAdminDb } from "@/lib/firebase-admin";
import {
  PARTNER_QUALIFY_DAYS,
  RENEWAL_SHARE_PERCENT,
  shareOf,
  sharePercentFor,
  type PartnerCurrency,
} from "@/lib/partner-terms";
import { isCoachConnected } from "@/lib/coach-link-admin";
import type { PlanId } from "@/lib/plan-catalogue";

/**
 * ── THE AFFILIATE LEDGER ────────────────────────────────────────────
 * Records one bounty when a referred user starts paying. Every row
 * this writes is a payment obligation, so the guarantees matter more
 * than the feature.
 *
 * IDEMPOTENCY IS THE DOCUMENT ID, NOT THE LOGIC. The event lives at
 * `referralEvents/{partnerSlug}__{uid}`. A replayed Flutterwave
 * webhook, a double-tapped verify route, a resubscribe after churn —
 * each tries to create a key that already exists and is refused by the
 * database. No amount of concurrency produces a second bounty, because
 * preventing it never depended on us checking.
 *
 * READS BEFORE WRITES. Firestore rejects any transaction that reads
 * after it writes. All four gets happen before the first create.
 *
 * FAILING IS FREE, PAYING TWICE IS NOT. Every rejection path returns a
 * reason rather than throwing, so a caller can log it and move on. The
 * one thing this must never do is record a bounty it isn't sure about.
 * ─────────────────────────────────────────────────────────────────────
 */

export type ReferralResult =
  | {
      recorded: true;
      partnerSlug: string;
      cohort: string | null;
      amount: number;
      currency: string;
    }
  | {
      recorded: false;
      reason:
        | "no_attribution"
        | "expired"
        | "inactive"
        | "capped"
        | "currency_mismatch"
        | "duplicate"
        | "error";
    };

/**
 * ── THE WAITING ROOM ────────────────────────────────────────────────
 * Called from the billing verify route the moment a payment clears.
 * Writes an INTENT, not an accrual: `referralPending/{slug}__{uid}`,
 * eligible `PARTNER_QUALIFY_DAYS` later.
 *
 * WHY THE FACTS ARE FROZEN HERE RATHER THAN RE-READ AT SWEEP TIME.
 * The amount, the percentage and the plan are captured now, so a
 * trainer is paid the rate that was published on the day their client
 * subscribed. Re-deriving it thirty days later would let a rate
 * change silently reprice deals already done, which is the kind of
 * thing a partner notices once and never forgets.
 *
 * WHAT IS NOT FROZEN: whether the partner is still active, whether
 * the cap still has room, and whether the client is still subscribed.
 * Those are conditions of payment, and they are checked at sweep time.
 *
 * Idempotent on the document id, same as the ledger it feeds.
 */
export async function recordReferralPending(
  uid: string,
  txRef: string,
  charge: { amount: number; currency: string },
  planId: PlanId,
): Promise<{
  pending: boolean;
  reason?: string;
  /** Carried out so `trial_converted` can still name the partner. */
  partnerSlug: string | null;
  cohort: string | null;
}> {
  const db = getAdminDb();

  try {
    const attribution = await db.doc(`attributions/${uid}`).get();
    if (!attribution.exists) {
      return { pending: false, reason: "no_attribution", partnerSlug: null, cohort: null };
    }

    const slug: string | null = attribution.get("referralCode") ?? null;
    const cohort: string | null = attribution.get("cohort") ?? null;
    if (!slug) {
      return { pending: false, reason: "no_attribution", partnerSlug: null, cohort };
    }

    const expiresAt: Timestamp | null =
      attribution.get("attributionExpiresAt") ?? null;
    if (expiresAt && expiresAt.toMillis() < Date.now()) {
      return { pending: false, reason: "expired", partnerSlug: slug, cohort };
    }

    const eligibleAt = new Date(
      Date.now() + PARTNER_QUALIFY_DAYS * 24 * 60 * 60 * 1000,
    );

    await db.doc(`referralPending/${slug}__${uid}`).create({
      partnerSlug: slug,
      uid,
      txRef,
      planId,
      chargeAmount: charge.amount,
      chargeCurrency: charge.currency,
      // Frozen at purchase — see above.
      percent: sharePercentFor(planId),
      cohort,
      status: "waiting",
      eligibleAt: Timestamp.fromDate(eligibleAt),
      createdAt: Timestamp.now(),
      resolvedAt: null,
      reason: null,
    });

    return { pending: true, partnerSlug: slug, cohort };
  } catch {
    /*
     * Already pending, already accrued, or Firestore is unhappy.
     * Either way this must never fail the payment it accompanies: the
     * customer has paid, and a missing bounty is a support ticket
     * where a 500 would read to them as a failed transaction.
     */
    return {
      pending: false,
      reason: "duplicate_or_error",
      partnerSlug: null,
      cohort: null,
    };
  }
}

/**
 * Turn a qualified pending record into a bounty.
 *
 * Called by the sweep, not by the payment path. Everything about
 * whether the money is OWED is decided here; everything about how
 * MUCH of it was decided when the client paid.
 */
export async function recordReferralConversion(
  uid: string,
  txRef: string,
  charge: { amount: number; currency: string },
  frozenPercent?: number,
): Promise<ReferralResult> {
  const db = getAdminDb();

  try {
    return await db.runTransaction<ReferralResult>(async (tx) => {
      // ── Reads ─────────────────────────────────────────────────────
      const attribution = await tx.get(db.doc(`attributions/${uid}`));
      if (!attribution.exists) {
        return { recorded: false, reason: "no_attribution" };
      }

      const slug: string | null = attribution.get("referralCode") ?? null;
      if (!slug) return { recorded: false, reason: "no_attribution" };

      // The window is re-checked here rather than trusted from signup:
      // a partner's terms can change, and the browser record that
      // proposed it is not evidence.
      const expiresAt: Timestamp | null =
        attribution.get("attributionExpiresAt") ?? null;
      if (expiresAt && expiresAt.toMillis() < Date.now()) {
        return { recorded: false, reason: "expired" };
      }

      const partnerRef = db.doc(`partners/${slug}`);
      const partner = await tx.get(partnerRef);
      if (!partner.exists || partner.get("status") !== "active") {
        return { recorded: false, reason: "inactive" };
      }

      const eventRef = db.doc(`referralEvents/${slug}__${uid}`);
      const existing = await tx.get(eventRef);
      if (existing.exists) return { recorded: false, reason: "duplicate" };

      /*
       * TWO TERM SHAPES, AND THE PERCENTAGE ONE IS CURRENT.
       *
       * `terms.percent` is a share of what the client actually paid,
       * so an annual conversion is worth several times a monthly one
       * and the trainer has a reason to argue for the annual plan.
       * `terms.amount` is the older flat bounty, still live on
       * partners agreed by hand before the share existed. Their deal
       * does not change because ours did.
       */
      const currency: string = partner.get("terms.currency");
      /*
       * The rate published when the client paid beats the partner's
       * current terms, so changing the published rate never reprices
       * a deal already done.
       */
      const percent: number | undefined =
        frozenPercent ?? partner.get("terms.percent");
      const flat: number | undefined = partner.get("terms.amount");

      let amount: number;
      if (typeof percent === "number" && percent > 0) {
        /*
         * THE SHARE IS OF THE CHARGE, SO THE CURRENCIES MUST MATCH.
         * 30% of a $49.99 payment is not payable out of a naira
         * balance, and `counters.accruedAmount` is one number with
         * one currency. A partner whose terms say NGN referring a
         * client who paid USD therefore accrues nothing, and says so
         * in the log rather than silently banking a wrong figure.
         *
         * KNOWN GAP: a Nigerian trainer's diaspora client earns them
         * nothing today. Fixing it means per-currency counters and a
         * payout run grouped by (partner, currency) — real work, and
         * worth doing when the first partner actually hits it.
         */
        if (charge.currency !== currency) {
          console.error(
            "[referral] Charge currency does not match partner terms:",
            slug,
            charge.currency,
            currency,
          );
          return { recorded: false, reason: "currency_mismatch" };
        }
        // `shareOf` from partner-terms, NOT a second copy of the
        // arithmetic here. It rounds down to the currency's own unit
        // — whole naira, but cents for dollars — and the public page
        // quotes the same function. Two roundings that disagree is a
        // partner paid something other than the figure they were
        // shown when they signed up.
        amount = shareOf(charge.amount, currency as PartnerCurrency, percent);
        if (amount <= 0) {
          console.error("[referral] Share rounds to zero:", slug, charge);
          return { recorded: false, reason: "error" };
        }
      } else if (typeof flat === "number" && flat > 0) {
        amount = flat;
      } else {
        console.error("[referral] Partner has malformed terms:", slug);
        return { recorded: false, reason: "error" };
      }

      if (!currency) {
        console.error("[referral] Partner has no terms currency:", slug);
        return { recorded: false, reason: "error" };
      }

      // A cap denominated in one currency cannot bound spend in
      // another. Better to record nothing and be asked about it than
      // to accrue ₦2,500 against a $100 ceiling.
      const capCurrency: string | null = partner.get("cap.currency") ?? null;
      if (capCurrency && capCurrency !== currency) {
        console.error("[referral] Cap/terms currency mismatch:", slug);
        return { recorded: false, reason: "currency_mismatch" };
      }

      const accrued: number = partner.get("counters.accruedAmount") ?? 0;
      const cap: number =
        partner.get("cap.totalAmount") ?? Number.MAX_SAFE_INTEGER;

      // The cap is the whole exposure control. Checked inside the
      // transaction so two simultaneous conversions can't both squeeze
      // past the ceiling.
      if (accrued + amount > cap) return { recorded: false, reason: "capped" };

      const cohort: string | null = attribution.get("cohort") ?? null;

      // ── Writes ────────────────────────────────────────────────────
      tx.create(eventRef, {
        partnerSlug: slug,
        cohort,
        uid,
        txRef,
        amount,
        currency,
        // Kept so a payout query can be reconciled against what the
        // customer was actually charged, months later, without
        // joining back to Flutterwave.
        basis:
          typeof percent === "number" && percent > 0
            ? { kind: "percent", percent, chargeAmount: charge.amount }
            : { kind: "flat" },
        convertedAt: Timestamp.now(),
        payoutId: null,
        status: "accrued",
      });

      tx.update(partnerRef, {
        "counters.conversions": FieldValue.increment(1),
        "counters.accruedAmount": FieldValue.increment(amount),
      });

      return { recorded: true, partnerSlug: slug, cohort, amount, currency };
    });
  } catch (error) {
    // A ledger failure must not fail the payment it accompanies. The
    // customer has paid; sorting out a missing bounty is a support
    // task, whereas a 500 here would look like a failed transaction.
    console.error("[referral] Conversion record failed:", uid, error);
    return { recorded: false, reason: "error" };
  }
}


/**
 * ── THE RENEWAL SHARE ───────────────────────────────────────────────
 * 10% of every renewal, for as long as the trainer is still coaching
 * the client. Called from the billing webhook's renewing branch,
 * which is the only place renewals exist — the verify route sees the
 * first charge and nothing after it.
 *
 * ── IDEMPOTENT ON THE TRANSACTION, NOT THE PERIOD ───────────────────
 * The key is `referralRenewals/{slug}__{uid}__{txId}`, and the choice
 * of txId over a period date is the one thing here that is easy to
 * get wrong and expensive to get wrong.
 *
 * A period-based key looks natural — one renewal per billing period —
 * but the webhook has already advanced `currentPeriodEnd` by the time
 * this runs. A replayed webhook would therefore compute a DIFFERENT
 * period than the first delivery did, create a second key, and pay
 * twice. Flutterwave replays on any non-2xx, so that is not a remote
 * case. The transaction id is the same on every delivery of the same
 * event, which is exactly the property idempotency needs.
 *
 * ── THE COACHING CONDITION ──────────────────────────────────────────
 * Paid only while `coachLinks/{slug}__{uid}` is `connected`. The
 * trainee controls that record and can end it in one tap, which makes
 * them the referee of whether coaching is still happening. See
 * `RENEWAL_SHARE_PERCENT` for why that is the design rather than a
 * restriction.
 *
 * ── RETURNS A REASON, NEVER THROWS ──────────────────────────────────
 * Same contract as the rest of this file. The customer's renewal has
 * already succeeded; a ledger problem is a support task, and a throw
 * here would make Flutterwave retry a payment event that worked.
 */
export async function recordRenewalShare(
  uid: string,
  txId: string,
  charge: { amount: number; currency: string },
  planId: PlanId,
): Promise<
  | { recorded: true; partnerSlug: string; amount: number; currency: string }
  | {
      recorded: false;
      reason:
        | "no_attribution"
        | "not_coaching"
        | "inactive"
        | "capped"
        | "currency_mismatch"
        | "duplicate"
        | "error";
    }
> {
  const db = getAdminDb();

  try {
    const attribution = await db.doc(`attributions/${uid}`).get();
    const slug: string | null = attribution.exists
      ? ((attribution.get("referralCode") as string | null) ?? null)
      : null;
    if (!slug) return { recorded: false, reason: "no_attribution" };

    /*
     * THE ATTRIBUTION WINDOW IS NOT CHECKED HERE, and that is
     * deliberate rather than an omission. The 60-day window exists to
     * decide whether a SIGNUP belongs to a partner. This client
     * already converted through them and is still being coached by
     * them a year later; expiring the relationship because the
     * original click is old would be answering a different question.
     * The live condition below is the one that matters.
     */
    if (!(await isCoachConnected(slug, uid))) {
      return { recorded: false, reason: "not_coaching" };
    }

    return await db.runTransaction(async (tx) => {
      const partnerRef = db.doc(`partners/${slug}`);
      const partner = await tx.get(partnerRef);
      if (!partner.exists || partner.get("status") !== "active") {
        return { recorded: false as const, reason: "inactive" as const };
      }

      const eventRef = db.doc(`referralRenewals/${slug}__${uid}__${txId}`);
      const existing = await tx.get(eventRef);
      if (existing.exists) {
        return { recorded: false as const, reason: "duplicate" as const };
      }

      const currency: string = partner.get("terms.currency");
      if (!currency) {
        console.error("[referral] Partner has no terms currency:", slug);
        return { recorded: false as const, reason: "error" as const };
      }

      // Same constraint as the first-payment share: `accruedAmount` is
      // one number in one currency, so a share of a charge in another
      // is not payable out of it. See `recordReferralConversion`.
      if (charge.currency !== currency) {
        console.error(
          "[referral] Renewal currency does not match partner terms:",
          slug,
          charge.currency,
          currency,
        );
        return { recorded: false as const, reason: "currency_mismatch" as const };
      }

      // `shareOf`, not a second copy of the arithmetic — it rounds
      // down to the currency's own unit and the dashboard quotes the
      // same function.
      const amount = shareOf(
        charge.amount,
        currency as PartnerCurrency,
        RENEWAL_SHARE_PERCENT,
      );
      if (amount <= 0) {
        console.error("[referral] Renewal share rounds to zero:", slug, charge);
        return { recorded: false as const, reason: "error" as const };
      }

      const capCurrency: string | null = partner.get("cap.currency") ?? null;
      if (capCurrency && capCurrency !== currency) {
        console.error("[referral] Cap/terms currency mismatch:", slug);
        return { recorded: false as const, reason: "currency_mismatch" as const };
      }

      const accrued: number = partner.get("counters.accruedAmount") ?? 0;
      const cap: number =
        partner.get("cap.totalAmount") ?? Number.MAX_SAFE_INTEGER;
      if (accrued + amount > cap) {
        return { recorded: false as const, reason: "capped" as const };
      }

      tx.create(eventRef, {
        partnerSlug: slug,
        uid,
        txId,
        planId,
        amount,
        currency,
        basis: {
          kind: "renewal",
          percent: RENEWAL_SHARE_PERCENT,
          chargeAmount: charge.amount,
        },
        renewedAt: Timestamp.now(),
        payoutId: null,
        status: "accrued",
      });

      tx.update(partnerRef, {
        "counters.renewals": FieldValue.increment(1),
        "counters.accruedAmount": FieldValue.increment(amount),
      });

      return {
        recorded: true as const,
        partnerSlug: slug,
        amount,
        currency,
      };
    });
  } catch (error) {
    console.error("[referral] Renewal share failed:", uid, txId, error);
    return { recorded: false, reason: "error" };
  }
}
