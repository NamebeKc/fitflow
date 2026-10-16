// src/components/marketing/PricingTable.tsx
"use client";

import { ArrowRight, Check } from "lucide-react";
import { motion } from "framer-motion";

import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics";
import { useCurrencyRegion } from "@/lib/use-currency-region";
import {
  GUARANTEE_DAYS,
  PAYWALL_PLANS,
  PLANS,
  TRIAL_DAYS,
  type Currency,
  type PlanDetails,
} from "@/lib/subscription";

const CURRENCIES: { id: Currency; label: string; where: string }[] = [
  { id: "NGN", label: "₦ Naira", where: "Nigeria" },
  { id: "USD", label: "$ Dollars", where: "Everywhere else" },
];

/**
 * ── THE PRICING TABLE ───────────────────────────────────────────────
 * Both currencies are RENDERED; one is SHOWN.
 *
 * That distinction is the whole design, and it is what makes a
 * geo-varying page safe to index. The server sends one document to
 * everyone — a reader in Lagos, a reader in London, and Googlebot,
 * which crawls from the United States. `useCurrencyRegion` then runs
 * in the browser and decides which block is in front.
 *
 * The alternative — resolving the country on the server and sending
 * only that currency — fails three ways at once. Cloud Run caches a
 * static page and would serve the first visitor's currency to the
 * next one; the indexed copy would carry whichever currency the
 * crawler's IP resolved to, so Nigerian searchers would see dollar
 * prices in the result snippet; and keyed off a user agent rather
 * than an IP it is cloaking outright.
 *
 * THE INACTIVE BLOCK IS `hidden`, NOT UNMOUNTED. Unmounting would put
 * the page back to one currency in the markup and lose the benefit
 * above. Hidden text is discounted by search engines rather than
 * ignored, which is the correct weighting here: it is a real price,
 * it is simply not the one this reader needs first.
 *
 * Because hidden content is discounted, the page does not rely on it.
 * The standfirst above this component names both prices in visible
 * prose, and all four offers are in the `SoftwareApplication` node's
 * structured data regardless of what is on screen.
 *
 * NO FIGURE IN THIS FILE IS TYPED BY HAND. Every price, cadence,
 * per-week line and saving badge is read from `PLANS`. The landing
 * page once advertised $59.99 at "save 37%" for weeks after that plan
 * was retired, because one number was written in two places.
 * ─────────────────────────────────────────────────────────────────────
 */
export function PricingTable() {
  const { currency, region, userChose, choose } = useCurrencyRegion();

  function switchTo(next: Currency) {
    if (next === currency) return;
    choose(next);
    track("pricing_currency_switched", { to: next, region });
  }

  return (
    <div>
      {/* ── Currency switch ──────────────────────────────────────── */}
      <fieldset className="flex justify-center">
        <legend className="sr-only">Currency</legend>
        <div className="inline-grid grid-cols-2 gap-1 rounded-full border border-rule bg-paper-sunken p-1">
          {CURRENCIES.map((option) => {
            const selected = option.id === currency;
            return (
              <label key={option.id} className="cursor-pointer text-center">
                {/*
                  A native radio, visually hidden: keyboard traversal
                  and "1 of 2" for a screen reader come free, which a
                  div with aria-pressed does not give.
                */}
                <input
                  type="radio"
                  name="pricing-currency"
                  value={option.id}
                  checked={selected}
                  onChange={() => switchTo(option.id)}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "block whitespace-nowrap rounded-full px-5 py-2 text-[13px] font-semibold transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-moss peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-paper",
                    selected
                      ? "bg-lime text-on-lime"
                      : "text-ink-muted hover:text-ink",
                  )}
                >
                  {option.label}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/*
        Shown only when detection and the displayed currency disagree
        with where we think the reader is — a quiet correction, not a
        standing banner. Eleven West and Central African timezones
        share Lagos's, so a reader in Cotonou can land on Naira their
        card will not settle; this is the one line that tells them why
        the toggle exists.
      */}
      {!userChose && region !== "unknown" ? (
        <p className="mt-3 text-center text-[12px] text-ink-faint">
          Showing {currency === "NGN" ? "Naira" : "Dollar"} prices
          {region === "ng" ? " for Nigeria" : ""}. Switch above if that
          is wrong.
        </p>
      ) : null}

      {/* ── The plans ────────────────────────────────────────────── */}
      {CURRENCIES.map((option) => (
        <div key={option.id} hidden={option.id !== currency}>
          <h2 className="sr-only">
            Prices in {option.id === "NGN" ? "Nigerian Naira" : "US Dollars"}
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PAYWALL_PLANS[option.id].map((id, index) => (
              <PlanCard
                key={id}
                plan={PLANS[id]}
                index={index}
                active={option.id === currency}
              />
            ))}
          </div>
        </div>
      ))}

      <p className="mt-8 text-center text-[13px] leading-relaxed text-ink-muted">
        {TRIAL_DAYS} days free before any plan, no card required. Cancel in
        two taps from settings. Full refund on request within{" "}
        {GUARANTEE_DAYS} days of a charge.
      </p>
    </div>
  );
}

function PlanCard({
  plan,
  index,
  active,
}: {
  plan: PlanDetails;
  index: number;
  active: boolean;
}) {
  const featured = Boolean(plan.badge);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={active ? { opacity: 1, y: 0 } : { opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: "easeOut", delay: index * 0.04 }}
      className={cn(
        "flex flex-col rounded-lg border p-6",
        featured
          ? "border-moss/40 bg-lime-wash"
          : "border-rule bg-paper-raised",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          {plan.label}
        </p>
        {plan.badge ? (
          <span className="shrink-0 rounded-full bg-lime px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-on-lime">
            {plan.badge}
          </span>
        ) : null}
      </div>

      <p className="mt-5 flex items-baseline gap-2">
        <span className="text-[2rem] font-semibold tracking-[-0.04em] text-ink">
          {plan.display}
        </span>
        {plan.standardDisplay ? (
          <span className="text-[14px] text-ink-faint line-through">
            {plan.standardDisplay}
          </span>
        ) : null}
      </p>

      <p className="mt-1.5 text-[13px] text-ink-muted">{plan.cadence}</p>

      {/*
        Both lines are optional and both are derived. `saving` is
        floored at source, so the badge can only ever understate the
        real discount — never the other way round.
      */}
      <div className="mt-4 min-h-[44px] space-y-1">
        {plan.perWeek ? (
          <p className="font-mono text-[12px] text-ink-muted">
            {plan.perWeek}
          </p>
        ) : null}
        {plan.saving ? (
          <p className="font-mono text-[12px] font-semibold text-moss">
            {plan.saving}
          </p>
        ) : null}
      </div>

      <a
        href="/#auth"
        className={cn(
          "mt-6 flex items-center justify-center gap-2 rounded-full px-5 py-3 text-[14px] font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-moss focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px",
          featured
            ? "bg-lime text-on-lime hover:bg-lime-press"
            : "border border-rule-strong text-ink hover:bg-paper-sunken",
        )}
        // The inactive currency's cards are in the DOM. Without this a
        // keyboard user tabs straight into prices they cannot see.
        tabIndex={active ? undefined : -1}
      >
        Start free
        <ArrowRight className="size-4" strokeWidth={2.5} />
      </a>
    </motion.div>
  );
}

/** The feature list, identical across every plan — so it is said once. */
export function PricingIncludes({ items }: { items: string[] }) {
  return (
    <ul className="mx-auto mt-12 grid max-w-3xl gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-3">
          <Check
            className="mt-0.5 size-4 shrink-0 text-moss"
            strokeWidth={2.5}
            aria-hidden="true"
          />
          <span className="text-[14px] leading-relaxed text-ink-muted">
            {item}
          </span>
        </li>
      ))}
    </ul>
  );
}
