// src/components/providers/TikTokPixel.tsx
"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { ttqPage } from "@/lib/tiktok";

/**
 * Keeps TikTok's page views honest across client-side navigation.
 *
 * THE PIXEL ITSELF IS NOT LOADED HERE. Its bootstrap is rendered into
 * <head> by the root layout, in the server HTML, which is where
 * TikTok's installation instructions put it and where it has to be to
 * count visitors who leave before React hydrates.
 *
 * What is left for this component is the half of the job a <head>
 * script cannot do. The bootstrap's `ttq.page()` fires once per real
 * browser page load; the App Router navigates on the client, so
 * without the effect below a visitor who lands on the home page and
 * reads four more would report as a single page view — and every
 * TikTok funnel built on that would be measuring the wrong thing.
 *
 * Renders no markup.
 */
export function TikTokPageViews() {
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
   * The bootstrap has already reported the landing page by the time
   * any of this runs — `beforeInteractive` guarantees the ordering,
   * so this is a known duplicate rather than a possible one. Without
   * the guard the entry page is counted twice, which inflates the
   * denominator of every funnel TikTok optimises against and makes
   * the campaign look worse than it is.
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

  return null;
}
