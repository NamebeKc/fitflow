// src/components/providers/TikTokPixel.tsx
"use client";

import { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";

import { TIKTOK_BOOTSTRAP, ttqPage } from "@/lib/tiktok";

/**
 * Loads the TikTok advertising pixel and keeps its page views honest
 * across client-side navigation.
 *
 * Renders no markup. Mounted once, in the root layout, OUTSIDE
 * `AuthProvider` — unlike `AnalyticsProvider` it has no reason to know
 * who is signed in, and keeping it outside makes that structural
 * rather than a promise in a comment.
 *
 * `afterInteractive` rather than `beforeInteractive`: an ad pixel is
 * never on the critical path for rendering a page, and loading it
 * ahead of the app would put a third-party network round trip in front
 * of first paint on exactly the mobile connections this product is
 * sold on.
 *
 * The inner component reads search params, which Next.js requires to
 * sit inside a Suspense boundary; the wrapper provides it.
 */
export function TikTokPixel() {
  return (
    <Suspense fallback={null}>
      <TikTokTracker />
    </Suspense>
  );
}

function TikTokTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  /**
   * The bootstrap fires the first page view itself. Without this guard
   * the landing page is counted twice — which inflates the denominator
   * of every funnel TikTok optimises against and makes the campaign
   * look worse than it is.
   */
  const firstRun = useRef(true);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    ttqPage();
    // Search params are a dependency, not a payload: a move from
    // `/pricing` to `/pricing?currency=usd` is a navigation the funnel
    // should see. Nothing from the query string is passed to TikTok —
    // `ttq.page()` takes no arguments and reads `location` itself.
  }, [pathname, searchParams]);

  return (
    <Script
      id="tiktok-pixel"
      strategy="afterInteractive"
      // The vendor bootstrap. It builds the method queue and injects
      // the remote SDK; there is no non-inline form of it.
      dangerouslySetInnerHTML={{ __html: TIKTOK_BOOTSTRAP }}
    />
  );
}
