// src/app/for/page.tsx
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { USE_CASES } from "@/content/use-cases";
import { OG_IMAGE, SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";

/**
 * The `/for` index.
 *
 * It exists for two reasons beyond being a page someone might read.
 * The breadcrumb on every use-case page points here, so without it
 * that link 404s; and three sibling pages with no hub are three
 * orphans as far as internal linking is concerned.
 *
 * `CollectionPage` + `ItemList` rather than a second `FAQPage`: the
 * questions live on the pages themselves, and declaring them twice
 * would put this page in competition with its own children.
 */

const TITLE = "Who AdimFit is for";
const DESCRIPTION =
  "Training at home with no equipment, starting out in a gym, or fitting sessions around work — how AdimFit handles each.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/for" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/for"),
    images: [OG_IMAGE],
  },
};

export default function UseCaseIndex() {
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${absoluteUrl("/for")}#page`,
        url: absoluteUrl("/for"),
        name: TITLE,
        description: DESCRIPTION,
        isPartOf: { "@id": `${SITE_URL}/#organization` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: USE_CASES.map((entry, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: entry.h1,
            url: absoluteUrl(`/for/${entry.slug}`),
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${absoluteUrl("/for")}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          {
            "@type": "ListItem",
            position: 2,
            name: "Use cases",
            item: absoluteUrl("/for"),
          },
        ],
      },
    ],
  };

  return (
    <div className="min-h-dvh bg-paper text-ink antialiased">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
      />

      <header className="border-b border-rule">
        <div className="mx-auto flex w-full max-w-[1180px] items-center justify-between px-6 py-6 md:px-8">
          <Link
            href="/"
            className="outline-none focus-visible:ring-2 focus-visible:ring-moss"
          >
            <Image
              src="/logo-horizontal.png"
              alt="AdimFit"
              width={1646}
              height={430}
              className="h-9 w-auto"
            />
          </Link>
          <nav className="flex items-center gap-4">
            <Link
              href="/pricing"
              className="text-[13px] text-ink-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
            >
              Pricing
            </Link>
            <Link
              href="/#auth"
              className="rounded-full border border-rule px-4 py-2 text-[13px] font-medium text-ink-muted outline-none transition-colors hover:border-moss hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
            >
              Try AdimFit
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[720px] px-6 py-12 md:px-8 md:py-16">
        <nav aria-label="Breadcrumb" className="mb-8">
          <ol className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-faint">
            <li>
              <Link href="/" className="transition-colors hover:text-ink-muted">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="text-ink-muted">Use cases</li>
          </ol>
        </nav>

        <h1 className="text-[2.1rem] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[2.6rem]">
          {TITLE}
        </h1>
        <p className="mt-6 text-[17px] leading-relaxed text-ink-muted">
          The same coach, three situations it gets asked about most. Each
          page is honest about what the product does not do as well as what
          it does.
        </p>

        <ul className="mt-12 space-y-4">
          {USE_CASES.map((entry) => (
            <li key={entry.slug}>
              <Link
                href={`/for/${entry.slug}`}
                className="group block rounded-lg border border-rule bg-paper-raised p-6 outline-none transition-colors hover:border-moss/40 focus-visible:ring-2 focus-visible:ring-moss"
              >
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-moss">
                  {entry.audience}
                </p>
                <h2 className="mt-3 flex items-start justify-between gap-6 text-[1.25rem] font-semibold leading-snug tracking-[-0.02em] text-ink">
                  {entry.h1}
                  <ArrowRight
                    className="mt-1 size-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-1"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
                  {entry.summary}
                </p>
                <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                  {entry.readingMinutes} min read
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-6 py-8 text-[13px] text-ink-faint md:flex-row md:items-center md:justify-between md:px-8">
          <p>
            AdimFit provides general fitness guidance and is not a substitute
            for medical advice.
          </p>
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/guides" className="transition-colors hover:text-ink">
              Guides
            </Link>
            <Link href="/trainers" className="transition-colors hover:text-ink">
              For trainers
            </Link>
            <Link href="/pricing" className="transition-colors hover:text-ink">
              Pricing
            </Link>
            <Link href="/about" className="transition-colors hover:text-ink">
              About
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-ink">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-ink">
              Terms
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
