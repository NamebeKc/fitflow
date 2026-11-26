// src/lib/hmo-enquiry.ts

/**
 * ── THE HEALTH PLAN QUALIFYING FLOW ─────────────────────────────────
 * One definition of the questions, used by three things that must
 * agree: the form that asks them, the route that validates the
 * answers, and the email that reports them.
 *
 * WRITTEN AS DATA FOR A SPECIFIC REASON. This repository has now
 * shipped the same class of bug five times — two places holding the
 * same contract, kept in agreement by whoever remembered. The worst
 * case here is quiet rather than loud: a sixth option added to the
 * form, accepted by a validator that never heard of it, and rendered
 * in the notification email as a bare id nobody can read. The person
 * reading that email is deciding whether to get on a call with an
 * HMO's medical director, so the answer being legible is the entire
 * point of collecting it.
 *
 * ── WHY SIX QUESTIONS AND NOT A CONTACT BOX ─────────────────────────
 * A contact box gets more submissions and fewer meetings. Each
 * question here changes what the reply says, and nothing is asked
 * that would not:
 *
 *   role       → whether the first conversation is clinical,
 *                commercial or operational. A medical director asks
 *                about evidence; a commercial lead asks about the
 *                renewal story. Sending the wrong one first wastes
 *                the only meeting on offer.
 *   lives      → whether a controlled pilot is even possible. Below
 *                about a thousand lives a control arm cannot be
 *                powered, and promising one anyway is how a pilot
 *                produces an unreadable result.
 *   driver     → what the proposal has to answer.
 *   existing   → whether there is a benefit to measure against, and
 *                whether they have already been disappointed once.
 *   timeline   → whether this is a budget cycle or a conversation.
 *
 * NOTHING SENSITIVE IS ASKED. No claims data, no member counts by
 * condition, no loss ratios. Those belong in a signed conversation,
 * not in a public form — and asking for them here would be the
 * fastest way to end the enquiry at question three.
 * ─────────────────────────────────────────────────────────────────────
 */

export interface EnquiryOption {
  id: string;
  label: string;
  /** Shown under the label. Omitted where the label is self-evident. */
  hint?: string;
}

export interface EnquiryQuestion {
  id: EnquiryFieldId;
  /** The question as the reader sees it. Conversational, not a label. */
  prompt: string;
  /** One line under the prompt saying why it is being asked. */
  because: string;
  options: EnquiryOption[];
}

export const ENQUIRY_FIELDS = [
  "role",
  "lives",
  "driver",
  "existing",
  "timeline",
] as const;

export type EnquiryFieldId = (typeof ENQUIRY_FIELDS)[number];

export const ENQUIRY_QUESTIONS: EnquiryQuestion[] = [
  {
    id: "role",
    prompt: "Where do you sit?",
    because:
      "It decides what we send you first — the evidence review or the commercial outline.",
    options: [
      { id: "medical", label: "Medical or clinical leadership" },
      { id: "operations", label: "Operations or provider management" },
      { id: "benefits", label: "Wellness, benefits or member experience" },
      { id: "commercial", label: "Commercial, sales or account management" },
      { id: "executive", label: "Executive or founder" },
      { id: "other", label: "Something else" },
    ],
  },
  {
    id: "lives",
    prompt: "Roughly how many lives do you cover?",
    because:
      "Below about a thousand, a pilot cannot carry a control group — we would tell you that rather than run one anyway.",
    options: [
      { id: "under-1k", label: "Under 1,000" },
      { id: "1k-5k", label: "1,000 to 5,000" },
      { id: "5k-20k", label: "5,000 to 20,000" },
      { id: "20k-100k", label: "20,000 to 100,000" },
      { id: "over-100k", label: "More than 100,000" },
    ],
  },
  {
    id: "driver",
    prompt: "What has you looking at this now?",
    because: "It is what the first proposal has to answer.",
    options: [
      {
        id: "claims",
        label: "Claims costs are climbing",
        hint: "Chronic and recurring lines, not one bad quarter",
      },
      {
        id: "retention",
        label: "Corporate clients are leaving or pushing back",
        hint: "Renewal conversations that are only about price",
      },
      {
        id: "differentiate",
        label: "We need something competitors do not have",
        hint: "A tender, a pitch, a product gap",
      },
      {
        id: "engagement",
        label: "Members barely interact with us",
        hint: "An app nobody opens, a benefit nobody claims",
      },
      { id: "exploring", label: "Early exploration, no specific trigger" },
    ],
  },
  {
    id: "existing",
    prompt: "What do you offer members today?",
    because:
      "If there is already a benefit, the honest question is why it is not working rather than what to add.",
    options: [
      { id: "none", label: "Nothing on wellness" },
      { id: "gym", label: "Gym or fitness centre access" },
      { id: "steps", label: "Step tracking or reward points" },
      { id: "screening", label: "Health screenings or check-ups" },
      { id: "app", label: "A member app with wellness features" },
      { id: "mixed", label: "Several of these" },
    ],
  },
  {
    id: "timeline",
    prompt: "What is the timeline?",
    because: "It is the difference between a proposal and a reading list.",
    options: [
      { id: "now", label: "Actively deciding this quarter" },
      { id: "6m", label: "Within six months" },
      { id: "budget", label: "Next budget cycle" },
      { id: "research", label: "Researching, no timeline yet" },
    ],
  },
];

/* ══ Validation ═══════════════════════════════════════════════════ */

export interface EnquiryContact {
  name: string;
  email: string;
  organisation: string;
  /** Optional. Many Nigerian executives prefer a call to a reply. */
  phone?: string;
  /** Optional free text. The most useful field when it is used. */
  note?: string;
}

export type EnquiryAnswers = Partial<Record<EnquiryFieldId, string>>;

export interface HmoEnquiry extends EnquiryContact {
  answers: Record<EnquiryFieldId, string>;
}

export const CONTACT_LIMITS = {
  name: 120,
  email: 254,
  organisation: 160,
  phone: 40,
  note: 2000,
} as const;

function question(id: EnquiryFieldId): EnquiryQuestion {
  const found = ENQUIRY_QUESTIONS.find((entry) => entry.id === id);
  if (!found) throw new Error(`[hmo-enquiry] no question for "${id}"`);
  return found;
}

/** The human label for a stored answer id. Used by the email. */
export function answerLabel(field: EnquiryFieldId, value: string): string {
  const option = question(field).options.find((entry) => entry.id === value);
  // Falls back to the raw id rather than throwing: a notification
  // email that fails to render is worse than one with an ugly line in
  // it, because the enquiry is already in the database either way.
  return option?.label ?? value;
}

/**
 * Validates a submission against the questions above.
 *
 * Returns the cleaned enquiry or a reason. Deliberately not a thrown
 * error: the route reports the reason to the form, and a person who
 * typed a bad email should be told which field rather than "invalid
 * request".
 */
export function parseEnquiry(
  input: unknown,
): { ok: true; enquiry: HmoEnquiry } | { ok: false; reason: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, reason: "Nothing was submitted." };
  }

  const body = input as Record<string, unknown>;
  const rawAnswers =
    body.answers && typeof body.answers === "object"
      ? (body.answers as Record<string, unknown>)
      : {};

  const answers = {} as Record<EnquiryFieldId, string>;
  for (const field of ENQUIRY_FIELDS) {
    const value = rawAnswers[field];
    if (typeof value !== "string" || !value) {
      return { ok: false, reason: `Missing answer: ${question(field).prompt}` };
    }
    // An id that is not on the list is rejected rather than stored.
    // Otherwise the email renders a value nobody chose, and whoever
    // reads it has no way to know it was fabricated.
    if (!question(field).options.some((option) => option.id === value)) {
      return { ok: false, reason: `Unrecognised answer for ${field}.` };
    }
    answers[field] = value;
  }

  const text = (key: string, max: number): string =>
    typeof body[key] === "string" ? (body[key] as string).trim().slice(0, max) : "";

  const name = text("name", CONTACT_LIMITS.name);
  const email = text("email", CONTACT_LIMITS.email).toLowerCase();
  const organisation = text("organisation", CONTACT_LIMITS.organisation);
  const phone = text("phone", CONTACT_LIMITS.phone);
  const note = text("note", CONTACT_LIMITS.note);

  if (name.length < 2) return { ok: false, reason: "Please add your name." };
  if (organisation.length < 2) {
    return { ok: false, reason: "Please add your organisation." };
  }
  // Deliberately permissive. A stricter pattern rejects real
  // addresses, and the cost of a bad one here is a bounced reply
  // rather than anything that matters.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, reason: "That email address does not look right." };
  }

  return {
    ok: true,
    enquiry: {
      name,
      email,
      organisation,
      ...(phone ? { phone } : {}),
      ...(note ? { note } : {}),
      answers,
    },
  };
}

/* ══ What the reader is told at the end ═══════════════════════════ */

/**
 * The closing screen, shaped by the answers.
 *
 * NOT A PRICE AND NOT A PROPOSAL. It tells them what the first
 * conversation would actually cover, which is the one thing a form
 * can honestly promise. The variation is small and real: a plan with
 * under a thousand lives is told plainly that a controlled pilot will
 * not work at that size, because finding out in month three is worse
 * for both sides.
 */
export function outcomeFor(answers: Record<EnquiryFieldId, string>): {
  heading: string;
  body: string;
  points: string[];
} {
  const small = answers.lives === "under-1k";
  const alreadyHasBenefit = answers.existing !== "none";
  const urgent = answers.timeline === "now" || answers.timeline === "6m";

  const points = [
    small
      ? "An honest read on cohort size. Under a thousand lives a control arm cannot be powered, so we would propose an uncontrolled engagement pilot and label it as one — not dress it up as evidence."
      : "A pilot design with a matched control group, which is the one decision that cannot be made retrospectively.",
    alreadyHasBenefit
      ? "A look at why your current benefit is not moving the number. Usually it is reaching people who already exercise."
      : "Which members to target first. Inactive and at-risk, not whoever volunteers.",
    "The engagement figures we would report to you monthly, and the ones we would not claim.",
    urgent
      ? "Indicative pricing per activated member, so you can take a number into the cycle you are in."
      : "The evidence review in full, including the trials that argue against doing this at all.",
  ];

  return {
    heading: "That is everything we need.",
    body: urgent
      ? "You will hear back within one working day. Given your timeline we will lead with the commercial outline rather than the reading."
      : "You will hear back within two working days, with the evidence review first and the commercial outline behind it.",
    points,
  };
}
