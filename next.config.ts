// next.config.ts
import type { NextConfig } from "next";

/**
 * ── FIREBASE AUTH ON OUR OWN DOMAIN ──────────────────────────────────
 * Firebase's OAuth flow loads a handler page from whatever `authDomain`
 * is set to in `src/lib/firebase.ts`. By default that is
 * `<project-id>.firebaseapp.com`, which put an auto-generated Google
 * project ID in front of users mid-signup and read as untrustworthy.
 *
 * Rather than provision a separate hosting site for `auth.adimfit.com`,
 * these rewrites proxy the handler through the domain we already serve
 * from Cloud Run. `authDomain` is then set to `adimfit.com`, and no
 * Firebase-owned hostname is ever visible.
 *
 * BOTH PREFIXES ARE REQUIRED. `/__/auth/*` is the handler itself and
 * its scripts; `/__/firebase/*` serves `init.json`, which the handler
 * fetches to discover the project it belongs to. Proxying only the
 * first produces a handler that loads and then fails silently.
 *
 * `beforeFiles` runs the rewrite ahead of filesystem and dynamic-route
 * resolution, so nothing in the app can shadow these paths later.
 *
 * If the Firebase project ID ever changes, this constant changes with
 * it — it is the one place the old hostname still legitimately appears.
 * ─────────────────────────────────────────────────────────────────────
 */
const FIREBASE_AUTH_HOST = "gen-lang-client-0453085520.firebaseapp.com";

/**
 * ── ONE HOSTNAME, NOT TWO ───────────────────────────────────────────
 * `www.adimfit.com` and `adimfit.com` serving identical content is a
 * split index: link equity divides between two hosts, and whichever
 * one a crawler happens to reach first becomes the canonical by
 * accident rather than by decision.
 *
 * 308 rather than 301, because Next uses the method-preserving
 * status codes. Search engines treat 308 as permanent exactly as they
 * treat 301; browsers additionally stop turning POSTs into GETs.
 *
 * The negative lookahead keeps the Firebase auth handler off this
 * rule. `/__/auth/*` is proxied above, and redirecting a hostname
 * mid-OAuth breaks sign-in at the popup with no useful error.
 * ─────────────────────────────────────────────────────────────────────
 */
const APEX_HOST = "adimfit.com";


/**
 * ── SECURITY HEADERS ────────────────────────────────────────────────
 * The site had none. Every one of these is a header a crawler, a
 * browser or an auditor checks for, and the absence of HSTS in
 * particular is the one an SEO audit flags first.
 *
 * ── HSTS, AND WHY THE PRELOAD FLAG IS ABSENT ────────────────────────
 * `max-age` of two years with `includeSubDomains` is the standard
 * posture: once a browser has seen this header it refuses to talk to
 * adimfit.com over plain HTTP at all, which closes the downgrade
 * window on the first request of every later visit.
 *
 * `preload` is deliberately NOT set. Submitting to the preload list
 * is effectively irreversible — removal takes months and ships with
 * browser releases — and it would break any future subdomain that
 * needs to serve HTTP even briefly. The header does its job without
 * it; the list is a commitment to make on purpose, not as a side
 * effect of an SEO fix.
 *
 * ── THE REST ────────────────────────────────────────────────────────
 * `X-Content-Type-Options: nosniff` stops a browser second-guessing a
 * declared content type, which is how a served asset becomes an
 * executed script.
 *
 * `Referrer-Policy: strict-origin-when-cross-origin` sends the full
 * path to our own origin and only the origin to anyone else. The
 * default in modern browsers, stated explicitly so it does not depend
 * on a browser default staying put — and it matters here because app
 * URLs can carry a partner slug.
 *
 * `X-Frame-Options: SAMEORIGIN` keeps the app out of a third party's
 * iframe. Clickjacking a fitness log is not a rich target, but the
 * sign-in form inside the same origin is.
 *
 * `Permissions-Policy` turns off camera, microphone and geolocation.
 * The product asks for none of them — the privacy policy says so in
 * as many words, and `profile.ts` records a self-declared state
 * rather than sensing position — so this header makes a promise the
 * copy already makes enforceable by the browser.
 *
 * NO CONTENT-SECURITY-POLICY HERE, and that is a decision rather than
 * an oversight. A useful CSP for this app has to allow Firebase auth,
 * Flutterwave checkout, PostHog and the YouTube embeds, and a CSP
 * written without testing each of those is how sign-in silently
 * breaks in production. It is worth doing properly, as its own piece
 * of work, with report-only first.
 *
 * APPLIED TO EVERY PATH INCLUDING THE FIREBASE AUTH PROXY. These are
 * response headers on our own origin; they do not alter the proxied
 * body and do not interfere with the OAuth handler.
 */
const SECURITY_HEADERS = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },

  async redirects() {
    return [
      // The Log tab became History inside the Workout tab. Kept as a
      // redirect so bookmarks, the PWA shortcut, push links and the
      // session-timer handoff ("log this session") still land right.
      {
        source: "/log",
        destination: "/workout?tab=history",
        permanent: false,
      },
      {
        source: "/:path((?!__/).*)",
        has: [{ type: "host", value: `www.${APEX_HOST}` }],
        destination: `https://${APEX_HOST}/:path`,
        permanent: true,
      },
    ];
  },

  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/__/auth/:path*",
          destination: `https://${FIREBASE_AUTH_HOST}/__/auth/:path*`,
        },
        {
          source: "/__/firebase/:path*",
          destination: `https://${FIREBASE_AUTH_HOST}/__/firebase/:path*`,
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;