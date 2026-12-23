// src/lib/analytics.ts
import posthog from "posthog-js";

import { ttqTrack, type TikTokEvent, type TikTokProperties } from "@/lib/tiktok";

/**
 * ── ANALYTICS ───────────────────────────────────────────────────────
 * Event names follow `object_verb_past-tense`, snake_case, matching the
 * funnel architecture document so PostHog funnels can be built from it
 * directly rather than translated.
 *
 * Two rules that shape everything here:
 *
 * 1. NOTHING PERSONAL IS SENT. No names, emails, message content, or
 *    workout notes. Properties are counts, categories, and booleans —
 *    enough to answer product questions, not enough to reconstruct a
 *    person.
 *
 * 2. ANALYTICS NEVER BREAKS THE PRODUCT. Every call is wrapped; a
 *    blocked script or bad key degrades to nothing.
 *
 * Anything that GATES ACCESS — payment success, churn, entitlement —
 * is emitted server-side from `analytics-server.ts`. Client capture of
 * those would undercount behind ad blockers and be trivially spoofable.
 * ─────────────────────────────────────────────────────────────────────
 */

/** Every event the client can emit. Adding one here is the only way. */
export type AnalyticsEvent =
  // ── Acquisition ──────────────────────────────────────────────────
  | "landing_page_viewed"
  | "auth_mode_switched"
  | "signup_started"
  | "signup_completed"
  | "signin_completed"
  | "password_reset_requested"
  // ── Onboarding ───────────────────────────────────────────────────
  | "onboarding_step_viewed"
  | "onboarding_step_completed"
  | "onboarding_skipped_setup"
  | "onboarding_completed"
  /**
   * The blueprint screen — the receipt that names the four answers
   * back before anybody is asked for money.
   *
   * Worth its own event because it is the last free screen. Under the
   * old free trial the drop-off that mattered happened on day seven
   * and was invisible; with a paid first week it happens between this
   * screen and the paywall, which makes the gap between
   * `onboarding_blueprint_viewed` and `paywall_reached` the single
   * most informative number in the funnel.
   */
  /**
   * The recap screen that names three of their answers back, which
   * sits between the facts and the blueprint. Separated from the
   * blueprint event because it is the screen the whole conversation
   * is built to earn — if people drop here, the answers did not feel
   * worth giving and no amount of loading animation fixes that.
   */
  | "onboarding_climax_viewed"
  | "onboarding_blueprint_viewed"
  // ── Coach ────────────────────────────────────────────────────────
  | "coach_first_message_sent"
  | "coach_message_sent"
  | "coach_quick_action_used"
  | "plan_prescribed"
  | "plan_logged_one_tap"
  | "exercise_video_opened"
  | "conversation_cleared"
  | "rest_timer_started"
  | "session_timer_started"
  | "session_timer_stopped"
  | "screen_wake_lock_toggled"
  // ── Workout tab ──────────────────────────────────────────────────
  | "workout_tab_switched"
  | "workout_day_selected"
  | "plan_builder_opened"
  | "plan_builder_submitted"
  | "plan_builder_previewed"
  | "plan_builder_declined"
  | "session_started"
  | "session_resumed"
  | "session_set_completed"
  | "session_discarded"
  // ── Logging ──────────────────────────────────────────────────────
  | "workout_log_started"
  | "workout_log_completed"
  | "workout_log_deleted"
  | "workout_first_logged"
  | "workout_shared"
  | "share_dialog_opened"
  | "share_photo_attached"
  | "share_photo_removed"
  // ── Habit & retention ────────────────────────────────────────────
  | "streak_week_reached"
  | "dashboard_viewed"
  | "tab_guide_dismissed"
  | "tab_guide_used"
  | "progress_viewed"
  | "weigh_in_opened"
  | "measurement_logged"
  | "profile_edited"
  | "baseline_activity_prompted"
  | "baseline_activity_answered"
  | "baseline_activity_dismissed"
  | "account_deleted"
  // ── PWA ──────────────────────────────────────────────────────────
  | "pwa_install_prompt_shown"
  | "pwa_installed"
  | "pwa_install_dismissed"
  // ── Monetization (client half — see analytics-server for the rest) ─
  | "paywall_shown"
  | "paywall_step_viewed"
  | "checkout_started"
  | "checkout_abandoned"
  | "cancel_page_viewed"
  | "subscription_cancel_confirmed"
  | "subscription_cancel_abandoned"
  // ── Referral, Phase 4 (Channel A test) ───────────────────────────
  | "referral_link_clicked"

  | "pricing_currency_switched"

  | "partner_apply_started"
  | "partner_apply_completed"
  // ── Health plans ─────────────────────────────────────────────────
  //
  // `started` fires on the FIRST ANSWER, not on mount. Fired on
  // mount it would count everyone who scrolled past the form, which
  // makes completion look catastrophic and measures scroll depth
  // rather than the thing that can be changed.
  //
  // No property on any of these carries a name, an address or an
  // organisation. The qualifying answers are categories — lives
  // band, driver, timeline — and they are the only reason to send
  // an event at all: the useful question is which bands abandon.
  | "hmo_enquiry_started"
  | "hmo_enquiry_step_completed"
  | "hmo_enquiry_completed"
  // ── Consent grants ───────────────────────────────────────────────
  //
  // The funnel that matters is prompted → given, because the whole
  // feature rests on people agreeing to be seen. A low grant rate is
  // not a conversion problem to optimise away: it is the answer to
  // whether this should exist at all, and `kind` on the event is what
  // lets a trainer's rate be read separately from a health plan's —
  // they are different questions and will have different answers.
  //
  // The decline is its own event rather than inferred from an
  // absence, so that answer is legible. The revoke is too: somebody
  // who connects and then withdraws a week later is the strongest
  // signal available that the disclosure was wider than they expected,
  // and it must not be invisible.
  //
  // NO PROPERTY ON ANY OF THESE CARRIES WHAT WAS DISCLOSED. `kind`
  // and the counterparty id only. PostHog is a third-party processor
  // and a consent event is not a reason to send it anything new.
  | "grant_prompted"
  | "grant_given"
  | "grant_declined"
  | "grant_revoked"
  // A session a human trainer set, logged by the client. Distinct
  // from `plan_logged_one_tap`, which is the AI's prescription — the
  // comparison between the two is the evidence for whether a human
  // in the loop actually changes logging behaviour.
  | "assignment_logged"
  // ── Reminders ────────────────────────────────────────────────────
  | "reminder_prompt_shown"
  | "reminder_prompt_dismissed"
  | "push_permission_requested"
  | "push_permission_granted"
  | "push_permission_denied"
  | "reminders_disabled"
  // ── Email ────────────────────────────────────────────────────
  //
  // Fired from the Profile card only. The one-click unsubscribe is
  // its server-side twin, `email_unsubscribed`, and the two are kept
  // separate on purpose: a toggle flipped inside the app and a link
  // tapped in Gmail are different signals about the same message.
  | "email_preferences_changed"
  // ── Not yet built — declared so funnels can be pre-built ─────────
  //
  // `strava_connect_started` / `strava_connected` were removed on
  // 25 Sep 2026. Strava's API Policy (effective 1 June 2026) §5.3
  // prohibits use of Strava data "in connection with the development,
  // training, evaluation, or operation of any AI Application",
  // explicitly naming retrieval-augmented generation and ingestion
  // into a context window — which is exactly how the coach reads
  // training history. §5.4 separately forbids combining Strava data
  // with other customer data. Neither is waivable, so the integration
  // is not blocked on effort; it is unavailable. See
  // `claude/adimfit-hmo-evidence-brief.md` for what replaces it.
  | "reminder_opened"
  | "weekly_summary_viewed";

type EventProperties = Record<
  string,
  string | number | boolean | null | undefined
>;

let ready = false;

export function analyticsReady(): boolean {
  return ready;
}

export function initAnalytics(): void {
  if (ready) return;
  if (typeof window === "undefined") return;

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!key || !host) return;

  try {
    posthog.init(key, {
      api_host: host,
      capture_pageview: false, // manual, for App Router navigation
      capture_pageleave: true,
      persistence: "localStorage+cookie",
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: "[data-private]",
      },
    });
    ready = true;
  } catch (error) {
    console.error("[analytics] init failed:", error);
  }
}

/* ══ TikTok fan-out ═══════════════════════════════════════════════ */

/**
 * The ONLY place an analytics event becomes an advertising event.
 *
 * Written as a table rather than as `ttqTrack(...)` calls sprinkled
 * next to the existing `track(...)` calls, because this repository has
 * now shipped the same bug five times: two places that have to agree
 * about the same contract, kept in agreement by whoever remembers.
 * The paywall alone fires `paywall_shown` from four components; a
 * fifth would have been added without its pixel twin within the month.
 *
 * An event absent from this table is not sent to TikTok. That is the
 * default, and it is the right one — almost nothing in the union above
 * is an ad platform's business.
 */
const TIKTOK_EVENT_FOR: Partial<Record<AnalyticsEvent, TikTokEvent>> = {
  // Somebody reached a paid screen and saw the prices.
  paywall_shown: "ViewContent",
  // An account exists. The top of the only funnel TikTok can bid on.
  signup_completed: "CompleteRegistration",
  // Handed off to Flutterwave's hosted page with a plan selected.
  checkout_started: "InitiateCheckout",
  // `CompletePayment` is NOT here. It is fired from the billing return
  // page, after our server has asked Flutterwave whether the money
  // actually arrived. Firing it on `checkout_started` would report a
  // purchase for every person who reached the card form and walked
  // away, and TikTok would spend the budget finding more of them.
};

/**
 * Narrows arbitrary event properties to the four fields TikTok is
 * allowed to receive.
 *
 * A whitelist, not a filter on known-bad keys. Every other property on
 * every event — trigger, method, step, goal, streak length — is
 * dropped here and cannot reach an advertising network by someone
 * adding a field to a `track()` call upstream.
 */
function tiktokPropertiesFor(
  properties?: EventProperties,
): TikTokProperties | undefined {
  if (!properties) return undefined;

  const plan = typeof properties.plan === "string" ? properties.plan : undefined;
  const value =
    typeof properties.value === "number" && Number.isFinite(properties.value)
      ? properties.value
      : undefined;
  const currency =
    properties.currency === "NGN" || properties.currency === "USD"
      ? properties.currency
      : undefined;

  if (!plan && value === undefined && !currency) return undefined;

  return {
    ...(plan ? { content_id: plan, content_type: "product" as const } : {}),
    ...(value !== undefined ? { value } : {}),
    ...(currency ? { currency } : {}),
  };
}

/* ══ Emit ═════════════════════════════════════════════════════════ */

export function track(
  event: AnalyticsEvent,
  properties?: EventProperties,
): void {
  // PostHog and TikTok are independent. The early return used to sit
  // at the top of this function; it must not, or a missing PostHog key
  // would silently take the ad pixel down with it.
  if (ready) {
    try {
      posthog.capture(event, properties);
    } catch {
      // Never let telemetry break a user action.
    }
  }

  const tiktokEvent = TIKTOK_EVENT_FOR[event];
  if (tiktokEvent) ttqTrack(tiktokEvent, tiktokPropertiesFor(properties));
}

export function trackPageView(path: string): void {
  if (!ready) return;
  try {
    posthog.capture("$pageview", { $current_url: path });
  } catch {
    // Non-fatal.
  }
}

/**
 * Links events to a stable user.
 *
 * Firebase UID and nothing else — no email, no name. Enough to measure
 * retention and funnels per person without putting identifying data in
 * a third-party system.
 */
export function identifyUser(uid: string): void {
  if (!ready) return;
  try {
    posthog.identify(uid);
  } catch {
    // Non-fatal.
  }
}

export function resetAnalytics(): void {
  if (!ready) return;
  try {
    posthog.reset();
  } catch {
    // Non-fatal.
  }
}

/* ══ First-touch attribution ══════════════════════════════════════ */

export interface FirstTouch {
  hero_variant?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  referral_code?: string;
}

/** Reads campaign parameters from the current URL. */
export function readFirstTouch(): FirstTouch {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);

  const pick = (key: string) => params.get(key) ?? undefined;

  return {
    hero_variant: pick("v") ?? "default",
    utm_source: pick("utm_source"),
    utm_medium: pick("utm_medium"),
    utm_campaign: pick("utm_campaign"),
    // `?ref=coachbetty` — the Channel A referral test needs no more
    // than this plus a funnel breakdown.
    referral_code: pick("ref"),
  };
}

/**
 * Records campaign attribution so it survives the session.
 *
 * `$set_once` rather than `$set`: a person's FIRST touch is what
 * attribution means. Overwriting it on a later visit would credit the
 * last channel and quietly destroy the answer to "what actually
 * brought this customer in".
 */
export function setFirstTouch(touch: FirstTouch): void {
  if (!ready) return;
  const defined = Object.fromEntries(
    Object.entries(touch).filter(([, value]) => value !== undefined),
  );
  if (Object.keys(defined).length === 0) return;

  try {
    posthog.setPersonPropertiesForFlags?.(defined);
    posthog.capture("$set", { $set_once: defined });
  } catch {
    // Non-fatal.
  }
}