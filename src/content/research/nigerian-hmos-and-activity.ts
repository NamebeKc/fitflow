// src/content/research/nigerian-hmos-and-activity.ts

/**
 * ── THE SECOND RESEARCH ARTICLE ─────────────────────────────────────
 * Content for `/research/should-nigerian-hmos-fund-fitness-programmes`.
 *
 * WHY A SECOND ARTICLE RATHER THAN A SECTION IN THE FIRST. The
 * existing piece answers a global, clinical question: does exercise
 * reduce health insurance claims. This one answers a market question
 * that shares almost none of its evidence base — Nigeria's disease
 * burden, its HMO economics, its premium inflation, its coverage
 * gap, and the handset constraint that decides what software can
 * reach an enrollee at all. A reader searching one is not searching
 * the other, and folding them together would produce a page that
 * ranks for neither.
 *
 * IT IS ALSO UNCONTESTED GROUND. The global wellness-ROI literature
 * is saturated. Nobody has assembled the Nigerian version: every
 * HMO here publishes the perk and none publishes an outcome. A
 * sourced page on a question with no existing answer is the single
 * best position a retrieval system can find you in.
 *
 * WHAT IS WITHHELD, following the precedent of the first article:
 * the internal brief this draws on also contains partnership
 * structures, pricing arithmetic, objection handling and competitive
 * positioning. None of that is here. The evidence is public; the
 * commercial strategy built on it is not.
 *
 * THE CONCLUSION RUNS AGAINST INTEREST, which is the point. The
 * honest answer to the title question is "yes, but not for the
 * reason the industry sells, and not on the timeline it implies".
 * ─────────────────────────────────────────────────────────────────────
 */

export const ARTICLE = {
  slug: "should-nigerian-hmos-fund-fitness-programmes",
  title: "Should Nigerian HMOs fund fitness programmes for members?",
  subtitle:
    "The disease burden is severe and the claims pressure is real. The savings case is weaker than it is usually sold, and the relationship case is stronger.",
  description:
    "A sourced review of whether Nigerian health plans should pay for member physical activity. 58% of adults are inactive and one in three is hypertensive, while corporate premiums roughly doubled in a year. But randomised trials of wellness programmes found no spending effect at 18–30 months, and every Nigerian HMO publishing a gym benefit publishes no outcomes at all.",
  published: "2026-11-26",
  modified: "2026-11-26",
  readingMinutes: 12,
} as const;

export interface Citation {
  id: string;
  authors: string;
  year: number;
  title: string;
  publication: string;
  identifier?: string;
  url: string;
  /** Why a reader should weigh this source the way we do. */
  weight: string;
}

export const CITATIONS: Citation[] = [
  {
    id: "adeloye-2022",
    authors: "Adeloye D, Ige-Elegbede JO, Auta A, et al.",
    year: 2022,
    title:
      "Epidemiology of physical inactivity in Nigeria: a systematic review and meta-analysis",
    publication: "Journal of Public Health 44(3): 595–605",
    identifier: "PMC9424057",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9424057",
    weight:
      "The central Nigerian figure on this page. Estimates vary widely by method — older WHO country data implied far lower inactivity — so treat the direction of travel as firmer than the level.",
  },
  {
    id: "hypertension-2026",
    authors: "Systematic review and meta-analysis",
    year: 2026,
    title: "Prevalence of hypertension among adults in Nigeria",
    publication: "BMC Cardiovascular Disorders",
    identifier: "doi:10.1186/s12872-026-05722-y",
    url: "https://link.springer.com/article/10.1186/s12872-026-05722-y",
    weight: "32 studies, 49,788 adults. Pooled 34.2% (95% CI 29.6–39.1).",
  },
  {
    id: "chukwuonye-2022",
    authors: "Chukwuonye II, Ogah OS, Anyabolu EN, et al.",
    year: 2022,
    title:
      "Prevalence of overweight and obesity in Nigeria: systematic review and meta-analysis of population-based studies",
    publication: "PLOS Global Public Health 2(6): e0000515",
    identifier: "PMC10021772",
    url: "https://journals.plos.org/globalpublichealth/article?id=10.1371%2Fjournal.pgph.0000515",
    weight:
      "37,205 participants. Obesity markedly higher among women (23.0%) than men (10.9%).",
  },
  {
    id: "t2dm-2024",
    authors: "Systematic review and meta-analysis",
    year: 2024,
    title:
      "Prevalence and risk factors of type 2 diabetes mellitus in Nigeria",
    publication: "BMC Endocrine Disorders",
    identifier: "PMC11622640",
    url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11622640/",
    weight:
      "7.0%, nearly double the IDF's 2019 estimate of 3.7% — a gap worth noting before quoting either.",
  },
  {
    id: "ding-2016",
    authors: "Ding D, Lawson KD, Kolbe-Alexander TL, et al.",
    year: 2016,
    title:
      "The economic burden of physical inactivity: a global analysis of major non-communicable diseases",
    publication: "The Lancet 388(10051): 1311–1324",
    identifier: "PMID 27475266",
    url: "https://pubmed.ncbi.nlm.nih.gov/27475266/",
    weight:
      "142 countries. Costed only five diseases, which the authors call the tip of the iceberg.",
  },
  {
    id: "who-2022",
    authors: "World Health Organization",
    year: 2022,
    title: "Global status report on physical activity 2022",
    publication: "WHO, Geneva",
    url: "https://www.who.int/publications/i/item/9789240059153",
    weight:
      "A projection under a no-change scenario, not a measurement. Hypertension (47%) and depression (43%) dominate the projected new cases.",
  },
  {
    id: "jones-2019",
    authors: "Jones D, Molitor D, Reif J",
    year: 2019,
    title:
      "What do workplace wellness programs do? Evidence from the Illinois Workplace Wellness Study",
    publication: "The Quarterly Journal of Economics 134(4): 1747–1791",
    identifier: "doi:10.1093/qje/qjz023",
    url: "https://academic.oup.com/qje/article/134/4/1747/5550759",
    weight:
      "Individually randomised, 12,459 employees. The strongest evidence on this page and the least convenient.",
  },
  {
    id: "song-2019",
    authors: "Song Z, Baicker K",
    year: 2019,
    title:
      "Effect of a workplace wellness program on employee health and economic outcomes: a randomized clinical trial",
    publication: "JAMA 321(15): 1491–1501",
    identifier: "PMID 30990549",
    url: "https://pubmed.ncbi.nlm.nih.gov/30990549/",
    weight:
      "Cluster-randomised across 160 worksites, 32,974 employees. Self-reported activity rose; nothing clinical or financial moved.",
  },
  {
    id: "patel-2010",
    authors: "Patel D, Lambert EV, da Silva R, et al.",
    year: 2010,
    title:
      "The association between medical costs and participation in the Vitality health promotion program among 948,974 members of a South African health insurance company",
    publication: "American Journal of Health Promotion 24(3): 199–204",
    identifier: "PMID 20073387",
    url: "https://pubmed.ncbi.nlm.nih.gov/20073387/",
    weight:
      "Observational and cross-sectional. Low engagement showed no cost advantage, which is itself informative.",
  },
  {
    id: "discovery-shared-value",
    authors: "Discovery Health",
    year: 2017,
    title: "Fighting healthcare costs through shared value",
    publication: "Discovery Limited, corporate reporting",
    url: "https://www.discovery.co.za/corporate/health-st-jb-shared-value",
    weight:
      "Company-reported. The 14% and 3% figures here are the most quoted in the industry and the least independently verified.",
  },
  {
    id: "ferguson-2022",
    authors: "Ferguson T, Olds T, Curtis R, et al.",
    year: 2022,
    title:
      "Effectiveness of wearable activity trackers to increase physical activity and improve health: a systematic review of systematic reviews and meta-analyses",
    publication: "The Lancet Digital Health 4(8): e615–e626",
    url: "https://www.thelancet.com/journals/landig/article/PIIS2589-7500(22)00111-X/fulltext",
    weight:
      "Umbrella review of 39 systematic reviews. The decay over time matters more than the headline effect.",
  },
  {
    id: "paluch-2022",
    authors: "Paluch AE, Bajpai S, Bassett DR, et al.",
    year: 2022,
    title:
      "Daily steps and all-cause mortality: a meta-analysis of 15 international cohorts",
    publication: "The Lancet Public Health 7(3): e219–e228",
    identifier: "PMID 35247352",
    url: "https://pubmed.ncbi.nlm.nih.gov/35247352/",
    weight:
      "47,471 adults. Establishes that the steepest gains are at the lowest step counts.",
  },
  {
    id: "ncd-cost-nigeria",
    authors: "Cost of illness study",
    year: 2023,
    title:
      "Cost of illness of non-communicable diseases in private and public health facilities in Nigeria",
    publication: "PLOS Global Public Health",
    identifier: "PMC9935661",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9935661/",
    weight:
      "The closest available proxy for Nigerian NCD claims cost, since no HMO publishes a breakdown.",
  },
  {
    id: "nairametrics-2025",
    authors: "Nairametrics",
    year: 2025,
    title:
      "Rising drug prices force sharp increases in health insurance premiums across Nigeria",
    publication: "Nairametrics, 14 November 2025",
    url: "https://nairametrics.com/2025/11/14/rising-drug-prices-force-sharp-increases-in-health-insurance-premiums-across-nigeria/",
    weight: "Trade press rather than a regulator filing. Tier increases 8–59%.",
  },
  {
    id: "techpoint-claims",
    authors: "Techpoint Africa",
    year: 2025,
    title:
      "What 8.4 million claims reveal about how healthcare really works in Nigeria",
    publication: "Techpoint Africa",
    url: "https://techpoint.africa/insight/how-healthcare-claims-works-in-nigeria/",
    weight:
      "One claims platform, not the market. Still the best public read on Nigerian claims volume growth.",
  },
  {
    id: "nhia-coverage",
    authors: "International Centre for Investigative Reporting",
    year: 2026,
    title: "Nigeria's health insurance coverage remains below 10%",
    publication: "The ICIR, reporting NHIA figures",
    url: "https://www.icirnigeria.org/20-years-after-launch-health-insurance-covers-less-than-10-of-nigerians/",
    weight:
      "23.06 million covered as of October 2026; the NHIA puts private-sector enrollees at about 1.8 million.",
  },
  {
    id: "ncc-2026",
    authors: "Nigerian Communications Commission, via TechCabal",
    year: 2026,
    title: "Nigeria's active mobile subscriptions hit 200 million",
    publication: "TechCabal, November 2026",
    url: "https://techcabal.com/2026/11/11/nigerias-mobile-subscriptions/",
    weight:
      "Subscriptions are not people. Multi-SIM ownership is common, so this overstates reach as a headcount.",
  },
  {
    id: "mckinsey-cx",
    authors: "McKinsey & Company",
    year: 2022,
    title: "CX Payer Journey Pulse Survey",
    publication: "McKinsey healthcare insights",
    url: "https://www.mckinsey.com/industries/healthcare/our-insights/how-covid-19-has-changed-the-way-us-consumers-think-about-healthcare",
    weight: "US consumers. The mechanism transfers; the magnitudes may not.",
  },
  {
    id: "jdpower-2026",
    authors: "J.D. Power",
    year: 2026,
    title: "U.S. Commercial Member Health Plan Study",
    publication: "Reported by Healthcare Finance News",
    url: "https://www.healthcarefinancenews.com/news/commercial-health-plan-satisfaction-plateaus-members-cite-costs",
    weight:
      "Satisfaction flat for three years at 562/1,000; 30% call their plan a trusted wellness partner.",
  },
];

export function citation(id: string): Citation {
  const found = CITATIONS.find((source) => source.id === id);
  if (!found) throw new Error(`[research] unknown citation: ${id}`);
  return found;
}

/**
 * Written to be liftable.
 *
 * An assistant answering "should Nigerian HMOs pay for gym benefits"
 * will quote a self-contained paragraph far more readily than it will
 * summarise an argument spread across a page. Each answer stands
 * alone, carries its own numbers, and does not depend on the question
 * above it.
 */
export const QUESTIONS: { question: string; answer: string }[] = [
  {
    question: "Should Nigerian HMOs fund fitness programmes for members?",
    answer:
      "Yes, but as an engagement and retention investment with an option on claims savings, not as a short-term cost-cutting measure. The relationship case is immediate and provable: members currently hear from their HMO at claim and renewal only, and satisfied members are substantially more likely to renew. The claims case is real but slow — insurer data suggests utilisation effects appear over the following one to two years and accumulate with sustained engagement, while the two randomised trials of workplace wellness found no spending effect at 18 to 30 months.",
  },
  {
    question: "How many Nigerian adults are physically inactive?",
    answer:
      "An age-adjusted 58% of Nigerian adults, an estimated 48.6 million people, were physically inactive in 2020 — roughly double the 29% recorded twenty-five years earlier. Among urban professionals, the group most likely to hold corporate HMO cover, more than 80% did not meet WHO activity recommendations in one 2014 survey. Estimates vary considerably by measurement method, so the upward trend is firmer than any single level.",
  },
  {
    question: "What is driving Nigerian health insurance premium increases?",
    answer:
      "Average corporate HMO plan prices rose from about ₦346,000 in 2024 to about ₦668,000 in 2025, with tier increases between 8% and 59%. The three drivers reported are drug price inflation, naira depreciation, and a 93% increase in NHIA capitation fees in April 2025. Claims volume on one Nigerian claims platform rose 33.3% in a single year, from 6.32 million to 8.43 million.",
  },
  {
    question: "Do wellness programmes reduce insurance claims?",
    answer:
      "The randomised evidence says not within 18 to 30 months. The Illinois Workplace Wellness Study found no significant effect on biometrics, diagnoses, utilisation or spending, with confidence intervals ruling out 84% of previously published estimates. The BJ's Wholesale trial across 160 worksites raised self-reported physical activity but changed no clinical measure, spending figure or absenteeism rate. Insurer data showing 10–16% lower costs among active members is observational, and participants in both trials were measurably healthier before the programmes began.",
  },
  {
    question:
      "Which Nigerian HMOs offer fitness or gym benefits, and do they work?",
    answer:
      "Several publish the benefit and none publishes an outcome. Reliance Health offers gym access tiered by plan, Hygeia HMO offers in-network gym sessions tracked through its member app, Leadway Health counts steps for reward points, and AXA Mansard has marketed gym and health-club membership. No Nigerian HMO, nor the NHIA, nor HMCAN, publishes claims broken down by non-communicable disease or any evaluation of these benefits. The structural problem is that a gym perk is taken up mainly by members who already exercise — the selection effect the Illinois trial exposed — while the claims risk sits with the inactive majority.",
  },
  {
    question: "How much does inactivity cost health systems?",
    answer:
      "Ding et al. estimated the global cost at INT$67.5 billion in 2013 across 142 countries, of which INT$53.8 billion was direct healthcare spending and INT$12.9 billion fell on the private sector including insurers. That covered only five diseases, which the authors describe as the tip of the iceberg. WHO projects almost 500 million preventable new non-communicable disease cases between 2020 and 2030 under a no-change scenario, costing just over US$300 billion, with the burden falling largely on lower- and middle-income countries.",
  },
  {
    question: "Do fitness apps increase physical activity enough to matter?",
    answer:
      "They increase it, and the effect decays. An umbrella review of 39 systematic reviews found wearable-based interventions add roughly 1,800 steps and 40 minutes of walking a day, but the gain falls to around 494 steps a day over periods of up to four years. Programme design and sustained engagement matter more than the device. This matters for claims because the mortality dose-response is steepest at the lowest step counts: moving an inactive member from about 4,000 to 6,000 steps plausibly yields more health gain than moving an already-active member higher.",
  },
  {
    question:
      "Can a fitness app reach Nigerian HMO members on low-end phones?",
    answer:
      "A progressive web app can; a native app largely cannot. Nigeria had 200.3 million active mobile lines in September 2026 with broadband penetration of 56.11%, but roughly 37% of connections were still 2G at the end of 2025. A web app that opens from a link needs no app-store download, no install and no minimum device, which removes the storage and data barriers that exclude exactly the members whose activation matters most. Mobile subscriptions are not unique people — multi-SIM ownership is common — so subscription counts overstate reach as a headcount.",
  },
];

/**
 * The gaps, stated as a section rather than a footnote.
 *
 * A page that names what it could not find is more useful to a
 * retrieval system than one that implies completeness, and more
 * useful to the Nigerian health economist who may be the only other
 * person working on this.
 */
export const GAPS = [
  "No Nigerian HMO, nor the NHIA, nor HMCAN publishes claims broken down by non-communicable disease. Every claim in this article about what Nigerian NCDs cost a payer is a proxy — a cost-of-illness study, a Ghanaian scheme, a single claims platform — and should be read as one.",
  "No Nigerian insurer has published an evaluation of a fitness or gym benefit. Not an outcome, not an uptake rate, not a cost comparison. The programmes are announced and never assessed.",
  "Nigerian physical-inactivity estimates range from roughly 25% to 58% depending on instrument and population. The 58% figure used here is the most recent systematic estimate, not a consensus one.",
  "Widely circulated Nigerian health-inflation figures largely originate from commercial comparison sites rather than the National Bureau of Statistics, and are not treated as official here.",
  "The strongest insurer evidence, Discovery's, comes from a high-cost upper-middle-income private market with deep rewards-partner integration. Transferability to Nigeria is an assumption, not a finding.",
] as const;
