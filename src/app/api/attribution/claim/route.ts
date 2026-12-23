// src/app/api/attribution/claim/route.ts
import { NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";

/**
 * ── CLAIMING AN ATTRIBUTION ─────────────────────────────────────────
 * Turns a browser's localStorage claim into a server record, once.
 *
 * WHY THIS IS NOT STORED ON `users/{uid}`. Three separate reasons, any
 * one of which is disqualifying:
 *
 * 1. `loadProfile()` treats the existence of `users/{uid}` as "this
 *    person has completed onboarding". Writing attribution there
 *    before the wizard runs would create the document early, and every
 *    referred signup would skip onboarding entirely — landing on a
 *    profile screen with no name, age or goal.
 *
 * 2. `saveProfile()` uses `setDoc` WITHOUT merge — a full overwrite.
 *    Finishing onboarding would erase the attribution field, so the
 *    bounty would vanish at exactly the moment the user became real.
 *
 * 3. `users/{uid}` is writable by its owner. Attribution decides who
 *    gets paid; a field a user can edit is a field a user can forge.
 *
 * `attributions/{uid}` is server-only (see firestore.rules) and
 * touched by nothing else.
 * ─────────────────────────────────────────────────────────────────────
 */

/** Matches the client default; the partner's terms override it. */
const DEFAULT_WINDOW_DAYS = 60;
const DAY_MS = 86_400_000;

interface ClaimBody {
  referralCode?: string | null;
  cohort?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  heroVariant?: string | null;
}

/** Bounded, lower-cased, or null. Never trust a browser string. */
function clean(value: unknown, maxLength = 64): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : null;
}

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let uid: string;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401 },
    );
  }

  let body: ClaimBody;
  try {
    body = (await request.json()) as ClaimBody;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const db = getAdminDb();
  const attributionRef = db.doc(`attributions/${uid}`);

  try {
    const written = await db.runTransaction(async (tx) => {
      // ── Reads first. Firestore rejects a transaction that reads
      //    after it writes, so every get happens up here. ──────────
      const existing = await tx.get(attributionRef);
      if (existing.exists) return false; // write-once

      const claimed = clean(body.referralCode);

      // A code only counts if it resolves to a partner we are actually
      // running. Anything else is stored as organic — the campaign
      // fields are still worth keeping for the funnel.
      let referralCode: string | null = null;
      let windowDays = DEFAULT_WINDOW_DAYS;

      if (claimed) {
        const partner = await tx.get(db.doc(`partners/${claimed}`));
        /*
         * ── A PARTNER IS NEVER THEIR OWN REFERRAL ─────────────────
         * `authUid === uid` means this account owns the link it just
         * arrived through, and the claim is dropped — stored as
         * organic, with the campaign fields kept for the funnel.
         *
         * WHY THIS MATTERS MORE THAN IT LOOKS. Self-referral was
         * dismissed as unprofitable when self-serve signup shipped:
         * the bounty is smaller than the subscription that triggers
         * it, so a fraudster pays ₦7,900 to earn ₦2,370. That
         * reasoning was about the FIRST payment and it no longer
         * covers the whole ledger.
         *
         * A trainer who is also a subscriber — the common case, since
         * trainers use the app — could click their own link, be
         * attributed to themselves, grant their own coaching
         * connection (`hasClaim` reads exactly this field), and then
         * collect the 10% renewal share on their own subscription
         * every month, for ever, for no work. Small money and
         * entirely self-dealing, and the kind of row that is
         * indistinguishable from a real one once it is in the ledger.
         *
         * Blocked here, at the source, because every downstream
         * payment path reads this document. `hasClaim` blocks it a
         * second time for a record written before this guard existed.
         */
        const ownsThisLink = partner.get("authUid") === uid;
        if (partner.exists && partner.get("status") === "active" && !ownsThisLink) {
          referralCode = claimed;
          windowDays =
            partner.get("terms.attributionWindowDays") ?? DEFAULT_WINDOW_DAYS;
        } else if (ownsThisLink) {
          console.warn("[attribution/claim] Self-referral dropped:", claimed);
        }
      }

      // ── Writes ────────────────────────────────────────────────────
      const now = Timestamp.now();
      tx.create(attributionRef, {
        uid,
        referralCode,
        cohort: clean(body.cohort),
        utmSource: clean(body.utmSource),
        utmMedium: clean(body.utmMedium),
        utmCampaign: clean(body.utmCampaign),
        heroVariant: clean(body.heroVariant),
        firstTouchAt: now,
        attributionExpiresAt: Timestamp.fromMillis(
          now.toMillis() + windowDays * DAY_MS,
        ),
      });

      if (referralCode) {
        tx.update(db.doc(`partners/${referralCode}`), {
          "counters.signups": FieldValue.increment(1),
        });
      }

      return true;
    });

    return NextResponse.json({ ok: true, written });
  } catch (error) {
    // Never fail the caller's sign-in over this.
    console.error("[attribution/claim] Failed:", error);
    return NextResponse.json({ ok: false, written: false }, { status: 200 });
  }
}
