// src/lib/ops/metrics.ts
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { getFoundingStatus } from "@/lib/billing-admin";
import { PLANS, isLifetimePlan, type PlanId } from "@/lib/subscription";
import { cacheHitRate, type Rates, type TokenUsage } from "@/lib/ops/cost";
import type { PostHogData } from "@/lib/ops/posthog";

/**
 * ── ONE DAY, MEASURED ───────────────────────────────────────────────
 * Everything the business looks like on a given date, in one object.
 *
 * TWO KINDS OF NUMBER, KEPT APART. A STOCK is a count of how things
 * stand right now — active subscribers, MRR, founding seats left. A
 * FLOW is what happened on one day — signups, workouts logged, emails
 * sent, money spent on inference. Mixing them is how a dashboard ends
 * up claiming "12 subscribers today" when it means "12 in total", and
 * the two trend in completely different ways.
 *
 * SNAPSHOTS ARE WRITTEN, NOT DERIVED. Firestore cannot answer "how
 * many active subscribers were there three Tuesdays ago" — the
 * documents only hold the present. A stock series exists only if
 * something wrote it down each day, which is what the rollup job is
 * for. Miss a day and that day is gone for good; this is why the
 * rollup runs on the same scheduler as the email job rather than
 * being computed on demand.
 *
 * COST IN BOTH CURRENCIES. Revenue is mostly naira, inference is
 * billed in dollars, and a margin computed across two currencies at a
 * floating rate is a number nobody can reconcile twice. `usdToNgn()`
 * is a deliberate constant for exactly that reason.
 * ─────────────────────────────────────────────────────────────────────
 */

export interface PartnerRow {
  slug: string;
  name: string;
  status: string;
  views: number;
  signups: number;
  conversions: number;
  amountEarned: number;
  amountDue: number;
  currency: string;
}

export interface DailySnapshot {
  date: string;
  computedAt: string;

  /** Stocks — how things stand. */
  stock: {
    accounts: number;
    onboarded: number;
    byStatus: Record<string, number>;
    entitled: number;
    mrrNgn: number;
    mrrUsd: number;
    /** Cumulative one-off (lifetime) revenue, never part of MRR. */
    lifetimeNgn: number;
    lifetimeUsd: number;
    planMix: Record<string, number>;
    foundingClaimed: number;
    foundingRemaining: number;

    /**
     * ── THE COHORT BLOCK ────────────────────────────────────────────
     * Cumulative, not daily, which is why it lives in `stock`. These
     * were produced by `scripts/state-of-play.mjs` on 16 October and
     * promoted here because a number nobody can see is a number
     * nobody reads — the whole referral-rate argument turned on COGS
     * that had been measurable for days and never looked at.
     *
     * TRIAL-TO-PAID IS THE ONE TO WATCH. The GTM plan set 12% as the
     * line below which "the problem is the product's value, not the
     * funnel". The first real read was 2.5%.
     */
    trialsStarted: number;
    everPaid: number;
    /** Percent, one decimal. Null before any trial exists. */
    trialToPaid: number | null;
    everLogged: number;
    /** Percent of accounts that have ever logged a workout. */
    everLoggedRate: number | null;
    activeLoggers7: number;
    activeLoggers30: number;
    totalWorkouts: number;

    /**
     * ── MEASURED COGS ───────────────────────────────────────────────
     * What inference actually cost over the trailing 30 days, as
     * recorded by `recordAiUsage`. This replaces the PRD's
     * $2.00–2.50/user estimate, which predated the move from ₦3,500
     * to ₦7,900 a month and was wrong by more than an order of
     * magnitude in the direction that made the business look worse.
     *
     * `aiCostDays` is reported because the instrumentation is recent
     * and a part-month divided by thirty understates cost — the
     * direction that makes a referral share look affordable when it
     * is not. Read the rate, not the total, until this reaches 30.
     */
    aiCost30dUsd: number;
    aiCostDays: number;
    aiCostPerActiveUsd: number | null;
    aiCostPerAccountUsd: number | null;
  };

  /** Flows — what happened on `date`. */
  flow: {
    signups: number;
    onboarded: number;
    conversions: number;
    workoutsLogged: number;
    activeLoggers: number;
    emailsByKind: Record<string, number>;
    emailsFailed: number;
    aiRequests: number;
    aiCostUsd: number;
    aiCacheHitRate: number | null;
  };

  partners: PartnerRow[];
}

/**
 * ── THE WHOLE /ops RESPONSE, IN ONE PLACE ───────────────────────────
 * Moved here from the summary route so that the route, the dashboard
 * and this module cannot disagree about it.
 *
 * They did. `OpsDashboard.tsx` carried its own hand-written copy of
 * both this and `DailySnapshot`, and the fetch result was cast onto
 * it — so TypeScript checked the dashboard against the dashboard's
 * own belief rather than against what the server sends. Adding a
 * field to the real snapshot compiled fine on the server and failed
 * on a line that merely read it.
 *
 * That is the third copied contract found in this codebase this
 * week: a hex in the share card, PartnerStats on the token
 * dashboard, and now this. The shape is always the same — a second
 * declaration of something, in a place where nothing compares the
 * two. `as SomeType` on a fetch result is the most common way to
 * build one.
 */
export interface OpsSummary {
  today: DailySnapshot;
  history: DailySnapshot[];
  posthog: PostHogData | null;
  meta: {
    days: number;
    missingSnapshots: string[];
    usdNgn: number;
    aiRates: Rates;
    generatedAt: string;
  };
}

/** Billing periods per month, for normalising to MRR. */
const PERIODS_PER_MONTH: Record<string, number> = {
  weekly: 52 / 12,
  monthly: 1,
  quarterly: 1 / 3,
  yearly: 1 / 12,
  lifetime: 0,
};

const dayBounds = (date: string) => ({
  from: `${date}T00:00:00.000Z`,
  to: `${date}T23:59:59.999Z`,
});

/** Statuses that mean the person currently has access. */
const ENTITLED = new Set(["active", "trialing", "comped"]);

export async function computeSnapshot(date: string): Promise<DailySnapshot> {
  const db = getAdminDb();
  const { from, to } = dayBounds(date);

  const [
    accountsResult,
    onboardedTotal,
    onboardedToday,
    billing,
    workouts,
    allWorkouts,
    usage30,
    emails,
    usageDoc,
    partnersSnap,
    founding,
  ] = await Promise.all([
    listAccounts(date),
    db.collection("users").count().get(),
    db
      .collection("users")
      .where("createdAt", ">=", from)
      .where("createdAt", "<=", to)
      .count()
      .get(),
    db.collectionGroup("billing").get(),
    db.collectionGroup("workouts").where("date", "==", date).get(),
    /*
     * Every workout ever, for the cumulative cohort figures.
     * `.select("date")` keeps it to one field per document rather
     * than the whole entry — at 124 workouts the difference is
     * nothing, and at 50,000 it is the difference between a daily
     * job and a daily incident. Uses the same COLLECTION_GROUP
     * index on `date` the daily query does.
     */
    db.collectionGroup("workouts").select("date").get(),
    // Trailing 30 days of recorded inference cost.
    Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        db.collection("usageDaily").doc(shiftDate(date, i)).get(),
      ),
    ),
    db
      .collection("emailLog")
      .where("claimedAt", ">=", from)
      .where("claimedAt", "<=", to)
      .get(),
    db.collection("usageDaily").doc(date).get(),
    db.collection("partners").get(),
    getFoundingStatus(),
  ]);

  // ── Billing: stocks and one flow ──────────────────────────────────
  const byStatus: Record<string, number> = {};
  const planMix: Record<string, number> = {};
  let mrrNgn = 0;
  let mrrUsd = 0;
  let lifetimeNgn = 0;
  let lifetimeUsd = 0;
  let entitled = 0;
  let conversions = 0;
  let trialsStarted = 0;
  let everPaid = 0;

  for (const doc of billing.docs) {
    const status = (doc.get("status") as string | undefined) ?? "unknown";
    byStatus[status] = (byStatus[status] ?? 0) + 1;
    if (ENTITLED.has(status)) entitled += 1;

    /*
     * A BILLING DOCUMENT IS A STARTED TRIAL. `getOrCreateBilling`
     * creates one, with the clock running, the first time anything
     * reads for an account — so the count of these documents is the
     * trial denominator.
     *
     * This matters because PostHog cannot answer it: the
     * `trial_started` event never fires, so every funnel built on it
     * reads as a 100% drop (PMF assessment §2.2). Firestore has the
     * answer and always did.
     */
    trialsStarted += 1;

    const lastPaymentAt = doc.get("lastPaymentAt") as string | undefined;

    /*
     * `lastPaymentAt` is the only field that means money arrived, and
     * its own definition in subscription.ts says exactly that. Status
     * cannot stand in for it: `cancelled` covers both a churned payer
     * and a trial that simply lapsed, and counting those together
     * would flatter the conversion rate with people who never paid.
     */
    if (lastPaymentAt) everPaid += 1;

    if (lastPaymentAt && lastPaymentAt >= from && lastPaymentAt <= to) {
      conversions += 1;
    }

    const planId = doc.get("plan") as PlanId | undefined;
    if (!planId) continue;
    planMix[planId] = (planMix[planId] ?? 0) + 1;

    // MRR counts money that recurs, from people who are paying. A
    // trialing user contributes nothing, a cancelled one stops, and a
    // lifetime purchase is not a monthly anything — counting it as
    // 1/12th of a year would invent a renewal that will never happen.
    if (status !== "active") continue;
    const plan = PLANS[planId];
    if (!plan) continue;

    if (isLifetimePlan(planId)) {
      if (plan.currency === "NGN") lifetimeNgn += plan.amount;
      else lifetimeUsd += plan.amount;
      continue;
    }

    const perMonth = PERIODS_PER_MONTH[plan.interval] ?? 0;
    const monthly = plan.amount * perMonth;
    if (plan.currency === "NGN") mrrNgn += monthly;
    else mrrUsd += monthly;
  }

  // ── Logging: how many sessions, and by how many people ────────────
  const loggers = new Set<string>();
  for (const doc of workouts.docs) {
    const uid = doc.ref.parent.parent?.id;
    if (uid) loggers.add(uid);
  }

  // ── Cohort: who has ever logged, and who logged lately ────────────
  const cutoff7 = shiftDate(date, 7);
  const cutoff30 = shiftDate(date, 30);
  const everLoggedUids = new Set<string>();
  const loggers7 = new Set<string>();
  const loggers30 = new Set<string>();
  for (const doc of allWorkouts.docs) {
    const uid = doc.ref.parent.parent?.id;
    if (!uid) continue;
    everLoggedUids.add(uid);
    const when = doc.get("date") as string | undefined;
    if (typeof when !== "string" || when > date) continue;
    if (when >= cutoff7) loggers7.add(uid);
    if (when >= cutoff30) loggers30.add(uid);
  }

  // ── Measured inference cost over the trailing 30 days ─────────────
  let aiCost30dUsd = 0;
  let aiCostDays = 0;
  for (const doc of usage30) {
    if (!doc.exists) continue;
    aiCostDays += 1;
    aiCost30dUsd += (doc.get("costUsd") as number | undefined) ?? 0;
  }
  /*
   * Projected from the days we HAVE, not divided by thirty. With two
   * days of data, dividing by thirty reports a fifteenth of the real
   * rate — and understating COGS is the direction that makes a
   * referral share look affordable when it is not.
   */
  const aiCostMonthly =
    aiCostDays > 0 ? (aiCost30dUsd / aiCostDays) * 30 : 0;

  // ── Email: what went out, and what failed ─────────────────────────
  const emailsByKind: Record<string, number> = {};
  let emailsFailed = 0;
  for (const doc of emails.docs) {
    const kind = (doc.get("kind") as string | undefined) ?? "unknown";
    emailsByKind[kind] = (emailsByKind[kind] ?? 0) + 1;
    if (doc.get("sent") === false) emailsFailed += 1;
  }

  // ── Inference ─────────────────────────────────────────────────────
  const usage: TokenUsage = {
    inputTokens: (usageDoc.get("inputTokens") as number | undefined) ?? 0,
    cacheWriteTokens:
      (usageDoc.get("cacheWriteTokens") as number | undefined) ?? 0,
    cacheReadTokens:
      (usageDoc.get("cacheReadTokens") as number | undefined) ?? 0,
    outputTokens: (usageDoc.get("outputTokens") as number | undefined) ?? 0,
  };

  const partners: PartnerRow[] = partnersSnap.docs
    .map((doc) => {
      const counters = (doc.get("counters") ?? {}) as Record<string, number>;
      const earned = counters.accruedAmount ?? 0;
      const paid = counters.paidAmount ?? 0;
      return {
        slug: doc.id,
        name: (doc.get("name") as string | undefined) ?? doc.id,
        status: (doc.get("status") as string | undefined) ?? "unknown",
        views: counters.views ?? 0,
        signups: counters.signups ?? 0,
        conversions: counters.conversions ?? 0,
        amountEarned: earned,
        amountDue: Math.max(0, earned - paid),
        currency: (doc.get("terms.currency") as string | undefined) ?? "NGN",
      };
    })
    .sort((a, b) => b.conversions - a.conversions || b.views - a.views);

  return {
    date,
    computedAt: new Date().toISOString(),
    stock: {
      accounts: accountsResult.total,
      onboarded: onboardedTotal.data().count,
      byStatus,
      entitled,
      mrrNgn: Math.round(mrrNgn),
      mrrUsd: Math.round(mrrUsd * 100) / 100,
      lifetimeNgn,
      lifetimeUsd,
      planMix,
      foundingClaimed: founding.claimed,
      foundingRemaining: founding.remaining,

      trialsStarted,
      everPaid,
      trialToPaid: rate(everPaid, trialsStarted),
      everLogged: everLoggedUids.size,
      everLoggedRate: rate(everLoggedUids.size, accountsResult.total),
      activeLoggers7: loggers7.size,
      activeLoggers30: loggers30.size,
      totalWorkouts: allWorkouts.size,

      aiCost30dUsd: Math.round(aiCost30dUsd * 1e6) / 1e6,
      aiCostDays,
      aiCostPerActiveUsd:
        loggers30.size > 0
          ? Math.round((aiCostMonthly / loggers30.size) * 1e4) / 1e4
          : null,
      aiCostPerAccountUsd:
        accountsResult.total > 0
          ? Math.round((aiCostMonthly / accountsResult.total) * 1e4) / 1e4
          : null,
    },
    flow: {
      signups: accountsResult.createdOnDate,
      onboarded: onboardedToday.data().count,
      conversions,
      workoutsLogged: workouts.size,
      activeLoggers: loggers.size,
      emailsByKind,
      emailsFailed,
      aiRequests: (usageDoc.get("requests") as number | undefined) ?? 0,
      aiCostUsd:
        Math.round(((usageDoc.get("costUsd") as number | undefined) ?? 0) * 1e6) /
        1e6,
      aiCacheHitRate: cacheHitRate(usage),
    },
    partners,
  };
}

/**
 * Account totals from Firebase Auth.
 *
 * SIGNUP IS NOT ONBOARDING, and the gap between the two is one of the
 * more useful numbers here: an auth record exists the moment someone
 * finishes Google sign-in, while `users/{uid}` only exists once they
 * complete the wizard. A widening gap is an onboarding problem, and
 * nothing else in the product would show it.
 *
 * Auth has no date query, so this pages through. Capped, because an
 * unbounded loop in a daily job is how a cron turns into an outage —
 * at the current size it is one page, and the cap is reported rather
 * than silently truncating the number.
 */
/** `date` shifted back `days`, as yyyy-mm-dd. */
function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/** Percent to one decimal, null when there is nothing to divide by. */
function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

const MAX_ACCOUNT_PAGES = 10;

async function listAccounts(
  date: string,
): Promise<{ total: number; createdOnDate: number; capped: boolean }> {
  const auth = getAdminAuth();
  let total = 0;
  let createdOnDate = 0;
  let pageToken: string | undefined;
  let pages = 0;

  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const user of page.users) {
      total += 1;
      const created = user.metadata.creationTime;
      if (created && new Date(created).toISOString().slice(0, 10) === date) {
        createdOnDate += 1;
      }
    }
    pageToken = page.pageToken;
    pages += 1;
  } while (pageToken && pages < MAX_ACCOUNT_PAGES);

  return { total, createdOnDate, capped: Boolean(pageToken) };
}
