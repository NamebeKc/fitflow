// src/app/pricing/page.tsx
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import {
  PricingIncludes,
  PricingTable,
} from "@/components/marketing/PricingTable";
import { FaqSection } from "@/components/marketing/FaqSection";
import { GUARANTEE_DAYS, PLANS } from "@/lib/plan-catalogue";
import { OG_IMAGE, SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";

/**
 * ── THE PRICING PAGE ────────────────────────────────────────────────
 * A server component. The only client island is the table, which
 * picks which currency leads — see `PricingTable` for why that split
 * is what makes a geo-varying page safe to index.
 *
 * WHY THIS EXISTS WHEN `/#pricing` ALREADY DID. Three reasons, in
 * order of how much they cost:
 *
 * 1. The `Offer` nodes in the landing page's structured data pointed
 *    at `/#pricing`. An assistant asked "how much does AdimFit cost"
 *    was being sent to an anchor on a page about something else.
 * 2. "How much does X cost" is the highest-intent query any
 *    subscription product has, and an anchor cannot rank for it.
 * 3. The band on the landing page shows two of the eight live plans.
 *    Someone comparing weekly against lifetime had nowhere to look
 *    but the paywall, which is behind a signup.
 *
 * THE OFFERS ARE NOT RE-DECLARED HERE. They live on the
 * `SoftwareApplication` node, `@id`-anchored at the site, and this
 * page's `WebPage` node points at that `@id`. Two pages each
 * declaring offers with the same identity is how a site teaches a
 * crawler to trust neither.
 *
 * STATIC, DELIBERATELY. Nothing on this page depends on the request,
 * because the currency decision happens in the browser. That keeps it
 * cacheable and keeps the HTML identical for every visitor.
 * ─────────────────────────────────────────────────────────────────────
 */

export const dynamic = "force-static";
export const revalidate = 86400;

const TITLE = `AdimFit pricing — from ${PLANS.monthly_ngn.display} a month in Nigeria`;

const DESCRIPTION = `AI fitness coaching from ${PLANS.weekly_ngn.display} a week in Nigeria or ${PLANS.weekly_usd.display} elsewhere. Pay for one week, cancel anytime, refundable for ${GUARANTEE_DAYS} days.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pricing" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/pricing"),
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

/**
 * What every plan includes. One list, because every plan includes the
 * same thing — the only difference between them is how often you pay.
 *
 * CLAIM BOUNDARY, same as the guides registry: nothing here may
 * assert form correction, photo calorie tracking, voice input or
 * wearable sync. AdimFit does none of them.
 */
const INCLUDES = [
  "A coach that answers from the sessions you have actually logged",
  "Training plans that adapt as your logs change",
  "Works with a full gym, minimal equipment, or nothing at all",
  "Log a session in three taps, or repeat your last one in one",
  "Rest days do not break your streak",
  "Your training history stays yours — export or delete it any time",
];

export default function PricingPage() {
  return (
    <div className="min-h-dvh bg-paper text-ink antialiased">
      <StructuredData />

      <header className="mx-auto flex w-full max-w-[1180px] items-center justify-between px-6 py-5 md:px-8">
        <Link href="/" aria-label="AdimFit home">
          <Image
            src="/logo-horizontal.png"
            alt="AdimFit"
            width={1646}
            height={430}
            priority
            className="h-9 w-auto sm:h-10"
          />
        </Link>
        <Link
          href="/#auth"
          className="rounded-full border border-rule-strong px-4 py-2 text-[13px] font-medium text-ink outline-none transition-colors hover:bg-paper-sunken focus-visible:ring-2 focus-visible:ring-moss"
        >
          Start free
        </Link>
      </header>

      <main className="mx-auto w-full max-w-[1180px] px-6 pb-20 pt-10 md:px-8 md:pb-28 md:pt-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-moss">
            Pricing
          </p>

          {/* The page's only h1. */}
          <h1 className="mt-6 text-[2.5rem] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-[3.1rem]">
            One subscription. Every plan includes everything.
          </h1>

          {/*
            THIS SENTENCE IS LOAD-BEARING FOR SEARCH. The table below
            renders both currencies but hides one, and hidden text is
            discounted. Both prices are stated here, visibly, in
            prose, derived from the catalogue — so the indexed copy of
            this page carries them whatever the reader's browser
            decides to show.
          */}
          <p className="mt-6 text-[17px] leading-relaxed text-ink-muted">
            {PLANS.monthly_ngn.display} a month in Nigeria,{" "}
            {PLANS.monthly_usd.display} a month everywhere else — or{" "}
            {PLANS.annual_ngn_2026.display} and{" "}
            {PLANS.annual_usd_2026.display} a year. A single hour with a
            personal trainer costs more than either.
          </p>
        </div>

        <div className="mt-12">
          <PricingTable />
        </div>

        <section className="mt-20 border-t border-rule pt-14">
          <h2 className="text-center text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
            What you get, on every plan
          </h2>
          <PricingIncludes items={INCLUDES} />
        </section>
      </main>

      {/*
        The landing page's FAQ, reused rather than rewritten. A second
        set of billing questions here would compete with it for the
        same rich result and both would lose; the FAQPage schema stays
        on the landing page alone for the same reason.
      */}
      <FaqSection />

      <footer className="border-t border-rule">
        <div className="mx-auto w-full max-w-[1180px] px-6 py-10 md:px-8">
          <p className="max-w-2xl text-[12px] leading-relaxed text-ink-muted">
            Prices shown in Naira are charged in Naira and prices shown in
            Dollars are charged in Dollars; your bank may add its own
            conversion fee if the two differ. There is no free trial: the
            first week is paid for up front and can be cancelled before it
            renews. Refunds on request within {GUARANTEE_DAYS} days of any
            charge.
          </p>
          <nav className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
            {[
              { href: "/", label: "Home" },
              { href: "/guides", label: "Guides" },
              // A trainer checking what their client would pay is
              // precisely the person who should find the programme.
              { href: "/trainers", label: "For trainers" },
              // The page that answers "who is behind this" — the
              // question a visitor has right after seeing a price.
              { href: "/about", label: "About" },
              { href: "/privacy", label: "Privacy" },
              { href: "/terms", label: "Terms" },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-[13px] text-ink-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}

function StructuredData() {
  const url = absoluteUrl("/pricing");

  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#page`,
        url,
        name: TITLE,
        description: DESCRIPTION,
        isPartOf: { "@id": `${SITE_URL}/#organization` },
        // The offers are NOT repeated here. This points at the node
        // that already carries them, so there is exactly one
        // authoritative statement of what AdimFit costs.
        mainEntity: { "@id": `${SITE_URL}/#software` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Pricing", item: url },
        ],
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      // Server-rendered from the plan catalogue — no user input
      // reaches this string.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
    />
  );
}
