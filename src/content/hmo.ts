// src/content/hmo.ts

/**
 * ── THE HEALTH PLAN FRONT DOOR ──────────────────────────────────────
 * Content for `/hmos`, the page an HMO executive lands on from a cold
 * email, and the only public route into the health-plan conversation.
 *
 * WHY THE HEADLINE IS NOT "CUT YOUR CLAIMS". Because the evidence
 * does not support it on the timescale a landing page implies, and
 * the person reading this page can check. The two randomised trials
 * of workplace wellness — Illinois and BJ's Wholesale — found no
 * effect on medical spending at 18 to 30 months. Every large
 * claims-reduction figure in this industry, Discovery's included, is
 * observational and carries a selection problem its own authors
 * acknowledge: engaged members were healthier before they engaged.
 *
 * An HMO has an actuary. If the first number on the page is one the
 * actuary can dismantle, nothing after it is read. So this page leads
 * with the pillar that is provable in year one — a weekly, positive,
 * non-claim touchpoint with members who otherwise hear from their
 * plan twice a year, both times about money — and names claims
 * moderation as a three-to-five-year option rather than a promise.
 *
 * CONCEDING THE NULL TRIALS ON THE PAGE IS THE CONVERSION MECHANIC,
 * not a disclaimer bolted to the bottom. A vendor who volunteers the
 * two studies that undercut the category is making a costly signal,
 * and a costly signal is the only kind that carries information to a
 * buyer who has been pitched wellness before.
 *
 * ── THE BOUNDARY THAT MUST NEVER BE SOFTENED ────────────────────────
 * ADIMFIT'S ACTIVITY DATA IS SELF-REPORTED. Members log sessions by
 * hand. There is no wearable sync, no pedometer, no gym turnstile and
 * no verification of any kind — see `workouts.ts` for the technical
 * and contractual walls that make that permanent rather than a
 * roadmap item. Discovery and Vitality verify; we do not.
 *
 * This is the single most important sentence on the page and it is
 * against interest. An HMO that buys "verified activity" and receives
 * self-report has been mis-sold, and will find out at exactly the
 * moment it matters — when it tries to price something on it. The
 * member-facing field is named `selfReportedActive` in
 * `data-grants.ts` for the same reason. If a future version of this
 * page implies verification, the code and the contract disagree.
 *
 * EVERY FIGURE IS SOURCED. If a number here cannot be tied to an
 * entry in `HMO_SOURCES`, it does not belong on the page. Several
 * tempting figures were left out for failing that test: there is no
 * public breakdown of Nigerian HMO claims by non-communicable
 * disease, so any "X% of your claims are preventable" line would be
 * invented, and the one widely-quoted Nigerian health-inflation
 * figure comes from a commercial comparison site rather than the NBS.
 * ─────────────────────────────────────────────────────────────────────
 */

export interface HmoSource {
  id: string;
  label: string;
  url: string;
}

export const HMO_PAGE = {
  slug: "hmos",
  title: "AdimFit for HMOs and health plans",
  h1: "Your members hear from you twice a year. Both times it is about money.",
  description:
    "An AI fitness coach your enrollees actually use, built for Nigerian HMOs. A weekly positive touchpoint, quarterly engagement reporting for your corporate clients, and consented activity data that is never used in claims decisions. Pilot with a control group.",
  modified: "2026-11-26",
} as const;

/**
 * The opening. Not a benefit — a description of the current state
 * that the reader recognises before they have agreed to anything.
 */
export const OPENING = [
  "A claim, and a renewal invoice. For most Nigerian enrollees that is the entire relationship with their health plan, and both conversations are adversarial by construction: one is about whether you will pay, the other is about how much more it costs this year.",
  "Meanwhile the thing driving those claims up is not being touched. An age-adjusted 58% of Nigerian adults — around 48.6 million people — were physically inactive in 2020, double the share of twenty-five years earlier. One in three adults has hypertension. Those are the chronic, recurring lines that compound in a pool year after year.",
  "AdimFit is an AI fitness coach your members use on the phone they already own. We are not selling you a claims reduction. We are selling you fifty-two conversations a year with a member who currently hears from you twice.",
] as const;

/* ══ What the evidence actually supports ══════════════════════════ */

export interface Pillar {
  id: string;
  kicker: string;
  title: string;
  body: string;
  /** How confident this claim is, stated plainly. */
  confidence: "Provable in year one" | "Strong evidence" | "A 3–5 year option";
  sources: string[];
}

export const PILLARS: Pillar[] = [
  {
    id: "touchpoint",
    kicker: "The relationship",
    title: "Fifty-two positive touchpoints instead of two adversarial ones",
    body:
      "Every week a member trains, logs it and talks to a coach, your plan is present in a moment that has nothing to do with a claim being approved or declined. Globally, only 30% of commercial health-plan members describe their plan as a trusted partner in their health and wellness — and satisfied members are five times more likely to renew. In a market where fewer than one in ten Nigerians carries any health insurance at all, the member who stays is worth more than the member you win.",
    confidence: "Provable in year one",
    sources: ["jdpower-2026", "mckinsey-cx", "nhia-coverage"],
  },
  {
    id: "renewal",
    kicker: "The renewal conversation",
    title: "Something to show HR other than a bigger invoice",
    body:
      "Corporate plan prices roughly doubled between 2024 and 2025, from about ₦346,000 to about ₦668,000, driven by drug inflation, the naira and a 93% rise in NHIA capitation. Right now you arrive at renewal with that number and nothing else. Quarterly, we give you anonymised engagement reporting per corporate client: what share of their staff trained weekly, how many moved from inactive to active, how the bottom quartile shifted. That is a story the HR lead can take to their board. Twenty per cent of employers cite low employee satisfaction as a top reason for switching plans.",
    confidence: "Strong evidence",
    sources: ["nairametrics-premiums", "jdpower-employers"],
  },
  {
    id: "claims",
    kicker: "The long game",
    title: "Claims moderation, on a three-to-five year horizon",
    body:
      "Discovery's longitudinal data on more than 300,000 members found hospital costs 16% lower among members active throughout, and 6% lower among members who moved from inactive to active — with the effect appearing in the following one to two years, not immediately. We think that is the right shape of the prize and the wrong thing to put in a contract today. Price the pilot on engagement. Revisit utilisation when there are two years of controlled data to read.",
    confidence: "A 3–5 year option",
    sources: ["discovery-longitudinal", "discovery-sharedvalue"],
  },
];

/* ══ The part most vendors leave out ══════════════════════════════ */

export const HONEST_PART = {
  heading: "The two studies that argue against buying this",
  body: [
    "The Illinois Workplace Wellness Study randomised 12,459 employees and found no significant effect on biometrics, diagnoses, medical use or spending at 12, 24 or 30 months. Its confidence intervals rule out 84% of previously published estimates. Its most useful finding was about selection: participants already spent less and behaved more healthily before the programme began. An observational read of the same data would have shown savings that were not there.",
    "The BJ's Wholesale Club trial randomised 160 worksites covering 32,974 employees. After 18 months it found improvements in self-reported behaviour — including physical activity — and no change in clinical measures, spending or absenteeism. A three-year follow-up changed little.",
    "Both tested generic, low-intensity, episodic programmes: a screening, a course, a small gift card. We think that is what failed, not the premise. But we are not going to pretend the literature says something it does not, and any HMO pitched wellness savings without being shown these two trials is being handled rather than informed.",
  ],
  conclusion:
    "What follows from this is a design rule, not a disclaimer. Target the inactive, where both the risk and the dose-response are steepest. Run a control group from the first cohort, because it cannot be reconstructed afterwards. Report by baseline activity quartile rather than by average. And do not tie anybody's fee to claims savings in year one.",
  sources: ["illinois-qje", "song-jama"],
} as const;

/* ══ Nigeria ══════════════════════════════════════════════════════ */

export interface BurdenStat {
  value: string;
  label: string;
  note: string;
  sourceId: string;
}

export const BURDEN: BurdenStat[] = [
  {
    value: "58%",
    label: "of Nigerian adults physically inactive",
    note: "An estimated 48.6 million people in 2020 — double the 29% of twenty-five years earlier.",
    sourceId: "adeloye-inactivity",
  },
  {
    value: "34.2%",
    label: "adult hypertension prevalence",
    note: "Pooled across 32 studies and 49,788 adults. Hypertension is the largest single category of preventable new cases WHO attributes to inactivity.",
    sourceId: "hypertension-meta",
  },
  {
    value: "+93%",
    label: "NHIA capitation increase, April 2025",
    note: "One of three forces that pushed average corporate plan prices from about ₦346,000 to about ₦668,000 in a year.",
    sourceId: "nairametrics-premiums",
  },
  {
    value: "+33%",
    label: "claims volume in a single year",
    note: "6.32 million to 8.43 million claims on one Nigerian claims platform between 2024 and 2025.",
    sourceId: "medismarts-claims",
  },
];

/**
 * The feasibility answer, which is always the second question after
 * "does it work" — and the reason this is a PWA rather than an app.
 */
export const REACH = {
  heading: "It runs on the phone they already have",
  body: "AdimFit is a progressive web app. There is no app-store download, no install, and no minimum device: it opens from a link in a browser on a low-end Android handset. Nigeria had 200.3 million active mobile lines in September 2026 and broadband penetration of 56.11%, but roughly 37% of connections were still 2G at the end of 2025 — which is precisely why requiring a 60MB native download would exclude the members whose activation matters most. Mobile lines are not unique people; most users carry several SIMs.",
  sourceId: "ncc-subscriptions",
} as const;

/* ══ What it is not ═══════════════════════════════════════════════ */

/**
 * On the page, above the form, not buried.
 *
 * Each line here closes a deal we would rather not win, and prevents
 * a dispute in month four. The first is the one that matters: an HMO
 * that believes it is buying verified activity will try to price
 * something on it.
 */
export const LIMITS = [
  {
    title: "Activity is self-reported, not verified",
    body: "Members log their own sessions. AdimFit does not read a wearable, count steps from a pedometer, or confirm anybody was at a gym — a PWA cannot access the phone's step sensor, and Strava's API policy bars its data from AI processing outright. If your programme requires verified activity to pay a reward, AdimFit is the wrong tool and we will say so at the first meeting rather than the fourth.",
  },
  {
    title: "Activity data is never used in claims or pricing",
    body: "We will commit contractually that no member's activity is used to adjudicate a claim, price an individual, or justify a denial, and that employers receive aggregated figures only — never a named member's log. This follows Oscar Health's precedent and the Nigeria Data Protection Act 2023, under which consent must be freely given and specific.",
  },
  {
    title: "Nothing moves without the member saying yes",
    body: "Enrolling a member list gives you standing to ask, not access. The member sees exactly which fields are shared — the name they choose, which days they trained, weekly minutes, whether the month met the 150-minute mark — and can withdraw in one tap. Paying for someone's cover is not consent, and the product is built so it cannot be treated as one.",
  },
  {
    title: "We are early, and priced accordingly",
    body: "AdimFit is in pilot. You should expect a time-boxed engagement with clear exit terms and transparent cohort data, not a framework agreement. We would rather integrate alongside your existing member app than ask anyone to replace it.",
  },
] as const;

/* ══ The pilot ════════════════════════════════════════════════════ */

export const PILOT_WEEKS = 16;

export const PILOT = {
  heading: `A ${PILOT_WEEKS}-week pilot with a control group`,
  body: "One to three corporate clients. Half the eligible members invited, half held back as a matched control — the single design decision that cannot be made retrospectively, and the reason the Illinois trial is worth more than every insurer case study combined.",
  steps: [
    {
      title: "You pick the cohort, we target the inactive",
      body: "Ideally members your own risk flags already mark as hypertensive, overweight or prediabetic. Gym benefits reach people who already exercise; the claims risk sits with the people who do not.",
    },
    {
      title: "Members are invited, and choose",
      body: "Your branding, your message, our consent screen. We report the decline rate as prominently as the acceptance rate, because a low grant rate is the answer to whether this should exist, not a conversion problem to optimise away.",
    },
    {
      title: "Weekly coaching, monthly reporting",
      body: "Members train and log; the coach adapts to what they actually did. You receive anonymised engagement figures monthly and a full cohort read at the end, broken down by baseline activity quartile.",
    },
    {
      title: "You decide on evidence, not a case study",
      body: "Activation rate, 90-day retention, inactive-to-active conversion, and the gap between invited and control. If the numbers are not there, they are not there, and we would rather you saw that in week sixteen than year three.",
    },
  ],
} as const;

export const KPIS = [
  "Share of eligible members activated, and the decline rate alongside it",
  "90-day and 180-day retention — the industry benchmark is 60% at six months",
  "Share of inactive members reaching 150 minutes a week",
  "Average change among the bottom baseline quartile, reported separately from the mean",
  "Member satisfaction, participants versus control",
  "Corporate client renewal rate and renewal price acceptance",
] as const;

/* ══ FAQ — also emitted as FAQPage schema ═════════════════════════ */

export const HMO_FAQS = [
  {
    question: "Will this reduce our claims costs?",
    answer:
      "Not in year one, and we will not sign a contract that says it will. The two randomised trials of workplace wellness — Illinois and BJ's Wholesale — found no effect on medical spending at 18 to 30 months. Insurer data showing 14% to 16% lower costs among active members is observational, and those members were healthier before they engaged. Discovery's longitudinal work suggests utilisation effects appear over the following one to two years and accumulate with sustained engagement, so a three-to-five year horizon is the honest one. Price the first engagement on activation and retention, which are measurable inside a quarter.",
  },
  {
    question: "Is the activity data verified?",
    answer:
      "No. Members log their own sessions by hand. AdimFit does not sync wearables, count steps automatically or verify gym attendance — a progressive web app cannot read the phone's pedometer, and Strava's API policy prohibits its data being used in AI systems. If your reward programme requires verified activity, AdimFit cannot support it today. Everything we report to you is labelled as self-reported, including the field name in our own database.",
  },
  {
    question: "Can we use the activity data in underwriting or claims decisions?",
    answer:
      "No, and we will put that in the contract. No member's activity is used to adjudicate a claim, price an individual or justify a denial. Employers and HMOs receive aggregated cohort figures; a named member's log is never shared. Under the Nigeria Data Protection Act 2023 consent must be freely given, and consent extracted under the threat of a claims consequence is not consent.",
  },
  {
    question: "What does a member actually see?",
    answer:
      "A consent screen naming your plan and listing exactly what would be shared: the display name they choose, the enrollee reference they enter, which days they logged a session, how many minutes that adds up to weekly, and whether each month met the 150-minutes-a-week mark. It also lists what is withheld — what they did in a session, their sets and reps, their goal, their equipment, and anything about anyone else's staff. They can withdraw in one tap and we report withdrawals to you.",
  },
  {
    question: "Our members are on cheap Android phones with expensive data.",
    answer:
      "That is the design constraint, not an objection to it. AdimFit is a progressive web app: it opens from a link, needs no app-store download and no install, and runs in a low-end Android browser. About 37% of Nigerian mobile connections were still 2G at the end of 2025, which is exactly why a native download would exclude the members whose activation matters most.",
  },
  {
    question: "How is this different from the gym benefit we already offer?",
    answer:
      "A gym benefit reaches people who already exercise. That is the selection problem the Illinois trial exposed: the members who take up the perk are the members who were going to be fine. Nigerian HMOs have adopted the perk — gym sessions, step points — but not the engine behind the programmes that work: personalised goals, continuous coaching, engagement analytics and outcome reporting. Our pilot targets the inactive and reports on them separately.",
  },
  {
    question: "What does it cost?",
    answer:
      "The pilot is time-boxed and priced per activated member rather than per covered life, which aligns our incentive with engagement instead of enrolment. At scale, per-member-per-month pricing is the sensible structure. For context on the ceiling: at an average plan price of ₦668,000 and a claims ratio of 55% to 70%, a mature programme delivering Discovery's estimated 3% scheme-wide reduction would be worth roughly ₦900 to ₦1,170 per member per month — and that is an optimistic maturity figure, not a year-one one.",
  },
] as const;

/* ══ Sources ══════════════════════════════════════════════════════ */

export const HMO_SOURCES: HmoSource[] = [
  {
    id: "adeloye-inactivity",
    label:
      "Adeloye D, et al. Epidemiology of physical inactivity in Nigeria: a systematic review and meta-analysis. Journal of Public Health, 2022",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9424057",
  },
  {
    id: "hypertension-meta",
    label:
      "Prevalence of hypertension among adults in Nigeria: a systematic review and meta-analysis. BMC Cardiovascular Disorders, 2026",
    url: "https://link.springer.com/article/10.1186/s12872-026-05722-y",
  },
  {
    id: "illinois-qje",
    label:
      "Jones D, Molitor D, Reif J. What do workplace wellness programs do? Evidence from the Illinois Workplace Wellness Study. Quarterly Journal of Economics, 2019",
    url: "https://academic.oup.com/qje/article/134/4/1747/5550759",
  },
  {
    id: "song-jama",
    label:
      "Song Z, Baicker K. Effect of a workplace wellness program on employee health and economic outcomes: a randomized clinical trial. JAMA, 2019",
    url: "https://pubmed.ncbi.nlm.nih.gov/30990549/",
  },
  {
    id: "discovery-longitudinal",
    label:
      "Patel D, et al. The association between medical costs and participation in the Vitality health promotion programme among 948,974 members of a South African health insurance company. American Journal of Health Promotion, 2010",
    url: "https://pubmed.ncbi.nlm.nih.gov/20073387/",
  },
  {
    id: "discovery-sharedvalue",
    label: "Discovery Health. Fighting healthcare costs through shared value",
    url: "https://www.discovery.co.za/corporate/health-st-jb-shared-value",
  },
  {
    id: "jdpower-2026",
    label:
      "J.D. Power 2026 U.S. Commercial Member Health Plan Study — 30% describe their plan as a trusted partner in health and wellness",
    url: "https://www.healthcarefinancenews.com/news/commercial-health-plan-satisfaction-plateaus-members-cite-costs",
  },
  {
    id: "jdpower-employers",
    label:
      "J.D. Power — 20% of employers cite low employee satisfaction as a top reason for switching plans",
    url: "https://www.healthleadersmedia.com/payer/employer-health-plan-performance-gap-expands-says-jd-power",
  },
  {
    id: "mckinsey-cx",
    label:
      "McKinsey CX Payer Journey Pulse Survey — satisfied members are five times more likely to renew",
    url: "https://www.mckinsey.com/industries/healthcare/our-insights/how-covid-19-has-changed-the-way-us-consumers-think-about-healthcare",
  },
  {
    id: "nairametrics-premiums",
    label:
      "Rising drug prices force sharp increases in health insurance premiums across Nigeria. Nairametrics, November 2025",
    url: "https://nairametrics.com/2025/11/14/rising-drug-prices-force-sharp-increases-in-health-insurance-premiums-across-nigeria/",
  },
  {
    id: "medismarts-claims",
    label:
      "What 8.4 million claims reveal about how healthcare really works in Nigeria. Techpoint Africa",
    url: "https://techpoint.africa/insight/how-healthcare-claims-works-in-nigeria/",
  },
  {
    id: "nhia-coverage",
    label:
      "Nigeria's health insurance coverage remains below 10% — NHIA, reported by the ICIR",
    url: "https://www.icirnigeria.org/20-years-after-launch-health-insurance-covers-less-than-10-of-nigerians/",
  },
  {
    id: "ncc-subscriptions",
    label:
      "Nigeria's active mobile subscriptions hit 200 million. TechCabal, November 2026 (NCC data)",
    url: "https://techcabal.com/2026/11/11/nigerias-mobile-subscriptions/",
  },
];

/** Lookup used by the page to render a source beside the claim. */
export function hmoSource(id: string): HmoSource {
  const found = HMO_SOURCES.find((source) => source.id === id);
  if (!found) {
    // Fails the build rather than rendering a claim with no source.
    // Every number on this page is one an actuary may check.
    throw new Error(`[hmo] No source registered for id "${id}"`);
  }
  return found;
}

/**
 * Fails at module load if any claim references a source that does not
 * exist, so a figure can never reach the page unattributed.
 */
(function assertSourcesResolve() {
  for (const pillar of PILLARS) pillar.sources.forEach(hmoSource);
  HONEST_PART.sources.forEach(hmoSource);
  for (const stat of BURDEN) hmoSource(stat.sourceId);
  hmoSource(REACH.sourceId);
})();
