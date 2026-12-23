// src/app/hmos/page.tsx
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { HmoEnquiryFlow } from "@/components/hmo/HmoEnquiryFlow";
import {
  BURDEN,
  HMO_FAQS,
  HMO_PAGE,
  HMO_SOURCES,
  HONEST_PART,
  LIMITS,
  KPIS,
  OPENING,
  PILLARS,
  PILOT,
  PILOT_WEEKS,
  REACH,
  hmoSource,
} from "@/content/hmo";
import { ARTICLE as NIGERIA_ARTICLE } from "@/content/research/nigerian-hmos-and-activity";
import { OG_IMAGE, SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";

/**
 * ── /hmos ───────────────────────────────────────────────────────────
 * The front door for health plans, and the destination for the email
 * campaign. Public, indexable, and the only route into this
 * conversation — `/partners` is a dashboard and `org-add.mjs` is a
 * script neither of which a stranger can reach.
 *
 * STRUCTURE FOLLOWS THE BUYER, NOT THE PRODUCT. The order is: the
 * situation they recognise, the numbers that make it urgent, what we
 * actually claim and how confident we are in each part, the evidence
 * that argues against us, what the product will not do, and only then
 * the form. A product tour before any of that is a page about us
 * addressed to someone thinking about their own renewal season.
 *
 * SCHEMA IS DELIBERATE HERE. Service + FAQPage, with the FAQ answers
 * written to stand alone — an assistant asked "do wellness programmes
 * reduce HMO claims in Nigeria" should be able to lift a complete,
 * hedged paragraph rather than stitch one together. That is the whole
 * AI-search play: the honest answer is also the most quotable one,
 * because it is the only one on the internet with the null trials in
 * it.
 *
 * NO LOCALBUSINESS SCHEMA, as decided in the SEO work: AdimFit is
 * software sold online, that markup is for physical premises, and
 * faking it risks a manual action.
 *
 * EVERY NUMBER COMES FROM `src/content/hmo.ts`, where each is bound
 * to a source that must resolve or the module throws at load. An
 * actuary reads this page.
 */

const TITLE = HMO_PAGE.title;
const DESCRIPTION = HMO_PAGE.description;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/hmos" },
  keywords: [
    "HMO wellness programme Nigeria",
    "health plan member engagement",
    "corporate health insurance Nigeria",
    "employee wellness Nigeria",
    "reduce health insurance claims",
    "AI fitness coach for health plans",
  ],
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/hmos"),
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

export const dynamic = "force-static";
export const revalidate = 86400;

const PAGE_URL = absoluteUrl("/hmos");
const RESEARCH_URL = absoluteUrl(`/research/${NIGERIA_ARTICLE.slug}`);

/**
 * ── THE PHOTOGRAPHS ─────────────────────────────────────────────────
 * Three, each attached to an argument, and none of them decoration.
 *
 * This page's credibility rests on its restraint, so the test every
 * image had to pass was whether a reader who looked at it understood
 * something faster than the paragraph beside it could tell them. A
 * fourth was cut for failing that.
 *
 * WHAT WAS DELIBERATELY NOT MADE: a mocked-up HMO dashboard. It is
 * the obvious image for a page like this and it would have been a
 * fabricated record — invented claims figures and engagement rates,
 * rendered to look like a real report, on a page whose whole argument
 * is that nobody in this market publishes real ones. The caption
 * under each photograph says what it is for the same reason.
 *
 * Every one carries a caption rather than floating free, because an
 * uncaptioned photograph of a person on a B2B page reads as stock.
 */
interface FigureProps {
  src: string;
  alt: string;
  caption: string;
  /** Only the first image on the page should load eagerly. */
  priority?: boolean;
  className?: string;
}

function Figure({ src, alt, caption, priority, className }: FigureProps) {
  return (
    <figure className={className}>
      <div className="overflow-hidden rounded-lg border border-rule bg-paper-sunken">
        <Image
          src={src}
          alt={alt}
          // The real dimensions of the files in public/hmo. Declared
          // rather than inferred so the browser reserves the right
          // box before the bytes arrive — on the slow connections
          // this page is about, a wrong ratio here is a visible jump.
          width={1600}
          height={1062}
          priority={priority}
          // Explicit `sizes` matters more here than on most pages:
          // this one argues that a member's connection is the binding
          // constraint, and shipping a 2048px file to a phone on 2G
          // while making that argument would be its own answer.
          sizes="(max-width: 768px) 100vw, (max-width: 1180px) 90vw, 820px"
          quality={72}
          className="h-auto w-full"
        />
      </div>
      <figcaption className="mt-3 text-[13px] leading-relaxed text-ink-faint">
        {caption}
      </figcaption>
    </figure>
  );
}

export default function HmoPage() {
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        "@id": `${PAGE_URL}#service`,
        name: "AdimFit for health plans",
        serviceType: "Member physical activity and engagement programme",
        description: DESCRIPTION,
        url: PAGE_URL,
        provider: { "@id": `${SITE_URL}/#organization` },
        areaServed: { "@type": "Country", name: "Nigeria" },
        audience: {
          "@type": "Audience",
          audienceType:
            "Health maintenance organisations, health plans and insurers",
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${PAGE_URL}#faq`,
        mainEntity: HMO_FAQS.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${PAGE_URL}#breadcrumbs`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "AdimFit",
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "For health plans",
            item: PAGE_URL,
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
          <a
            href="#enquiry"
            className="rounded-full bg-lime px-5 py-2.5 text-[13px] font-semibold text-on-lime outline-none transition-colors hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss"
          >
            Start a pilot
          </a>
        </div>
      </header>

      {/* ── Opening ─────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-[820px] px-6 py-16 md:px-8 md:py-24">
        <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-moss">
          For HMOs and health plans
        </p>
        <h1 className="mt-6 text-[2.2rem] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-[3rem]">
          {HMO_PAGE.h1}
        </h1>
        <div className="mt-8 space-y-5">
          {OPENING.map((paragraph) => (
            <p
              key={paragraph.slice(0, 32)}
              className="text-[17px] leading-[1.7] text-ink-muted"
            >
              {paragraph}
            </p>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <a
            href="#enquiry"
            className="inline-flex items-center rounded-full bg-lime px-7 py-3.5 text-[15px] font-semibold text-on-lime outline-none transition-colors hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss"
          >
            Start a {PILOT_WEEKS}-week pilot
          </a>
          <Link
            href={`/research/${NIGERIA_ARTICLE.slug}`}
            className="inline-flex items-center rounded-full border border-rule px-7 py-3.5 text-[15px] font-medium text-ink-muted outline-none transition-colors hover:border-moss hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
          >
            Read the evidence first
          </Link>
        </div>

        <Figure
          priority
          className="mt-16"
          src="/hmo/morning-walk.webp"
          alt="A woman walking along a quiet residential street in Lagos in early morning light."
          caption="The member this is for is not a gym member. Nigerian physical inactivity doubled in twenty-five years, and the gains in both the mortality and the cost data are steepest among the people doing least."
        />
      </section>

      {/* ── The burden ──────────────────────────────────────────── */}
      <section className="border-y border-rule bg-paper-sunken">
        <div className="mx-auto w-full max-w-[1180px] px-6 py-16 md:px-8 md:py-20">
          <h2 className="max-w-2xl text-[1.8rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2.1rem]">
            The pressure on your pool is not abstract
          </h2>
          <div className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {BURDEN.map((stat) => (
              <div key={stat.label}>
                <p className="font-mono text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-moss tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-3 text-[15px] font-medium leading-snug text-ink">
                  {stat.label}
                </p>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                  {stat.note}
                </p>
                <a
                  href={hmoSource(stat.sourceId).url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="mt-3 inline-block font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint underline decoration-rule underline-offset-4 outline-none transition-colors hover:text-moss focus-visible:ring-2 focus-visible:ring-moss"
                >
                  Source
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── What we claim, and how sure we are ──────────────────── */}
      <section className="mx-auto w-full max-w-[900px] px-6 py-16 md:px-8 md:py-24">
        <h2 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2.1rem]">
          Three things this buys you, labelled by how sure we are
        </h2>
        <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-ink-muted">
          Most wellness pitches present every benefit at the same
          confidence. These are not at the same confidence, and
          pretending otherwise is how the category lost its credibility
          with the people who actually model risk.
        </p>

        <div className="mt-12 space-y-10">
          {PILLARS.map((pillar) => (
            <article
              key={pillar.id}
              className="rounded-lg border border-rule p-7 sm:p-9"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
                  {pillar.kicker}
                </span>
                <span className="rounded-full border border-rule px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                  {pillar.confidence}
                </span>
              </div>
              <h3 className="mt-4 text-[1.35rem] font-semibold leading-snug tracking-[-0.02em] text-ink">
                {pillar.title}
              </h3>
              <p className="mt-4 text-[16px] leading-[1.7] text-ink-muted">
                {pillar.body}
              </p>
              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
                {pillar.sources.map((id) => (
                  <a
                    key={id}
                    href={hmoSource(id).url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint underline decoration-rule underline-offset-4 outline-none transition-colors hover:text-moss focus-visible:ring-2 focus-visible:ring-moss"
                  >
                    {hmoSource(id).label.split(".")[0].slice(0, 44)}
                  </a>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ── The inconvenient evidence ───────────────────────────── */}
      <section className="border-y border-rule bg-paper-sunken">
        <div className="mx-auto w-full max-w-[820px] px-6 py-16 md:px-8 md:py-24">
          <h2 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2.1rem]">
            {HONEST_PART.heading}
          </h2>
          <div className="mt-8 space-y-5">
            {HONEST_PART.body.map((paragraph) => (
              <p
                key={paragraph.slice(0, 32)}
                className="text-[16px] leading-[1.75] text-ink-muted"
              >
                {paragraph}
              </p>
            ))}
          </div>
          <p className="mt-8 border-l-2 border-moss pl-6 text-[16px] leading-[1.7] text-ink">
            {HONEST_PART.conclusion}
          </p>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            {HONEST_PART.sources.map((id) => (
              <a
                key={id}
                href={hmoSource(id).url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="text-[13px] text-ink-muted underline decoration-rule underline-offset-4 outline-none transition-colors hover:text-moss focus-visible:ring-2 focus-visible:ring-moss"
              >
                {hmoSource(id).label.split(".")[0]}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ── Limits ──────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-[900px] px-6 py-16 md:px-8 md:py-24">
        <h2 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2.1rem]">
          What AdimFit will not do
        </h2>
        <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-ink-muted">
          Here rather than in a contract annexe, because each of these
          would otherwise be discovered in month four.
        </p>
        <div className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2">
          {LIMITS.map((limit) => (
            <div key={limit.title}>
              <h3 className="text-[16px] font-semibold leading-snug text-ink">
                {limit.title}
              </h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-ink-muted">
                {limit.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Reach ───────────────────────────────────────────────── */}
      <section className="border-y border-rule">
        <div className="mx-auto grid w-full max-w-[1180px] items-center gap-10 px-6 py-14 md:grid-cols-2 md:gap-14 md:px-8 md:py-20">
          <div>
            <h2 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.02em]">
              {REACH.heading}
            </h2>
            <p className="mt-4 text-[16px] leading-[1.7] text-ink-muted">
              {REACH.body}
            </p>
            <a
              href={hmoSource(REACH.sourceId).url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="mt-4 inline-block font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint underline decoration-rule underline-offset-4 outline-none transition-colors hover:text-moss focus-visible:ring-2 focus-visible:ring-moss"
            >
              Source
            </a>
          </div>
          <Figure
            src="/hmo/the-phone-they-have.webp"
            alt="A man in his late thirties in a Lagos apartment, holding a scuffed older Android phone with its screen dark."
            caption="Roughly 37% of Nigerian mobile connections were still 2G at the end of 2025. A web app opens from a link; a 60MB download does not."
          />
        </div>
      </section>

      {/* ── Pilot ───────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-[900px] px-6 py-16 md:px-8 md:py-24">
        <h2 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2.1rem]">
          {PILOT.heading}
        </h2>
        <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-ink-muted">
          {PILOT.body}
        </p>

        <Figure
          className="mt-12"
          src="/hmo/no-gym-required.webp"
          alt="A woman partway through a bodyweight squat on a mat in her living room, late afternoon light."
          caption="A gym benefit reaches people who already exercise. The cohort worth targeting is the one with no gym, no equipment and no habit yet — which is also where the claims risk sits."
        />

        <ol className="mt-12 space-y-8">
          {PILOT.steps.map((step, index) => (
            <li key={step.title} className="flex gap-6">
              <span className="mt-0.5 font-mono text-[13px] tabular-nums text-moss">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0">
                <h3 className="text-[16px] font-semibold leading-snug text-ink">
                  {step.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-12 rounded-lg border border-rule bg-paper-sunken p-7 sm:p-9">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
            What gets measured
          </h3>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {KPIS.map((kpi) => (
              <li key={kpi} className="flex gap-3">
                <span
                  aria-hidden
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-moss/50"
                />
                <span className="text-[14px] leading-relaxed text-ink-muted">
                  {kpi}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── The flow ────────────────────────────────────────────── */}
      <section
        id="enquiry"
        className="scroll-mt-8 border-y border-rule bg-paper-sunken"
      >
        <div className="mx-auto w-full max-w-[820px] px-6 py-16 md:px-8 md:py-24">
          <h2 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2.1rem]">
            Five questions, then a person replies
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-muted">
            Each one changes what we send back, which is why there are
            five rather than a contact box. No sequence, no newsletter,
            no demo request that turns into a sales cadence.
          </p>
          <div className="mt-10">
            <HmoEnquiryFlow />
          </div>
        </div>
      </section>

      {/* ── FAQ ─────────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-[820px] px-6 py-16 md:px-8 md:py-24">
        <h2 className="text-[1.8rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2.1rem]">
          Questions a medical director asks
        </h2>
        <div className="mt-10 divide-y divide-rule border-y border-rule">
          {HMO_FAQS.map((item) => (
            <details key={item.question} className="group py-6">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 outline-none focus-visible:ring-2 focus-visible:ring-moss">
                <h3 className="text-[16px] font-medium leading-snug text-ink">
                  {item.question}
                </h3>
                <span
                  aria-hidden
                  className="mt-1 font-mono text-[13px] text-ink-faint transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* ── Sources ─────────────────────────────────────────────── */}
      <section className="border-t border-rule bg-paper-sunken">
        <div className="mx-auto w-full max-w-[820px] px-6 py-14 md:px-8 md:py-16">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
            Everything on this page, sourced
          </h2>
          <ol className="mt-6 space-y-3">
            {HMO_SOURCES.map((source, index) => (
              <li key={source.id} className="flex gap-4">
                <span className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-faint">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="text-[13px] leading-snug text-ink-muted underline decoration-rule underline-offset-4 outline-none transition-colors hover:text-moss focus-visible:ring-2 focus-visible:ring-moss"
                >
                  {source.label}
                </a>
              </li>
            ))}
          </ol>

          <div className="mt-10 flex flex-wrap gap-3">
            <Link
              href={`/research/${NIGERIA_ARTICLE.slug}`}
              className="inline-flex items-center rounded-full border border-rule bg-paper px-6 py-2.5 text-[13px] font-medium text-ink-muted outline-none transition-colors hover:border-moss hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
            >
              The full evidence review
            </Link>
            <Link
              href="/privacy"
              className="inline-flex items-center rounded-full border border-rule bg-paper px-6 py-2.5 text-[13px] font-medium text-ink-muted outline-none transition-colors hover:border-moss hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
            >
              How member data is handled
            </Link>
          </div>

          <p className="mt-10 max-w-2xl text-[12px] leading-relaxed text-ink-faint">
            AdimFit provides general fitness guidance and is not a
            substitute for medical advice. Nothing on this page is a
            financial projection, an actuarial opinion, or a
            representation that any outcome will be achieved. Figures
            attributed to insurers are observational and company-reported
            unless stated otherwise, and are quoted as associations
            rather than causes.
          </p>
        </div>
      </section>
    </div>
  );
}
