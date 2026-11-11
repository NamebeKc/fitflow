// src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";

import { AnalyticsProvider } from "@/components/providers/AnalyticsProvider";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { ProfileProvider } from "@/components/providers/ProfileProvider";
import { ServiceWorkerRegistrar } from "@/components/pwa/ServiceWorkerRegistrar";
import { TikTokPageViews } from "@/components/providers/TikTokPixel";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site";
import { TIKTOK_BOOTSTRAP } from "@/lib/tiktok";

/**
 * FONTS ARE NOT LOADED HERE. They are @font-face declarations in
 * globals.css, self-hosted and subset from public/fonts.
 *
 * Geist was removed on 9 October 2026. Its cmap contains no NAIRA
 * SIGN (U+20A6), so every price on the site was rendering its
 * currency symbol in a browser fallback; it also lacks the Yoruba
 * s-dot-below and the Igbo n-dot-above. See design.md section 4.2.2.
 */

export const metadata: Metadata = {
  // Resolves every relative URL in page-level metadata — canonicals,
  // Open Graph images — against the apex domain. Without it Next
  // emits relative OG URLs, which several crawlers simply drop.
  metadataBase: new URL(SITE_URL),
  title: {
    default: "AdimFit — AI Fitness Coach",
    template: "%s · AdimFit",
  },
  description: SITE_DESCRIPTION,
  applicationName: "AdimFit",
  appleWebApp: {
    // iOS ignores the web manifest entirely and reads these instead.
    capable: true,
    title: "AdimFit",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Matches --paper. The browser chrome should not be a different
  // colour from the page it frames.
  themeColor: "#FAF7F3",
};

/**
 * ── ROOT LAYOUT ─────────────────────────────────────────────────────
 * Deliberately thin: fonts, providers, service worker, analytics.
 *
 * Routes are split by route group:
 *   (app)   → sidebar + AuthGate. The product.
 *   (legal) → bare page. Public, because policy documents must be
 *             readable without an account.
 *
 * AnalyticsProvider sits INSIDE AuthProvider so it can react to
 * sign-in and sign-out.
 *
 * The TikTok pixel is NOT a provider and sits outside all of them,
 * which is the point: the advertising pixel is never handed an
 * identity. It loads, it counts page views, and it is told about four
 * commercial events — nothing it receives can be tied back to a named
 * person by us.
 *
 * Its bootstrap is rendered into <head> below, in the server HTML, as
 * TikTok's installation instructions specify. `beforeInteractive` is
 * what puts it there: Next injects those scripts into the initial
 * document ahead of its own runtime, so the pixel is present on the
 * first byte of every page rather than appearing after React
 * hydrates. Three things follow from that, and they are the reason
 * it is worth the ~1.4 KB inline.
 *
 *   1. Anyone who bounces before hydration is still counted. On a
 *      3G Lagos connection that is not a rounding error.
 *   2. TikTok's own installation check fetches the page and reads the
 *      markup. A pixel that only exists post-hydration reports as
 *      "not detected" and sends you hunting for a bug that is not
 *      there.
 *   3. The ordering against React stops being a race. The bootstrap
 *      is guaranteed to have run before any effect fires, which is
 *      what makes the page-view split in TikTokPageViews sound.
 *
 * It costs nothing on the critical path: the bootstrap only queues
 * methods and appends an `async` script tag, so the SDK download
 * never blocks parsing or paint.
 * ─────────────────────────────────────────────────────────────────────
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/*
          TikTok pixel. Inline and verbatim from Ads Manager — see
          `TIKTOK_BOOTSTRAP` for why it is not hand-ported to
          TypeScript. `next/script` places it, rather than a bare
          <script> tag, so that Next deduplicates it across
          navigations instead of re-running the loader.
        */}
        <Script
          id="tiktok-pixel"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: TIKTOK_BOOTSTRAP }}
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-dvh bg-paper font-sans text-ink antialiased selection:bg-lime-wash selection:text-ink"
      >
        <ServiceWorkerRegistrar />
        <TikTokPageViews />

        <AuthProvider>
          <AnalyticsProvider />
          <ProfileProvider>{children}</ProfileProvider>
        </AuthProvider>
      </body>
    </html>
  );
}