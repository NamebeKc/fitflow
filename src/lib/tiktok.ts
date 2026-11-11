// src/lib/tiktok.ts

/**
 * ── TIKTOK PIXEL ────────────────────────────────────────────────────
 * The advertising pixel. Separate from `analytics.ts` on purpose:
 * PostHog answers product questions for us, TikTok optimises ad
 * delivery for TikTok. They are different processors with different
 * purposes, and the privacy policy names them separately.
 *
 * Three rules, and they are not negotiable:
 *
 * 1. NO ADVANCED MATCHING. `ttq.identify()` is never called from
 *    anywhere in this codebase. TikTok's advanced matching takes a
 *    hashed email and phone number; we are not sending a fitness
 *    customer's contact details to an advertising network so a
 *    conversion can be attributed slightly better. Sending the SHA-256
 *    is still sending it — a hash of an email address is a stable
 *    identifier for that person, not an anonymisation.
 *
 * 2. NO PROPERTY DESCRIBES THE BODY. Goals, weight, measurements,
 *    injuries, workout content and coach messages never reach this
 *    file. The only properties that leave are plan id, amount and
 *    currency — the commercial facts of a purchase, which is all an
 *    ad platform has any business optimising against.
 *
 * 3. IT NEVER BREAKS THE PRODUCT. Every entry point is wrapped and
 *    returns silently. An ad blocker — and in this audience that is
 *    a large minority of devices — must degrade to nothing at all.
 *
 * ── WHY THE PIXEL ID IS IN THE SOURCE ───────────────────────────────
 * It is a public identifier. It ships inside the bundle, appears in
 * the page source of every site that runs a pixel, and is readable by
 * anyone with devtools; treating it as a secret would be theatre.
 *
 * The env var is an override, not a requirement. Deliberate, because
 * `NEXT_PUBLIC_*` is inlined at BUILD time: a value present only in
 * `.env.yaml` and missing from `.env.build.yaml` is `undefined` in the
 * browser, which is exactly how a pixel ends up silently dead for a
 * fortnight. The literal below means the pixel works with no env
 * change at all, and the override exists for a second property later.
 * ─────────────────────────────────────────────────────────────────────
 */
export const TIKTOK_PIXEL_ID =
  process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID ?? "DBPQ8MRC77UBQ4PDT4P0";

/**
 * TikTok's standard events, narrowed to the ones this funnel can
 * honestly emit.
 *
 * Standard rather than custom names because only standard events are
 * selectable as an optimisation goal in TikTok Ads Manager. A custom
 * event can be reported on but cannot be bid against, which makes it
 * useless for the thing a pixel is installed to do.
 */
export type TikTokEvent =
  | "ViewContent"
  | "ClickButton"
  | "CompleteRegistration"
  | "InitiateCheckout"
  | "AddPaymentInfo"
  | "CompletePayment"
  | "Subscribe";

/** Properties TikTok understands. Anything else is dropped. */
export interface TikTokProperties {
  content_id?: string;
  content_type?: "product";
  content_name?: string;
  value?: number;
  currency?: "NGN" | "USD";
}

interface Ttq {
  page: () => void;
  track: (event: string, properties?: TikTokProperties) => void;
  instance: (id: string) => Ttq;
}

declare global {
  interface Window {
    ttq?: Ttq;
  }
}

/**
 * The vendor bootstrap, verbatim from TikTok Ads Manager except for
 * the trailing `ttq.page()`.
 *
 * It is kept as an opaque string rather than hand-ported to
 * TypeScript. A hand-port looks tidier and is a liability: the stub it
 * builds has to expose exactly the method list the real SDK expects to
 * find already queued, and when TikTok adds a method our transcription
 * silently drops those calls. This is the vendor's supported
 * integration and the diff against their console is zero.
 *
 * This string is rendered into <head> by the root layout, in the
 * server HTML, which is where TikTok's installation instructions put
 * it. See the layout for why that placement is load-bearing rather
 * than ceremonial.
 *
 * `ttq.page()` AT THE END IS LEFT IN, AND IT IS THE ONLY PAGE VIEW
 * FIRED ON FIRST LOAD. The App Router navigates on the client, so the
 * browser fires one real page load per visit; on its own this call
 * would report a single page view for the whole of it. The rest come
 * from `TikTokPageViews`, which watches `usePathname` and SKIPS ITS
 * FIRST RUN so the two never both report the landing page.
 *
 * The split is only safe because of where this runs. A head script
 * executes before hydration, so the bootstrap is always first and the
 * React guard is suppressing a duplicate that is certain rather than
 * likely. Were this moved to `afterInteractive` the ordering would
 * invert on slow connections and the landing page view would be
 * dropped instead of doubled — so moving it is not a free change.
 * This is also TikTok's own documented single-page-app guidance.
 */
export const TIKTOK_BOOTSTRAP = `
!function (w, d, t) {
  w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(
var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script")
;n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};

  ttq.load('${TIKTOK_PIXEL_ID}');
  ttq.page();
}(window, document, 'ttq');
`.trim();

/**
 * True once the bootstrap has run.
 *
 * The stub queue exists from the moment the bootstrap executes, so
 * calls made before the remote SDK finishes downloading are buffered
 * rather than lost. Everything below only has to survive the window
 * before the bootstrap itself runs, and the case where an ad blocker
 * means it never does.
 */
export function tiktokReady(): boolean {
  return typeof window !== "undefined" && typeof window.ttq?.track === "function";
}

/** A page view. Called once per route, from the pixel component. */
export function ttqPage(): void {
  if (!tiktokReady()) return;
  try {
    window.ttq?.page();
  } catch {
    // Non-fatal, always.
  }
}

/** A conversion event. Silently does nothing if the pixel is blocked. */
export function ttqTrack(
  event: TikTokEvent,
  properties?: TikTokProperties,
): void {
  if (!tiktokReady()) return;
  try {
    window.ttq?.track(event, properties);
  } catch {
    // Non-fatal, always.
  }
}
