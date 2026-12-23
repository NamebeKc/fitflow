// src/app/trainers/page.tsx
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Check } from "lucide-react";

import { PartnerApplyForm } from "@/components/partners/PartnerApplyForm";
import {
  formatPartnerMoney,
  PARTNER_ATTRIBUTION_DAYS,
  PARTNER_PAYOUT_MINIMUM,
  PARTNER_QUALIFY_DAYS,
  RENEWAL_SHARE_PERCENT,
  SHARE_BAND_DISPLAY,
  shareExample,
} from "@/lib/partner-terms";
import { GUARANTEE_DAYS, PLANS } from "@/lib/plan-catalogue";
import { OG_IMAGE, SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";

/**
 * ── BECOME A PARTNER ────────────────────────────────────────────────
 * Public, indexable, and the only route into the partner programme
 * now that signup is self-serve. `/partners` is the dashboard behind
 * sign-in and stays disallowed in robots; this is the front door.
 *
 * WHAT CHANGED FROM THE FIRST DRAFT OF THIS COPY, AND WHY IT MATTERED.
 * It promised recurring income in three places — "adds to your
 * monthly income", "a share every month they stay", "steady monthly
 * income instead of the month-to-month chase" — when the ledger paid
 * once per client and had no renewal hook at all. Publishing it would
 * have been a promise broken in month two, to the exact people whose
 * word the channel depends on.
 *
 * THERE IS NOW A RENEWAL SHARE, AND IT IS STILL NOT THAT PROMISE.
 * `RENEWAL_SHARE_PERCENT` pays a trainer on every renewal, but only
 * while their client is still connected to them inside the app — a
 * connection the CLIENT controls and can end in one tap. So the
 * honest sentence is "a share every month you keep coaching them",
 * never "a share every month they stay". The difference is a month of
 * work versus a link clicked once, and a trainer who reads the second
 * sentence and experiences the first stops trusting the page.
 *
 * The first payment is still the larger number, and it is still a
 * percentage: {PARTNER_SHARE_PERCENT}% of an annual subscription is
 * worth six months of a monthly one, so "push the annual plan" is a
 * better pitch than "earn a trickle forever" and it is true.
 *
 * EVERY FIGURE IS DERIVED. Not one price or share on this page is
 * typed by hand; they come from the plan catalogue through
 * `shareExample`. A partner page quoting a stale rate is a dispute.
 *
 * CLAIM BOUNDARY, as everywhere else: no form correction, no photo
 * calorie tracking, no voice input, no wearable sync. The first
 * draft said AdimFit "logs every session", which reads as automatic
 * logging. The client logs; AdimFit remembers. That distinction is
 * the product.
 */

const TITLE = "AdimFit for trainers — earn when your clients subscribe";
const DESCRIPTION = `Refer clients to AdimFit and earn ${SHARE_BAND_DISPLAY} of what they pay. Free to join, your link works immediately, and you can see every signup it brings.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/trainers" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/trainers"),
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

const BENEFITS = [
  {
    title: "Earn from the clients you cannot bill this month",
    body: "Every client who subscribes through your link pays you a share of what they pay us, whether you trained them that week or not. Keep coaching them inside AdimFit and you keep a share of every renewal too. There is no cap on how many, and no limit on how long you keep referring.",
  },
  {
    title: "Accountability that runs while you are off the clock",
    body: "AdimFit checks in between your sessions and remembers every session your client logs, rebuilding their workouts around travel, short days and whatever equipment they actually have. They arrive at your next session on plan instead of starting over.",
  },
  {
    title: "The client who cannot afford one-to-one does not disappear",
    body: "Instead of churning out of your list entirely, they move to AdimFit. You are paid for the handover, they keep training, and they are still in shape to come back to you when they can afford it.",
  },
];

export default function TrainersPage() {
  const monthly = shareExample("monthly_ngn");
  const annual = shareExample("annual_ngn_2026");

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
          href="/partners"
          className="rounded-full border border-rule px-4 py-2 text-[13px] font-medium text-ink-muted outline-none transition-colors hover:border-moss hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
        >
          Partner sign in
        </Link>
      </header>

      <main>
        {/* ── Hero ───────────────────────────────────────────────── */}
        <section className="mx-auto w-full max-w-[1180px] px-6 pb-16 pt-10 md:px-8 md:pb-24 md:pt-16">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-16">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-moss">
                For trainers and coaches
              </p>

              <h1 className="mt-6 text-[2.4rem] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[3rem]">
                Keep your clients training between sessions — and earn when
                they cannot afford one.
              </h1>

              <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-muted">
                AdimFit is the AI coach that remembers every workout your
                client logs and adapts to their real week. You refer them. We
                keep them on track. You earn{" "}
                <span className="text-ink">
                  {SHARE_BAND_DISPLAY} of what they pay
                </span>
                , and the longer the plan they pick, the more it pays.
              </p>

              {/*
                The annual number leads. It is the larger figure and
                it is the behaviour worth encouraging, which is the
                whole reason the share is a percentage.
              */}
              <dl className="mt-9 grid max-w-md grid-cols-2 gap-3">
                <Figure
                  label={`Client picks ${annual.plan.toLowerCase()}`}
                  value={annual.earns}
                  detail={`on ${annual.price}`}
                  accent
                />
                <Figure
                  label={`Client picks ${monthly.plan.toLowerCase()}`}
                  value={monthly.earns}
                  detail={`on ${monthly.price}`}
                />
              </dl>

              <p className="mt-4 max-w-md text-[13px] leading-relaxed text-ink-muted">
                That is the first payment, which is why it is worth talking
                them onto the annual plan: it pays over four times the monthly
                conversion. Confirmed once your client has been subscribed{" "}
                {PARTNER_QUALIFY_DAYS} days. After that you keep{" "}
                <span className="text-ink">
                  {RENEWAL_SHARE_PERCENT}% of every renewal
                </span>{" "}
                for as long as you are still coaching them in the app.
              </p>

              <ul className="mt-10 space-y-7">
                {BENEFITS.map((benefit) => (
                  <li key={benefit.title} className="flex gap-4">
                    <Check
                      className="mt-1 size-4 shrink-0 text-moss"
                      strokeWidth={2.5}
                      aria-hidden
                    />
                    <div>
                      <h2 className="text-[16px] font-semibold leading-snug text-ink">
                        {benefit.title}
                      </h2>
                      <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
                        {benefit.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* ── The form ───────────────────────────────────────── */}
            <div className="lg:pt-2">
              <div
                id="apply"
                className="rounded-lg border border-rule bg-paper-raised p-6 sm:p-7"
              >
                <h2 className="text-[1.3rem] font-semibold tracking-[-0.02em] text-ink">
                  Become a partner
                </h2>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
                  Free to join. Your link works the moment you finish this
                  form.
                </p>
                <div className="mt-6">
                  <PartnerApplyForm />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── How it works ───────────────────────────────────────── */}
        <section
          id="how-it-works"
          className="border-t border-rule bg-paper-sunken"
        >
          <div className="mx-auto w-full max-w-[1180px] px-6 py-16 md:px-8 md:py-20">
            <h2 className="text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
              How the revenue share works
            </h2>

            <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
              {[
                {
                  step: "01",
                  title: "You get a link",
                  body: "adimfit.com/r/your-name, generated when you sign up. Share it anywhere — WhatsApp, Instagram bio, the end of a session.",
                },
                {
                  step: "02",
                  title: "Your client starts free",
                  body: `There is no free trial — your client pays for their first week up front, which is why a signup through your link is worth something straight away. You are credited for anyone who signs up within ${PARTNER_ATTRIBUTION_DAYS} days of clicking it.`,
                },
                {
                  step: "03",
                  title: "They subscribe, you earn",
                  body: `${annual.percent}% of an annual first payment (${annual.earns}) or ${monthly.percent}% of a monthly one (${monthly.earns}).`,
                },
                {
                  step: "04",
                  title: "Coach them, keep earning",
                  body: `Turn coaching on and your clients are asked whether to connect. While one is connected you see which days they trained, set their sessions from your dashboard, and keep ${RENEWAL_SHARE_PERCENT}% of every renewal they pay.`,
                },
                {
                  step: "05",
                  title: `Confirmed at ${PARTNER_QUALIFY_DAYS} days`,
                  body: `Your dashboard shows views, signups, conversions, renewals and what you are owed. Transfers go out monthly once your balance reaches ${formatPartnerMoney(
                    PARTNER_PAYOUT_MINIMUM.NGN,
                    "NGN",
                  )}.`,
                },
              ].map((item) => (
                <li key={item.step}>
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
                    {item.step}
                  </p>
                  <h3 className="mt-3 text-[16px] font-semibold leading-snug text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
                    {item.body}
                  </p>
                </li>
              ))}
            </ol>

            {/*
              Said plainly and early rather than discovered in month
              two. A trainer who finds this out for themselves stops
              trusting every other number on the page.
            */}
            <div className="mt-12 max-w-2xl rounded-md border border-rule bg-paper-raised p-6">
              <h3 className="text-[15px] font-semibold text-ink">
                What we are not promising
              </h3>
              <ul className="mt-4 space-y-3 text-[14px] leading-relaxed text-ink-muted">
                <li>
                  <span className="text-ink">
                    The renewal share depends on you still coaching them.
                  </span>{" "}
                  Your client decides whether to connect their training to you,
                  and can disconnect whenever they like. While they are
                  connected you earn {RENEWAL_SHARE_PERCENT}% of every renewal;
                  once they are not, renewals pay nothing. This is not a
                  trailing commission on a link someone clicked a year ago.
                </li>
                <li>
                  <span className="text-ink">
                    You will not see everyone you refer.
                  </span>{" "}
                  Only the clients who agree, and never their email, their
                  weight, their measurements or anything they say to their AI
                  coach. You see which days they logged a session and what they
                  logged — self-reported, because AdimFit has nothing to check
                  it against.
                </li>
                <li>
                  <span className="text-ink">
                    It is confirmed after {PARTNER_QUALIFY_DAYS} days, not at
                    checkout.
                  </span>{" "}
                  Your client has a {GUARANTEE_DAYS}-day money-back window, so
                  a share paid the moment they subscribe is a share that can
                  be refunded out from under you. Waiting a month means what
                  lands in your dashboard is yours.
                </li>
                <li>
                  <span className="text-ink">
                    AdimFit does not watch your clients train.
                  </span>{" "}
                  No camera, no form correction, no watch or step-counter
                  sync. Your client logs their sessions; the coach builds from
                  what they logged.
                </li>
                <li>
                  <span className="text-ink">
                    You are paid in the currency your clients pay in.
                  </span>{" "}
                  Pick naira if they pay {PLANS.monthly_ngn.display} a month,
                  dollars if they pay {PLANS.monthly_usd.display}.
                </li>
                <li>
                  <span className="text-ink">
                    There is a minimum before we transfer
                  </span>{" "}
                  — {formatPartnerMoney(PARTNER_PAYOUT_MINIMUM.NGN, "NGN")} or{" "}
                  {formatPartnerMoney(PARTNER_PAYOUT_MINIMUM.USD, "USD")},
                  because a bank transfer costs about the same whatever it
                  carries and sending ₦2,000 loses money for both of us. One
                  annual client clears the naira minimum on its own. Nothing
                  expires: anything under it rolls into the next month, and
                  you can always ask us to send it.
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-6 py-8 text-[13px] text-ink-faint md:flex-row md:items-center md:justify-between md:px-8">
          <p>
            AdimFit provides general fitness guidance and is not a substitute
            for medical advice.
          </p>
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/" className="transition-colors hover:text-ink">
              Home
            </Link>
            <Link href="/pricing" className="transition-colors hover:text-ink">
              Pricing
            </Link>
            <Link href="/partners" className="transition-colors hover:text-ink">
              Partner sign in
            </Link>
            <Link href="/about" className="transition-colors hover:text-ink">
              About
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

function Figure({
  label,
  value,
  detail,
  accent = false,
}: {
  label: string;
  value: string;
  detail: string;
  accent?: boolean;
}) {
  return (
    <div
      className={
        accent
          ? "rounded-md border border-moss/40 bg-lime-wash p-4"
          : "rounded-md border border-rule bg-paper-raised p-4"
      }
    >
      <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
        {label}
      </dt>
      <dd>
        <span
          className={
            accent
              ? "mt-2 block text-[1.6rem] font-semibold tracking-[-0.03em] text-moss"
              : "mt-2 block text-[1.6rem] font-semibold tracking-[-0.03em] text-ink"
          }
        >
          {value}
        </span>
        <span className="mt-1 block text-[12px] text-ink-muted">{detail}</span>
      </dd>
    </div>
  );
}

function StructuredData() {
  const url = absoluteUrl("/trainers");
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
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "For trainers", item: url },
        ],
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
    />
  );
}
