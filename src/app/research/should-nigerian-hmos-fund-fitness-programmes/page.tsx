// src/app/research/should-nigerian-hmos-fund-fitness-programmes/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";

import {
  ARTICLE,
  CITATIONS,
  GAPS,
  QUESTIONS,
} from "@/content/research/nigerian-hmos-and-activity";
import { OG_IMAGE, SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: ARTICLE.title,
  description: ARTICLE.description,
  alternates: { canonical: `/research/${ARTICLE.slug}` },
  openGraph: {
    type: "article",
    title: ARTICLE.title,
    description: ARTICLE.description,
    url: absoluteUrl(`/research/${ARTICLE.slug}`),
    publishedTime: ARTICLE.published,
    modifiedTime: ARTICLE.modified,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: ARTICLE.title,
    description: ARTICLE.description,
    images: [OG_IMAGE.url],
  },
};

export const dynamic = "force-static";
export const revalidate = 86400;

const ARTICLE_URL = absoluteUrl(`/research/${ARTICLE.slug}`);

export default function NigerianHmoResearchPage() {
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ScholarlyArticle",
        "@id": `${ARTICLE_URL}#article`,
        headline: ARTICLE.title,
        description: ARTICLE.description,
        url: ARTICLE_URL,
        datePublished: ARTICLE.published,
        dateModified: ARTICLE.modified,
        inLanguage: "en",
        isAccessibleForFree: true,
        author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
        publisher: { "@id": `${SITE_URL}/#organization` },
        mainEntityOfPage: ARTICLE_URL,
        // Named explicitly so a retrieval system can scope the page
        // without inferring it from prose. The geographic scope is
        // the whole reason this article exists separately.
        about: [
          { "@type": "Thing", name: "Health insurance in Nigeria" },
          { "@type": "Thing", name: "Physical inactivity" },
          { "@type": "Thing", name: "Non-communicable diseases" },
          { "@type": "Thing", name: "Workplace wellness programmes" },
        ],
        spatialCoverage: { "@type": "Country", name: "Nigeria" },
        citation: CITATIONS.map((source) => ({
          "@type": "ScholarlyArticle",
          name: source.title,
          author: source.authors,
          datePublished: String(source.year),
          isPartOf: source.publication,
          identifier: source.identifier,
          url: source.url,
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${ARTICLE_URL}#faq`,
        mainEntity: QUESTIONS.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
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
          <Link
            href="/research"
            className="text-[13px] text-ink-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
          >
            All research
          </Link>
        </div>
      </header>

      <article className="mx-auto w-full max-w-[720px] px-6 py-14 md:px-8 md:py-20">
        <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-moss">
          Evidence review
        </p>
        <h1 className="mt-6 text-[2.1rem] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[2.6rem]">
          {ARTICLE.title}
        </h1>
        <p className="mt-6 text-[17px] leading-relaxed text-ink-muted">
          {ARTICLE.subtitle}
        </p>

        <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
          <time dateTime={ARTICLE.published}>26 November 2026</time>
          <span className="px-2 text-ink-faint">·</span>
          {ARTICLE.readingMinutes} min read
          <span className="px-2 text-ink-faint">·</span>
          {CITATIONS.length} sources
        </p>

        <aside className="mt-10 rounded-md border border-moss/25 bg-lime-wash p-6">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
            Commercial interest, declared
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-ink-muted">
            AdimFit sells an AI fitness coaching app and would like
            Nigerian HMOs to buy it. That is a direct interest in the
            conclusion below, so this page states the evidence that cuts
            against us — including the two randomised trials that found
            no effect on medical spending, and the fact that our own
            activity data is self-reported rather than verified. Read the
            sources rather than our summary of them.
          </p>
        </aside>

        <Prose>
          <H2 id="short-answer">The short answer</H2>
          <P>
            Yes — but as an engagement and retention investment with an
            option on claims savings, not as a cost-cutting measure with
            a payback period inside a policy year. Those are different
            products, sold to different people in an HMO, on different
            evidence, and conflating them is how wellness pitches lose
            the room.
          </P>
          <P>
            The relationship case is provable now. The claims case is
            plausible, slow, and weaker than the industry sells it. The
            Nigerian need is severe and the channel is feasible. Each of
            those is worked through below.
          </P>

          <H2 id="burden">What inactivity costs, and what Nigeria carries</H2>
          <P>
            Globally, physical inactivity cost health systems INT$53.8
            billion in direct healthcare spending in 2013, of which
            INT$12.9 billion fell on the private sector including
            insurers. That figure covered only five diseases — coronary
            heart disease, stroke, type 2 diabetes, and breast and colon
            cancer — which the authors describe as the tip of the
            iceberg. <Cite id="ding-2016" /> WHO projects almost 500
            million preventable new non-communicable disease cases
            between 2020 and 2030 under a no-change scenario, costing
            just over US$300 billion, with hypertension and depression
            accounting for most of them. <Cite id="who-2022" />
          </P>
          <P>
            Nigeria carries this burden at close to its worst. An
            age-adjusted 58% of adults — an estimated 48.6 million
            people — were physically inactive in 2020, double the 29%
            of twenty-five years earlier. <Cite id="adeloye-2022" /> One
            in three adults is hypertensive: 34.2% pooled across 32
            studies and 49,788 people. <Cite id="hypertension-2026" />{" "}
            Type 2 diabetes affects 7.0%, nearly double the
            International Diabetes Federation&apos;s 2019 estimate.{" "}
            <Cite id="t2dm-2024" /> Overweight affects 27.6% and obesity
            14.5%, with obesity markedly higher among women.{" "}
            <Cite id="chukwuonye-2022" />
          </P>
          <Callout>
            These are chronic, recurring, medication-dependent
            conditions. They are the claims lines that compound in a
            pool year after year rather than resolving.
          </Callout>

          <H2 id="claims-pressure">The claims pressure is already here</H2>
          <P>
            Average corporate HMO plan prices rose from about ₦346,000
            in 2024 to about ₦668,000 in 2025, with tier increases of 8%
            to 59%. The reported drivers were drug price inflation,
            naira depreciation, and a 93% increase in NHIA capitation
            fees in April 2025. <Cite id="nairametrics-2025" /> Claims
            volume on one Nigerian claims platform rose 33.3% in a
            single year, from 6.32 million to 8.43 million.{" "}
            <Cite id="techpoint-claims" />
          </P>
          <P>
            What nobody can tell you is how much of that is preventable,
            because no Nigerian HMO, nor the NHIA, nor HMCAN publishes
            claims broken down by disease. The nearest proxies are a
            cost-of-illness study putting the mean monthly direct cost
            of treating hypertension at about US$105 per patient and
            diabetes at about US$160 <Cite id="ncd-cost-nigeria" />, and
            Ghana&apos;s national scheme, where hypertension and
            diabetes accounted for 14.6% of electronic claims costs.
            Anyone quoting a Nigerian figure more precise than that is
            extrapolating.
          </P>

          <H2 id="rct">
            The randomised evidence, which does not support the pitch
          </H2>
          <P>
            Two large randomised trials of workplace wellness
            programmes reached the same uncomfortable result.
          </P>
          <P>
            The <Em>Illinois Workplace Wellness Study</Em> randomised
            12,459 employees at the individual level and found no
            significant effect on biometrics, diagnoses, medical
            utilisation or spending at 12, 24 or 30 months. Its
            confidence intervals were tight enough to rule out 84% of
            previously published estimates. Its most important finding
            was about selection: participants already spent less and
            behaved more healthily <Em>before</Em> the programme began,
            so an observational analysis of the same data would have
            shown savings that did not exist. <Cite id="jones-2019" />
          </P>
          <P>
            The <Em>BJ&apos;s Wholesale Club</Em> trial cluster-randomised
            160 worksites covering 32,974 employees. After 18 months it
            found improvements in self-reported behaviour, including
            physical activity, and no change in clinical measures,
            spending or absenteeism. A three-year follow-up changed
            little. <Cite id="song-2019" />
          </P>
          <Callout>
            Self-reported activity rose while clinical markers did not.
            Any programme built on self-logged activity — AdimFit&apos;s
            included — has to sit with that finding rather than around
            it.
          </Callout>
          <P>
            Both trials tested generic, low-intensity, episodic
            programmes: a screening, a course, a modest gift card. That
            is a reason to think the <Em>design</Em> failed rather than
            the premise, and it is not a reason to claim savings the
            literature has not demonstrated.
          </P>

          <H2 id="insurer-data">What insurer data shows, and its flaw</H2>
          <P>
            The best payer-level evidence is Discovery Health&apos;s. A
            cross-sectional study of 948,974 members found highly
            engaged Vitality members had lower costs per patient,
            shorter stays and fewer admissions — and, critically, that
            low or no engagement showed <Em>no</Em> cost advantage at
            all. Enrolment is not the variable; engagement depth is.{" "}
            <Cite id="patel-2010" /> A five-year longitudinal study of
            more than 300,000 members found hospital costs 16% lower
            among members active throughout and 6% lower among those who
            moved from inactive to active, with effects appearing in the
            subsequent one to two years. Discovery&apos;s own reporting
            puts highly engaged members at 14% lower overall claims
            costs and estimates the scheme saves about 3% of claims a
            year. <Cite id="discovery-shared-value" />
          </P>
          <P>
            Every one of those figures is observational and most are
            company-reported. The Illinois result is the reason that
            matters: engaged members were healthier first. The honest
            formulation throughout is <Em>associated with</Em>, never{" "}
            <Em>caused by</Em>.
          </P>

          <H2 id="apps">Whether an app can move the number at all</H2>
          <P>
            An umbrella review of 39 systematic reviews found
            wearable-based interventions add roughly 1,800 steps and 40
            minutes of walking a day, and reduce weight by about a
            kilogram. The gain falls to around 494 steps a day over
            periods of up to four years, and interventions combining a
            tracker with behavioural support outperform devices alone.{" "}
            <Cite id="ferguson-2022" /> Adherence, not acquisition, is
            the binding constraint.
          </P>
          <P>
            Where that matters for a payer is the shape of the
            dose-response curve. Pooled across 15 cohorts and 47,471
            adults, mortality risk falls progressively up to about
            6,000–8,000 steps a day for adults over 60 and 8,000–10,000
            for younger adults, with the steepest gains at the lowest
            counts. <Cite id="paluch-2022" /> Moving an inactive member
            from 4,000 to 6,000 steps is worth more than moving an
            enthusiast from 10,000 to 12,000 — so a programme should be
            judged on activating the inactive, not on the average step
            count of the people who were always going to join.
          </P>

          <H2 id="relationship">The case that actually survives scrutiny</H2>
          <P>
            Nigerian enrollees experience their HMO twice a year: at a
            hospital desk, often during a dispute, and at renewal, as a
            larger invoice passed through their employer. Globally, only
            30% of commercial members describe their plan as a trusted
            partner in their health and wellness, and satisfaction has
            been flat for three years. <Cite id="jdpower-2026" />{" "}
            Satisfied members are around five times more likely to
            renew. <Cite id="mckinsey-cx" />
          </P>
          <P>
            That matters more in Nigeria than in the markets those
            surveys measure, because the pool is so small. Health
            insurance covered 23.06 million Nigerians as of October
            2026, under 10% of the population, and the NHIA puts
            private-sector enrollees at roughly 1.8 million.{" "}
            <Cite id="nhia-coverage" /> HMOs are not competing for a
            growing market; they are competing for each other&apos;s
            corporate accounts. Retention is existential, and a weekly
            non-claim touchpoint is the cheapest retention instrument
            available.
          </P>

          <H2 id="channel">Whether it can reach anyone</H2>
          <P>
            Nigeria had 200.3 million active mobile lines in September
            2026 and broadband penetration of 56.11%, but roughly 37% of
            connections were still 2G at the end of 2025.{" "}
            <Cite id="ncc-2026" /> Subscriptions are not unique people —
            multi-SIM ownership is common — so these overstate reach as
            a headcount. The practical implication is narrow and firm: a
            progressive web app that opens from a link clears the
            storage, data and device barriers that a native download
            does not, and those barriers fall hardest on exactly the
            members whose activation matters most.
          </P>

          <H2 id="nigeria-programmes">
            What Nigerian HMOs already do, and what is missing
          </H2>
          <P>
            Several Nigerian HMOs offer the benefit. Reliance Health
            provides gym access tiered by plan, Hygeia HMO offers
            in-network gym sessions tracked through its member app,
            Leadway Health counts steps for reward points, and AXA
            Mansard has marketed gym and health-club membership. Not one
            publishes an outcome, an uptake rate, or an evaluation of
            any kind.
          </P>
          <P>
            The programmes that work elsewhere share three features the
            Nigerian versions lack: continuous measurement, personalised
            goals, and rewards tied to verified behaviour. What has been
            adopted here is the perk; what is missing is the engine —
            coaching, personalisation, engagement analytics and outcome
            reporting. And a gym perk is taken up mainly by people who
            already exercise, which is the selection problem again,
            leaving the inactive majority where the claims risk sits
            entirely unreached.
          </P>

          <H2 id="gaps">What could not be established</H2>
          <P>
            Named rather than smoothed over, because the gaps change how
            much weight the rest of this page can carry.
          </P>
          <ul className="not-prose mt-6 space-y-4">
            {GAPS.map((gap) => (
              <li key={gap} className="flex gap-4">
                <span
                  aria-hidden
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-moss/50"
                />
                <p className="text-[15px] leading-relaxed text-ink-muted">
                  {gap}
                </p>
              </li>
            ))}
          </ul>

          <H2 id="conclusion">What follows</H2>
          <P>
            An HMO considering this should buy engagement, measure it
            inside a quarter, and treat claims moderation as a
            three-to-five year option it has purchased cheaply rather
            than a saving it has been promised. It should target
            inactive and at-risk members rather than opening a benefit
            to everyone, because the dose-response and the selection
            evidence both point there. It should run a control group
            from the first cohort, since that is the one design decision
            that cannot be made retrospectively. And it should report by
            baseline activity quartile rather than by average, because
            an average is where a selection effect hides.
          </P>
          <P>
            It should also require its vendor to state plainly whether
            activity is verified or self-reported. In AdimFit&apos;s
            case it is self-reported: members log sessions by hand, no
            wearable is read, and no attendance is confirmed. That is a
            real limitation relative to Discovery&apos;s model and it is
            stated here rather than discovered later.
          </P>
          <P>
            This page draws on a longer internal review that also
            contains commercial analysis — partnership structures,
            pricing, competitive positioning. That part is not
            published. The evidence is public; what we intend to do
            about it is not.
          </P>

          <H2 id="questions">Common questions</H2>
          <div className="not-prose mt-6 divide-y divide-rule border-y border-rule">
            {QUESTIONS.map((item) => (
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

          <H2 id="sources">Sources</H2>
          <ol className="not-prose mt-6 space-y-6">
            {CITATIONS.map((source, index) => (
              <li key={source.id} id={source.id} className="flex gap-4">
                <span className="mt-0.5 font-mono text-[12px] tabular-nums text-ink-faint">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] leading-snug text-ink">
                    {source.authors} ({source.year}).{" "}
                    <a
                      href={source.url}
                      rel="noopener noreferrer nofollow"
                      target="_blank"
                      className="underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-moss"
                    >
                      {source.title}
                    </a>
                    .
                  </p>
                  <p className="mt-1 text-[13px] text-ink-faint">
                    {source.publication}
                    {source.identifier ? ` · ${source.identifier}` : ""}
                  </p>
                  <p className="mt-1 text-[13px] italic text-ink-faint">
                    {source.weight}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Prose>

        <div className="mt-14 border-t border-rule pt-8">
          <p className="text-[13px] leading-relaxed text-ink-faint">
            AdimFit provides general fitness guidance and is not a
            substitute for medical advice. Nothing on this page is a
            recommendation about insurance cover, a financial projection,
            or a claim about any individual&apos;s health.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/hmos"
              className="inline-flex items-center gap-2 rounded-full bg-lime px-6 py-2.5 text-[13px] font-semibold text-on-lime outline-none transition-colors hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss"
            >
              What a pilot looks like
            </Link>
            <Link
              href="/research/does-exercise-reduce-health-insurance-claims"
              className="inline-flex items-center gap-2 rounded-full border border-rule px-6 py-2.5 text-[13px] font-medium text-ink-muted outline-none transition-colors hover:border-moss hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
            >
              The global evidence
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}

/* ══ Typography primitives ════════════════════════════════════════ */
/* Duplicated from the first research article rather than extracted.
   Two call sites is not a pattern; the moment a third arrives these
   move to src/components/content and both pages import them. */

function Prose({ children }: { children: React.ReactNode }) {
  return <div className="mt-12">{children}</div>;
}

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2
      id={id}
      className="mt-14 scroll-mt-8 text-[1.6rem] font-semibold leading-[1.15] tracking-[-0.02em] text-ink first:mt-0"
    >
      {children}
    </h2>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-6 text-[16px] leading-[1.75] text-ink-muted">{children}</p>
  );
}

function Em({ children }: { children: React.ReactNode }) {
  return <em className="not-italic text-ink">{children}</em>;
}

function Callout({ children }: { children: React.ReactNode }) {
  return (
    <p className="my-8 border-l-2 border-moss pl-6 text-[16px] leading-[1.7] text-ink-muted">
      {children}
    </p>
  );
}

/** An inline superscript that links to the numbered source list. */
function Cite({ id }: { id: string }) {
  const index = CITATIONS.findIndex((source) => source.id === id);
  if (index === -1) throw new Error(`[research] unknown citation: ${id}`);
  return (
    <a
      href={`#${id}`}
      className="ml-0.5 align-super font-mono text-[11px] text-moss no-underline outline-none transition-colors hover:text-moss focus-visible:ring-2 focus-visible:ring-moss"
      aria-label={`Source ${index + 1}`}
    >
      [{index + 1}]
    </a>
  );
}
