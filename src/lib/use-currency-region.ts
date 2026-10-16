// src/lib/use-currency-region.ts
"use client";

import { useCallback, useEffect, useState } from "react";

import {
  DEFAULT_PLAN,
  ENABLED_CURRENCIES,
  PRIMARY_CURRENCY,
  type Currency,
} from "@/lib/subscription";

/** What detection believes about where this visitor is. */
export type Region = "unknown" | "ng" | "intl";

export interface CurrencyRegion {
  currency: Currency;
  region: Region;
  /** True once the visitor picked for themselves. */
  userChose: boolean;
  /** Called when the visitor picks. Locks detection out permanently. */
  choose: (next: Currency) => void;
}

/**
 * ── WHICH PRICE LEADS ───────────────────────────────────────────────
 * Extracted verbatim from `Paywall.tsx`, which had the only correct
 * implementation of this in the codebase, so that the paywall and the
 * public pricing page cannot disagree about where someone is.
 *
 * EXTRACTED RATHER THAN COPIED, DELIBERATELY. The recurring defect in
 * this repository is a second copy of a value that then drifts: the
 * share card kept an indigo hex through a rebrand, a footer comment
 * still described an obsidian background two themes later, and the
 * landing page advertised $59.99 at "save 37%" for weeks after that
 * plan was retired. A second copy of three-way geo detection — with
 * its one documented past bug and its known false-positive list —
 * would have been the next one.
 *
 * Currency is CHOSEN, not detected. IP geolocation guesses wrong for
 * anyone travelling or on a VPN, and being quietly charged in the
 * wrong currency is a worse first impression than one extra tap. This
 * hook decides which price LEADS; it never decides what is charged.
 *
 * ── DETECTION, IN TWO PASSES ────────────────────────────────────────
 * THE OLD VERSION ONLY EVER SWITCHED TO NAIRA. It opened on
 * PRIMARY_CURRENCY (NGN), checked for `Africa/Lagos`, and checked a
 * geo header that returned `currency: null` for every country that
 * was not Nigeria. So a visitor in London matched nothing, nothing
 * changed, and they were shown Naira prices — the exact opposite of
 * what the detection was for. It is now three-way: Nigeria,
 * international, or unknown.
 *
 * The TIMEZONE runs first because it is instant, needs no network,
 * and survives a VPN that does not also change the system clock. The
 * server header follows and wins when present — it reflects the real
 * connection rather than a device setting. On plain Cloud Run it
 * returns nothing (see `api/geo`), so in practice the timezone does
 * the work today.
 *
 * KNOWN FALSE POSITIVE: eleven West and Central African zones share
 * WAT with Lagos, and modern tzdb links several of them to
 * `Africa/Lagos` outright — Porto-Novo, Niamey, Douala and the rest.
 * Someone in Benin or Cameroon can therefore read as Nigerian and be
 * shown Naira, which their card will not settle. That error is
 * recoverable in one tap, which is why the escape hatch at every call
 * site is never removed entirely.
 *
 * ── WHY THIS IS A CLIENT HOOK AND NOT A SERVER READ ─────────────────
 * It is also what makes a geo-varying page safe to index. The server
 * sends one HTML document to everyone, crawler included; this runs
 * afterwards and changes which currency is in front. Deciding on the
 * server would mean Googlebot — which crawls from the United States —
 * being served different content from a reader in Lagos, which is
 * both a caching problem and, if it were ever keyed off the user
 * agent rather than the IP, cloaking. Every caller must therefore
 * render BOTH currencies into the markup and let this choose which
 * one is shown.
 * ─────────────────────────────────────────────────────────────────────
 */
export function useCurrencyRegion(): CurrencyRegion {
  const [currency, setCurrency] = useState<Currency>(PRIMARY_CURRENCY);
  const [region, setRegion] = useState<Region>("unknown");
  const [userChose, setUserChose] = useState(false);

  useEffect(() => {
    // Nothing to detect when only one currency can be collected.
    if (ENABLED_CURRENCIES.length < 2) return;

    let cancelled = false;

    function apply(next: Currency, detected: Region) {
      if (cancelled) return;
      setRegion(detected);
      if (userChose) return;
      setCurrency(next);
    }

    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
      if (zone === "Africa/Lagos") {
        apply("NGN", "ng");
      } else if (zone) {
        // A valid zone that is not Lagos is positive evidence of
        // somewhere else — weaker than an IP, strong enough to pick
        // which price to show first.
        apply("USD", "intl");
      }
    } catch {
      // Older browsers may not expose the zone — stay on the default.
    }

    fetch("/api/geo")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { currency?: string | null } | null) => {
        if (data?.currency === "NGN") apply("NGN", "ng");
        else if (data?.currency === "USD") apply("USD", "intl");
      })
      .catch(() => {
        // Detection is a convenience — its failure changes nothing.
      });

    return () => {
      cancelled = true;
    };
  }, [userChose]);

  const choose = useCallback((next: Currency) => {
    setUserChose(true);
    setCurrency(next);
  }, []);

  return { currency, region, userChose, choose };
}

/** The plan a currency opens on. Re-exported so callers need one import. */
export function defaultPlanFor(currency: Currency) {
  return DEFAULT_PLAN[currency];
}
