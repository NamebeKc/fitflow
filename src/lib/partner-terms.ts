// src/lib/partner-terms.ts
import { PLANS, type PlanId } from "@/lib/plan-catalogue";

/**
 * ── THE PUBLISHED SELF-SERVE TERMS ──────────────────────────────────
 * What a trainer who signs up through /trainers is offered without
 * anyone negotiating it. These are PRINTED ON A PUBLIC PAGE and
 * written into every partner document created from it. Changing them
 * does not change a deal already struck: the ledger reads
 * `partners/{slug}.terms`, never this file, so existing partners keep
 * the rate they were shown.
 *
 * ── A SHARE OF THE PAYMENT, NOT A FLAT FEE ──────────────────────────
 * 30% of what the client actually pays, which makes the plan the
 * client chooses matter to the trainer:
 *
 *   monthly  ₦7,900  → ₦2,370
 *   yearly   ₦49,900 → ₦14,970
 *
 * A trainer who talks their client onto the annual plan earns more
 * than six times what the monthly conversion pays. That is the
 * incentive doing the work rather than a rule asking them to — and
 * annual subscribers are also the ones who are still here in month
 * three, so it points the channel at the customers worth having.
 *
 * ── ONE PAYMENT PER CLIENT, NOT A MONTHLY SHARE ─────────────────────
 * The single most important line in this file, because the first
 * draft of the marketing copy promised the opposite three times.
 * `recordReferralConversion` is called from `/api/billing/verify` —
 * the return from checkout, the FIRST charge — and the ledger event
 * is keyed `referralEvents/{slug}__{uid}`, so a second bounty for the
 * same client is refused by the database. There is no renewal hook.
 * On an annual plan the trainer earns 30% of year one, and nothing in
 * year two. Any copy promising "every month they stay" describes
 * software that does not exist.
 *
 * Overridable by env so a rate change needs no deploy — but the
 * public page reads this same constant, so an override nobody matches
 * on the page makes the page lie.
 */

export type PartnerCurrency = "NGN" | "USD";

export const PARTNER_SHARE_PERCENT = (() => {
  const raw = Number(process.env.PARTNER_SHARE_PERCENT);
  return Number.isFinite(raw) && raw > 0 && raw <= 100 ? raw : 30;
})();

/**
 * Smallest payable unit, by currency.
 *
 * NGN is whole naira: kobo has not circulated for years and no
 * transfer will carry one. USD is cents.
 */
const DECIMALS: Record<PartnerCurrency, number> = { NGN: 0, USD: 2 };

/**
 * What the share is worth on a given charge.
 *
 * ROUNDED DOWN TO THE CURRENCY'S OWN UNIT, which is the whole reason
 * this takes a currency. The first version floored to whole major
 * units for both, which is right for naira and wrong for dollars:
 *
 *   30% of $7.99  = $2.397  → floored to $2.00, losing 17% of the fee
 *   30% of $49.99 = $14.997 → floored to $14.00
 *   30% of $2.49  = $0.747  → floored to $0.00 — accrues NOTHING, and
 *                             `referral.ts` treats a zero share as an
 *                             error, so a weekly USD conversion would
 *                             have silently paid no one
 *
 * The `toFixed` before flooring is not decoration. 49.99 * 30 / 100
 * is 14.996999999999998 in binary floating point; multiplying by 100
 * and flooring directly can land a cent low on a value that is
 * exactly representable in decimal.
 *
 * Still DOWN rather than nearest: the figure printed on the public
 * page must never exceed what the ledger accrues, or the first
 * payout is a dispute.
 *
 * THE LEDGER IMPORTS THIS FUNCTION. `referral.ts` does not reproduce
 * the arithmetic — a second copy that rounds differently is a
 * partner being paid something other than what they were shown.
 */
export function shareOf(
  amount: number,
  currency: PartnerCurrency,
  percent = PARTNER_SHARE_PERCENT,
): number {
  const factor = 10 ** DECIMALS[currency];
  const raw = (amount * percent) / 100;
  return Math.floor(Number((raw * factor).toFixed(6))) / factor;
}

/** The worked example the public page shows, derived not typed. */
export function shareExample(planId: PlanId): {
  plan: string;
  price: string;
  earns: string;
} {
  const plan = PLANS[planId];
  const earned = shareOf(plan.amount, plan.currency);
  return {
    plan: plan.label,
    price: plan.display,
    earns:
      plan.currency === "NGN"
        ? `₦${earned.toLocaleString("en-NG")}`
        : `$${earned.toFixed(2)}`,
  };
}

/**
 * ── LIFETIME PAYS THE SAME 30%, CONFIRMED 16 OCTOBER 2026 ───────────
 * Recorded because the number is large enough that a future reader
 * will assume it is a bug: ₦149,000 × 30% = ₦44,700 to the trainer,
 * out of a single payment that never recurs.
 *
 * Nothing in the code excludes it — `shareOf` applies the percentage
 * to whatever was charged — so this comment is the decision, not the
 * mechanism. It was taken knowingly. Two consequences were on the
 * table when it was:
 *
 * 1. THE SHARE COSTS ABOUT A YEAR OF A LIFETIME USER'S RUNWAY. At the
 *    PRD's $2.00–2.50/month COGS estimate (₦3,100–3,875 at ₦1,550/$),
 *    ₦149,000 covers 38–48 months of serving that user. After the
 *    share it covers 27–34. Still years, and a lifetime user who
 *    stops opening the app costs nothing at all — but it is a real
 *    trade of margin for acquisition and it should be read as one.
 *
 * 2. THE INCENTIVE POINTS AT THE WRONG PLAN. A flat percentage pays a
 *    trainer 3× more for a lifetime sale (₦44,700) than an annual one
 *    (₦14,970), while AdimFit's own three-year revenue is LOWER on
 *    lifetime — ₦104,300 against ₦134,730 — and the gap widens every
 *    year after that. The channel's incentive and the company's
 *    interest diverge, and the trainer's is the stronger signal.
 *
 *    The lever if that shows up in the data is a per-interval
 *    percentage rather than one number, with lifetime lower. Until
 *    then the mitigation is editorial: /trainers leads on the annual
 *    figure and does not advertise the lifetime one.
 *
 * BOTH FIGURES ABOVE REST ON A STALE ESTIMATE. The $2.00–2.50 COGS
 * comes from PRD §6, written when the Nigerian price was ₦3,500/month;
 * it is now ₦7,900. `usageDaily` and `src/lib/ops/cost.ts` have been
 * recording real per-user AI cost since the ops dashboard shipped, and
 * that is the number to re-run this against. Most accounts never log a
 * workout, so the true average is probably well below the estimate —
 * which would make both consequences milder than stated here.
 *
 * ── THE PAYOUT FLOOR ────────────────────────────────────────────────
 * A balance is transferred only once it reaches this. Below it, the
 * money is still the partner's and still shown as owed — it simply
 * rolls into the next run rather than being sent.
 *
 * WHY A FLOOR AT ALL. Every transfer costs something, and the cost
 * does not scale with the amount. Sending a single monthly
 * conversion — ₦2,370, or $2.39 — can cost a meaningful fraction of
 * itself in fees, which is a payout that loses money for both sides:
 * we pay the fee, and the partner receives a number that makes the
 * programme look unserious.
 *
 * THE TWO NUMBERS ARE NOT A CONVERSION OF EACH OTHER, because the
 * rails are not comparable. A naira transfer over NIBSS is tens of
 * naira, so ₦10,000 keeps the fee under about half a percent and one
 * annual conversion (₦14,970) clears it outright. An international
 * dollar transfer costs several dollars however it is sent, so the
 * floor has to be far higher in proportion: $50 is roughly three
 * annual conversions.
 *
 * THESE ARE PUBLISHED ON /trainers AND SHOWN ON THE DASHBOARD. A
 * floor a partner discovers at payout time reads as a withheld
 * payment; one stated before they sign up is a term.
 *
 * NOT A FORFEIT. Nothing expires, nothing is kept. A partner who
 * stops referring below the floor can ask, and `payout-run.mjs
 * --ignore-minimum` sends it.
 */
export const PARTNER_PAYOUT_MINIMUM: Record<PartnerCurrency, number> = {
  NGN: (() => {
    const raw = Number(process.env.PARTNER_PAYOUT_MIN_NGN);
    return Number.isFinite(raw) && raw >= 0 ? raw : 10000;
  })(),
  USD: (() => {
    const raw = Number(process.env.PARTNER_PAYOUT_MIN_USD);
    return Number.isFinite(raw) && raw >= 0 ? raw : 50;
  })(),
};

export function formatPartnerMoney(
  amount: number,
  currency: PartnerCurrency,
): string {
  return currency === "NGN"
    ? `₦${Math.round(amount).toLocaleString("en-NG")}`
    : `$${amount.toFixed(2)}`;
}

/**
 * How long after a click a signup still counts as that partner's.
 *
 * 60 days, matching `partner-add.mjs`. Generous now and hard to
 * tighten later, which is the right way round at this stage: a
 * trainer who feels short-changed on attribution tells other
 * trainers.
 */
export const PARTNER_ATTRIBUTION_DAYS = 60;

/**
 * Slugs a partner may not take, because something already answers
 * there or will. `/r/<slug>` and `/p/<slug>` are the live namespaces;
 * the rest are top-level routes whose names would be confusing as a
 * referral code even where they do not technically collide.
 */
export const RESERVED_SLUGS = new Set([
  "api", "r", "p", "partners", "trainers", "pricing", "guides", "for",
  "research", "privacy", "terms", "ops", "today", "coach", "log",
  "profile", "progress", "billing", "admin", "support", "help",
  "about", "login", "signin", "signup", "account", "settings",
  "adimfit", "www", "app", "new", "null", "undefined",
]);
