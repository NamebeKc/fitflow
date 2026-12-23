// src/app/about/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";

import { OG_IMAGE, SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";
import { entityUrls } from "@/lib/social";
import { GUARANTEE_DAYS, PLANS } from "@/lib/plan-catalogue";

/**
 * ── WHO IS BEHIND THE ADVICE ────────────────────────────────────────
 * The site had no About page at all, which is the gap an SEO audit
 * scores as "Content Trust: 0" and the gap a sceptical reader
 * notices first on a product that tells them how to exercise.
 *
 * ── IT MATTERS MORE HERE THAN ON MOST SITES ─────────────────────────
 * Fitness is YMYL — "your money or your life" in Google's quality
 * guidelines — the category where authorship and accountability are
 * weighed hardest, because bad advice has consequences. It is also
 * the page an assistant reads when somebody asks "who makes AdimFit,
 * is it any good", and that answer is currently assembled from
 * whatever a crawler can infer.
 *
 * ── SO IT LEADS WITH THE LIMITS ─────────────────────────────────────
 * The section that says what AdimFit is not comes before the section
 * that says what it does. That is not modesty — it is the only part
 * of this page a competitor cannot copy, and it is the part that
 * makes the rest believable. Every limit named here is one the
 * product actually holds itself to in code: the claim boundary in
 * `/trainers`, the wearable decision in `lib/workouts.ts`, the
 * onboarding claims audit in `lib/onboarding-script.ts`.
 *
 * NO METRICS ON THIS PAGE. Account counts and revenue decay, and a
 * public page carrying a number from six months ago is worse than
 * one carrying none.
 *
 * NO CLAIMED FITNESS CREDENTIAL, because there is not one. The guides
 * are credited to the organisation and cite their sources, and this
 * page says plainly that the coaching is built from published
 * evidence rather than from a certification. An invented credential
 * on health content is a liability as well as a lie.
 * ─────────────────────────────────────────────────────────────────────
 */

export const dynamic = "force-static";
export const revalidate = 86400;

const TITLE = "About AdimFit — who builds it, and what it will not do";
const DESCRIPTION =
  "AdimFit is an AI fitness coach built in Lagos by Lush Techdia. What it does, what it deliberately does not do, and how the coaching is put together.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: {
    type: "website",
    title: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/about"),
    images: [OG_IMAGE],
  },
};

/** What the product will not do, and why. Each one is load-bearing. */
const LIMITS = [
  {
    title: "It does not watch you train",
    body: "No camera, no form correction, no rep counting from video. The coach knows what you tell it you did. Anything that claims to judge your squat depth from a phone camera is making a much bigger promise than it can keep.",
  },
  {
    title: "It does not read a watch, a tracker or a health app",
    body: "This is permanent rather than a gap waiting to be filled. A web app cannot read a phone's pedometer in the background; Google Fit's REST API is being retired; and Strava's API policy explicitly bars its data from being processed by AI systems. So you type what you did, which takes about fifteen seconds and reflects what actually happened rather than what a sensor inferred.",
  },
  {
    title: "It does not count calories from a photograph",
    body: "That technology is not reliable enough to build a deficit on, and a wrong number is worse than no number.",
  },
  {
    title: "It is not a doctor, and it does not pretend to be",
    body: "The coach stops a session outright on chest pain, dizziness, numbness or unusual breathlessness and tells you to seek medical attention. It will not program around an injury it has not been told about, and it will not give numeric targets to somebody whose description suggests disordered eating.",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="min-h-dvh bg-paper text-ink antialiased">
      <StructuredData />

      <header className="border-b border-rule">
        <div className="mx-auto flex w-full max-w-[1180px] items-center justify-between px-6 py-6 md:px-8">
          <Link
            href="/"
            className="outline-none focus-visible:ring-2 focus-visible:ring-moss"
            aria-label="AdimFit home"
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
            href="/#auth"
            className="rounded-full bg-lime px-5 py-2.5 text-[14px] font-semibold text-on-lime transition-colors hover:bg-lime-press"
          >
            Start this week
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[760px] px-6 py-16 md:px-8 md:py-20">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
          About
        </p>
        <h1 className="mt-4 text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[42px]">
          An AI fitness coach built in Lagos, for people whose weeks keep
          getting interrupted
        </h1>
        <p className="mt-6 text-[17px] leading-relaxed text-ink-muted">
          AdimFit is made by{" "}
          <strong className="font-medium text-ink">Lush Techdia</strong>, a
          small company in Surulere, Lagos. It started because the fitness
          apps available here were built for somewhere else — for people with
          a commercial gym, a smartwatch, and a week that goes to plan.
        </p>

        <Section heading="What it actually is">
          <p>
            A coach you talk to, that remembers. You tell it what you trained,
            how long, and how hard it felt; it writes the next session from
            that, naming the movements in plain words and attaching a demo
            video to the common ones. When you miss four days it picks up from
            where you are rather than from where the plan said you would be.
          </p>
          <p>
            It runs in a browser — nothing to install — and it works with a
            full gym, a pair of dumbbells, or a floor. It will not prescribe
            equipment you have told it you do not own.
          </p>
        </Section>

        <Section heading="What it will not do">
          <p>
            This list is here first because it is the part worth reading. Every
            item is a decision rather than a roadmap entry.
          </p>
          <dl className="mt-6 space-y-6">
            {LIMITS.map((limit) => (
              <div key={limit.title}>
                <dt className="text-[16px] font-semibold text-ink">
                  {limit.title}
                </dt>
                <dd className="mt-2 text-[15px] leading-relaxed text-ink-muted">
                  {limit.body}
                </dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section heading="Where the coaching comes from">
          <p>
            Nobody at AdimFit is a certified personal trainer, and the guides
            are published under the company name rather than a personal
            byline for that reason. What the coaching is built from is
            published evidence — training principles with research behind
            them, applied to what you have actually logged.
          </p>
          <p>
            When the evidence does not favour us we publish that too. The{" "}
            <Link
              href="/research"
              className="underline underline-offset-4 hover:text-ink"
            >
              research section
            </Link>{" "}
            carries sourced reviews of the claims this product makes, including
            a correction to a figure we had quoted wrongly for ten days. A
            page that only cites the studies that help is marketing wearing a
            lab coat.
          </p>
        </Section>

        <Section heading="How it is paid for">
          <p>
            Subscriptions, and nothing else. There is no advertising, no data
            sold to anyone, and no free tier funded by something you cannot
            see. The first week is {PLANS.weekly_ngn.display} in Nigeria or{" "}
            {PLANS.weekly_usd.display} elsewhere, you can cancel any time, and
            any charge is refundable for {GUARANTEE_DAYS} days on request.
          </p>
          <p>
            Your training log is yours. It is visible to you alone unless you
            connect a trainer, gym or health plan to it yourself — and your
            employer can never see it, with or without your agreement. The{" "}
            <Link
              href="/privacy"
              className="underline underline-offset-4 hover:text-ink"
            >
              privacy policy
            </Link>{" "}
            states exactly what each of those can and cannot see.
          </p>
        </Section>

        <Section heading="Getting in touch">
          <p>
            <a
              href="mailto:support@adimfit.com"
              className="underline underline-offset-4 hover:text-ink"
            >
              support@adimfit.com
            </a>{" "}
            reaches a person. If you train people for a living, there is a{" "}
            <Link
              href="/trainers"
              className="underline underline-offset-4 hover:text-ink"
            >
              partner programme
            </Link>{" "}
            that pays a share of what your clients pay.
          </p>
        </Section>

        <div className="mt-14 rounded-lg border border-rule bg-paper-raised p-7">
          <h2 className="text-[18px] font-semibold tracking-[-0.02em]">
            Try it for a week
          </h2>
          <p className="mt-2.5 text-[15px] leading-relaxed text-ink-muted">
            {PLANS.weekly_ngn.display} in Nigeria, {PLANS.weekly_usd.display}{" "}
            elsewhere. Cancel in two taps.
          </p>
          <a
            href="/#auth"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3 text-[15px] font-semibold text-on-lime transition-colors hover:bg-lime-press"
          >
            Start this week
          </a>
        </div>
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto w-full max-w-[1180px] px-6 py-10 md:px-8">
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-ink-muted">
            <Link href="/" className="transition-colors hover:text-ink">
              Home
            </Link>
            <Link href="/guides" className="transition-colors hover:text-ink">
              Guides
            </Link>
            <Link href="/research" className="transition-colors hover:text-ink">
              Research
            </Link>
            <Link href="/trainers" className="transition-colors hover:text-ink">
              For trainers
            </Link>
            <Link href="/pricing" className="transition-colors hover:text-ink">
              Pricing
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

function Section({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-12">
      <h2 className="text-[22px] font-semibold tracking-[-0.025em]">
        {heading}
      </h2>
      <div className="mt-4 space-y-4 text-[16px] leading-relaxed text-ink-muted">
        {children}
      </div>
    </section>
  );
}

/**
 * `AboutPage` wrapping the `Organization`, which is the shape a
 * retrieval system expects when answering "who is behind this".
 *
 * `sameAs` comes from `entityUrls()` — the same list the landing page
 * publishes — rather than a second copy here, so a profile added in
 * one place appears in both.
 */
function StructuredData() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${SITE_URL}/about#page`,
    url: `${SITE_URL}/about`,
    name: TITLE,
    description: DESCRIPTION,
    mainEntity: {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      legalName: "Lush Techdia",
      email: "support@adimfit.com",
      foundingLocation: {
        "@type": "Place",
        address: {
          "@type": "PostalAddress",
          addressLocality: "Lagos",
          addressCountry: "NG",
        },
      },
      sameAs: entityUrls(),
    },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        {
          "@type": "ListItem",
          position: 2,
          name: "About",
          item: `${SITE_URL}/about`,
        },
      ],
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
