// src/lib/analytics-server.ts
import { PostHog } from "posthog-node";

/**
 * ── SERVER-SIDE ANALYTICS ───────────────────────────────────────────
 * For events that GATE ACCESS or represent money.
 *
 * Two reasons these cannot be client events:
 *
 * 1. UNDERCOUNTING. Ad blockers stop `posthog-js` for a meaningful
 *    share of users. Losing 20% of pageviews is annoying; losing 20%
 *    of conversions makes the number that decides your pricing model
 *    wrong.
 *
 * 2. SPOOFING. A browser can fire `trial_converted` without paying.
 *    The same reasoning that puts entitlement checks on the server
 *    puts revenue events there.
 *
 * Renewals also arrive by webhook with no browser involved at all, so
 * client capture couldn't see them regardless.
 * ─────────────────────────────────────────────────────────────────────
 */

export type ServerAnalyticsEvent =
  | "reminder_sent"
  /**
   * LEGACY. Fired while the free trial existed; nothing mints it
   * since 27 October 2026. Kept in the union so historical PostHog
   * funnels built on it still resolve, and so that the drop in this
   * event has an explanation next to it rather than looking like
   * instrumentation that broke.
   */
  | "trial_started"
  /**
   * A new account reached the paid-first-week gate — the event that
   * replaced `trial_started` as the top of the monetisation funnel.
   *
   * Fired when the billing document is first written, which is on
   * first entitlement check after onboarding. `trial_converted` still
   * marks the other end, so the funnel is paywall_reached →
   * checkout_started → trial_converted and the middle step is the one
   * worth watching: under a free trial, drop-off happened at day
   * seven and was invisible; under this it happens in the first
   * minute and is a number.
   */
  | "paywall_reached"
  | "trial_converted"
  | "subscription_activated"
  | "subscription_renewed"
  | "subscription_payment_failed"
  | "subscription_payment_recovered"
  | "subscription_churned"
  // Voluntary cancellation through /billing/cancel. Distinct from
  // `subscription_churned`, which is involuntary — a payment that
  // failed its way out. Keeping them apart is the difference
  // between a product problem and a card problem.
  | "subscription_cancelled"
  // Email. `kind` carries which message, so one event covers all
  // seven rather than seven near-identical event names.
  | "email_sent"
  | "email_unsubscribed"
  // Fired when `isEntitled()` blocks a real request — expired trial,
  // lapsed subscription, or past-due grace period run out. `status` on
  // the event says which. There is deliberately no `trial_canceled`:
  // the trial is card-free (see subscription.ts), so nothing exists for
  // a user to cancel. A trial that doesn't convert simply expires —
  // visible as `trial_started` with no matching `trial_converted`
  // within 7 days, or explicitly as this event.
  | "entitlement_denied"
  // A trainer's 10% on a renewal, accrued. Fired only when the share
  // was actually recorded, so the count is of money owed and not of
  // renewals that happened to belong to a partner — most do not, and
  // one whose client has disconnected deliberately pays nothing.
  | "partner_renewal_share_accrued";

let client: PostHog | null = null;

/**
 * Lazily creates the client.
 *
 * `flushAt: 1` and `flushInterval: 0` mean every event is sent
 * immediately rather than batched. Batching is the right default for a
 * long-lived server, but route handlers on Cloud Run can be frozen or
 * torn down the moment a response is returned — a batched event would
 * simply be lost.
 */
function getClient(): PostHog | null {
  if (client) return client;

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!key || !host) return null;

  try {
    client = new PostHog(key, {
      host,
      flushAt: 1,
      flushInterval: 0,
    });
    return client;
  } catch (error) {
    console.error("[analytics-server] init failed:", error);
    return null;
  }
}

/** How long we will wait for a flush before giving up on the event. */
const FLUSH_TIMEOUT_MS = 2000;

/**
 * Records a server-side event against a user.
 *
 * `distinctId` must be the Firebase UID — the same identifier
 * `identifyUser` sends from the browser — or the person's client and
 * server events land on two separate profiles and no funnel spanning
 * both will ever complete.
 *
 * THE FLUSH IS BOUNDED. An earlier version awaited it unconditionally,
 * which put a third-party network call directly in the path of the
 * chat request — if PostHog was slow or unreachable, the coach hung
 * until the browser gave up, and the user saw "Failed to fetch".
 *
 * Analytics is never worth a broken feature. The event is still
 * flushed promptly in the normal case (Cloud Run can freeze an
 * instance the moment a response returns, so fire-and-forget alone
 * would lose events), but a stalled flush is abandoned after two
 * seconds rather than holding the request open.
 */
export async function trackServer(
  distinctId: string,
  event: ServerAnalyticsEvent,
  properties?: Record<string, string | number | boolean | null | undefined>,
): Promise<void> {
  const posthog = getClient();
  if (!posthog) return;

  try {
    posthog.capture({ distinctId, event, properties });

    await Promise.race([
      posthog.flush(),
      new Promise((resolve) => setTimeout(resolve, FLUSH_TIMEOUT_MS)),
    ]);
  } catch (error) {
    // Telemetry must never fail a request path.
    console.error("[analytics-server] capture failed:", event, error);
  }
}