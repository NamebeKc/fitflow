// src/lib/partner-stats.ts
import type { DocumentSnapshot } from "firebase-admin/firestore";

import {
  PARTNER_PAYOUT_MINIMUM,
  RENEWAL_SHARE_PERCENT,
  SHARE_BAND_DISPLAY,
} from "@/lib/partner-terms";

/**
 * The only shape a partner ever sees.
 *
 * Built in one place because two routes serve it — the signed-in
 * dashboard and the older token link — and a partner reading two
 * different totals depending on how they arrived is a conversation
 * about whether we can count, not about their campaign.
 *
 * NOTHING HERE IDENTIFIES A CUSTOMER. No uid, no email, no per-signup
 * row, and never `viewToken` or `authUid`. The people who arrived
 * through a partner's link did not agree to be identified to that
 * partner, and a payout discussion only needs totals.
 */
export interface PartnerStats {
  name: string;
  status: string;
  /** Deduped link opens — see `app/r/[slug]/route.ts`. */
  views: number;
  signups: number;
  conversions: number;
  /** Signups per 100 views, or null before any views. */
  viewToSignup: number | null;
  /** Conversions per 100 signups, or null before any signups. */
  signupToPaid: number | null;
  /** Earned but not yet transferred. This is the number that matters. */
  amountDue: number;
  /** Lifetime earned, including what has already been paid out. */
  amountEarned: number;
  amountPaid: number;
  currency: string;
  /**
   * The flat bounty, for partners on the older hand-agreed terms.
   * Zero when the partner earns a percentage instead — read
   * `sharePercent` first and only fall back to this.
   */
  perConversion: number;
  /**
   * The share of each first payment, for partners on percentage
   * terms. Null for the flat-fee partners.
   *
   * BOTH FIELDS EXIST BECAUSE BOTH DEALS DO. Self-serve partners earn
   * a percentage so that an annual conversion is worth more than a
   * monthly one; the partners agreed by hand before that keep their
   * flat rate. A dashboard that knew only about `terms.amount` showed
   * every percentage partner "₦0 per subscriber", which is the kind
   * of number that ends a partnership on day one.
   */
  sharePercent: number | null;
  /**
   * The published range across sellable plans, e.g. "15–30%".
   *
   * A single percentage stopped being true when the rate started
   * depending on the plan: a dashboard saying "30%" to a partner
   * whose client took the annual plan at 20% is a dispute waiting to
   * happen. Derived in `partner-terms` from the rate table itself.
   */
  shareBand: string;
  /**
   * The balance a partner must reach before a transfer is sent.
   * Below it the money is still theirs and still counted in
   * `amountDue` — it rolls into the next run. Shown so that a
   * partner looking at a small balance understands why it has not
   * arrived, rather than concluding it never will.
   */
  payoutMinimum: number;
  /**
   * Renewals this partner has earned a share of.
   *
   * SEPARATE FROM `conversions` on purpose. A conversion is a client
   * won; a renewal is a client KEPT, and they are different pieces of
   * work paid at different rates. One combined number would hide the
   * only thing this metric is for — showing a trainer that the people
   * they coach are still here.
   */
  renewals: number;
  /** The share of each renewal, while the coaching connection is live. */
  renewalSharePercent: number;
  /**
   * Whether this partner has opted in to coaching their referrals.
   *
   * Drives the dashboard's Clients tab and, on the trainee's side,
   * whether the connection prompt is ever shown. Off until the trainer
   * turns it on — most partners share a link and are not coaches, and
   * their referred users must never be asked to share a training log
   * with someone who never offered to read it.
   */
  coachingEnabled: boolean;
  capTotal: number | null;
}

function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  // One decimal. A rate quoted to four places invites a conversation
  // about the fourth.
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function buildPartnerStats(
  snapshot: DocumentSnapshot,
  slug: string,
): PartnerStats {
  const counters = (snapshot.get("counters") ?? {}) as Record<string, number>;
  const terms = (snapshot.get("terms") ?? {}) as Record<string, unknown>;
  const cap = snapshot.get("cap") as { totalAmount?: number } | null;

  const views = counters.views ?? 0;
  const signups = counters.signups ?? 0;
  const conversions = counters.conversions ?? 0;
  const amountEarned = counters.accruedAmount ?? 0;
  const amountPaid = counters.paidAmount ?? 0;

  return {
    name: (snapshot.get("name") as string) ?? slug,
    status: (snapshot.get("status") as string) ?? "inactive",
    views,
    signups,
    conversions,
    viewToSignup: rate(signups, views),
    signupToPaid: rate(conversions, signups),
    // Clamped at zero: a manual correction to either counter must
    // never render as a negative amount owed, which reads as the
    // partner owing us money.
    amountDue: Math.max(0, amountEarned - amountPaid),
    amountEarned,
    amountPaid,
    currency: (terms.currency as string) ?? "NGN",
    perConversion: (terms.amount as number) ?? 0,
    sharePercent:
      typeof terms.percent === "number" && terms.percent > 0
        ? terms.percent
        : null,
    shareBand: SHARE_BAND_DISPLAY,
    payoutMinimum:
      PARTNER_PAYOUT_MINIMUM[
        ((terms.currency as string) === "USD" ? "USD" : "NGN")
      ],
    renewals: counters.renewals ?? 0,
    renewalSharePercent: RENEWAL_SHARE_PERCENT,
    coachingEnabled: snapshot.get("coaching.enabled") === true,
    capTotal: cap?.totalAmount ?? null,
  };
}
