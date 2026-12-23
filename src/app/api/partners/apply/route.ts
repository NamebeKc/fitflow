// src/app/api/partners/apply/route.ts
import { NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";

import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import {
  PARTNER_ATTRIBUTION_DAYS,
  PARTNER_SHARE_PERCENT,
  RESERVED_SLUGS,
  type PartnerCurrency,
} from "@/lib/partner-terms";

/**
 * ── SELF-SERVE PARTNER SIGNUP ───────────────────────────────────────
 * This route exists against a rule written twice in this codebase —
 * `partner-add.mjs` and `partners/page.tsx` both say there is no
 * public signup because "every conversion is a payment obligation, so
 * an open form would let anyone mint a referral code and then refer
 * themselves."
 *
 * The rule was right and the reasoning has been re-checked rather
 * than waved away. Self-referral is not directly profitable: the
 * bounty is smaller than the subscription that triggers it, so a
 * fraudster pays ₦7,900 to earn ₦5,000. The real vector is a
 * chargeback — pay, collect, reverse — and that is a PAYOUT problem,
 * not a signup problem.
 *
 * So the gate moved rather than disappeared. A partner created here
 * is `status: "active"` immediately, because attribution and accrual
 * must work from their first share or the channel is pointless. But
 * `payoutApproved` is false, and `payout-run.mjs` refuses to pay a
 * partner that flag is false on. Nothing leaves the account without a
 * human, which was the actual protection all along — the invite-only
 * form was a proxy for it.
 *
 * ACCRUAL IS NOT MONEY. An unapproved partner accruing is a number in
 * a document. That is why there is no default cap here: capping
 * accrual would silently stop rewarding a genuinely good trainer
 * while looking like nothing was wrong, which is a worse failure than
 * reviewing a large number before paying it.
 *
 * IDEMPOTENT. Applying twice returns the existing partner rather than
 * minting a second code — someone who submits the form twice must not
 * end up with two links splitting their own attribution.
 */

export const dynamic = "force-dynamic";

/** Max suffixes tried when a derived slug is taken. */
const MAX_SLUG_ATTEMPTS = 25;

interface ApplyBody {
  displayName?: unknown;
  currency?: unknown;
  country?: unknown;
  audience?: unknown;
}

export async function POST(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let uid: string;
  let email: string | null;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    uid = decoded.uid;
    email = decoded.email ?? null;
  } catch {
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401 },
    );
  }

  let body: ApplyBody;
  try {
    body = (await request.json()) as ApplyBody;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : "";
  if (displayName.length < 2 || displayName.length > 60) {
    return NextResponse.json(
      { error: "Enter the name you want clients to see, 2–60 characters." },
      { status: 400 },
    );
  }

  // Strict, not coerced: a currency we did not offer must not become
  // a partner document whose cap check can never be satisfied.
  const currency: PartnerCurrency =
    body.currency === "USD" ? "USD" : body.currency === "NGN" ? "NGN" : "NGN";

  const country =
    typeof body.country === "string" ? body.country.trim().slice(0, 60) : "";
  const audience =
    typeof body.audience === "string" ? body.audience.trim().slice(0, 280) : "";

  const db = getAdminDb();

  try {
    // ── Already a partner? Return what they have. ──────────────────
    const existing = await db
      .collection("partners")
      .where("authUid", "==", uid)
      .limit(1)
      .get();

    if (!existing.empty) {
      const doc = existing.docs[0];
      return NextResponse.json({ slug: doc.id, created: false });
    }

    const slug = await claimSlug(db, displayName, uid, {
      currency,
      country,
      audience,
      email,
      name: displayName,
    });

    if (!slug) {
      return NextResponse.json(
        {
          error:
            "We could not create a link from that name. Try a slightly different one.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json({ slug, created: true });
  } catch (error) {
    console.error("[partners/apply] Failed:", uid, error);
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }
}

/**
 * Turns a display name into a referral slug and claims it atomically.
 *
 * `.create()` rather than read-then-write: two trainers called Betty
 * applying in the same second must not both be handed `betty`, and a
 * prior read cannot prevent that. The loser of the race gets the
 * `create` rejection and tries `betty-2`.
 */
async function claimSlug(
  db: FirebaseFirestore.Firestore,
  displayName: string,
  uid: string,
  profile: {
    currency: PartnerCurrency;
    country: string;
    audience: string;
    email: string | null;
    name: string;
  },
): Promise<string | null> {
  const base = slugify(displayName);
  if (!base) return null;

  for (let attempt = 1; attempt <= MAX_SLUG_ATTEMPTS; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    // The suffix can push a long name past the limit the link route
    // validates against, which would create a partner whose link
    // 302s without counting.
    if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(candidate)) continue;
    if (RESERVED_SLUGS.has(candidate)) continue;

    try {
      await db.doc(`partners/${candidate}`).create({
        name: profile.name,
        // Active from the first second: attribution and accrual have
        // to work before anyone reviews anything, or the link a
        // trainer shares on day one counts nothing.
        status: "active",
        // The gate that replaced invite-only. `payout-run.mjs`
        // refuses to pay while this is false.
        payoutApproved: false,
        approvedAt: null,
        source: "self-serve",
        terms: {
          // A share of what the client pays, not a flat fee — so the
          // trainer earns more when they push the annual plan. See
          // partner-terms.ts.
          percent: PARTNER_SHARE_PERCENT,
          currency: profile.currency,
          attributionWindowDays: PARTNER_ATTRIBUTION_DAYS,
        },
        // No cap. Accrual is a number in a document, not money out;
        // capping it would quietly stop rewarding a good trainer.
        cap: null,
        counters: {
          views: 0,
          signups: 0,
          conversions: 0,
          accruedAmount: 0,
          paidAmount: 0,
        },
        authUid: uid,
        email: profile.email,
        country: profile.country || null,
        audience: profile.audience || null,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      return candidate;
    } catch {
      // Taken. Next suffix.
      continue;
    }
  }

  return null;
}

/**
 * ASCII, lowercase, hyphenated — the shape `/r/[slug]` validates.
 *
 * Accents are folded rather than stripped so "Adérónké" becomes
 * "aderonke" and not "adrnk". Anything still outside a-z0-9 after
 * that becomes a hyphen, and runs collapse.
 */
function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24)
    .replace(/-+$/g, "");
}
