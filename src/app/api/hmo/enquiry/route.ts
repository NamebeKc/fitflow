// src/app/api/hmo/enquiry/route.ts
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";

import { getAdminDb } from "@/lib/firebase-admin";
import { mailer } from "@/lib/email/mailer";
import {
  ENQUIRY_FIELDS,
  ENQUIRY_QUESTIONS,
  answerLabel,
  parseEnquiry,
  type HmoEnquiry,
} from "@/lib/hmo-enquiry";
import { SITE_URL } from "@/lib/site";

/**
 * ── HEALTH PLAN ENQUIRIES ───────────────────────────────────────────
 * The only write endpoint on this site that takes input from somebody
 * with no account, so the rules are different from everywhere else.
 *
 * IT CANNOT GRANT ANYTHING. A submission here creates one document in
 * a collection no client can read and sends one email. It does not
 * create an organisation, does not enrol a member, and does not put a
 * consent prompt in front of anybody — `org-add.mjs` does that, by
 * hand, deliberately, for the reasons stated in its own header. An
 * endpoint that enrolled people on an unauthenticated form would be a
 * consent prompt forgeable by anyone who found the URL.
 *
 * THE DATABASE WRITE COMES FIRST AND THE EMAIL SECOND, and a failed
 * email does not fail the request. The enquiry is already captured at
 * that point; returning an error would make the person submit again,
 * producing a second record and a second notification for one lead.
 * A send failure is logged and the record carries `notified: false`
 * so it can be swept later.
 *
 * ONE PER ADDRESS PER DAY. The document id is a hash of the email and
 * the date, written with `.create()`, so a double-tapped button or a
 * refreshed tab resolves to the same record rather than two. It is
 * not spam protection — it is the same idempotency discipline used
 * for renewal shares, applied to the cheapest possible key.
 *
 * NO PERSONAL DATA GOES ANYWHERE ELSE. No analytics event carries the
 * name, address or organisation; the client fires a count and nothing
 * more.
 */

export const dynamic = "force-dynamic";

/** Caps the body before parsing. 16 KB is far more than the form sends. */
const MAX_BODY_BYTES = 16_384;

function dayKey(email: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${email}|${today}`).digest("hex").slice(0, 32);
}

/**
 * The notification, as plain text.
 *
 * Built from ENQUIRY_QUESTIONS rather than a hand-written list, so a
 * question added to the flow appears here without anybody
 * remembering — the failure this file is most likely to suffer is a
 * seventh question that silently never reaches the inbox.
 */
function notificationBody(enquiry: HmoEnquiry): string {
  const lines = ENQUIRY_FIELDS.map((field) => {
    const prompt = ENQUIRY_QUESTIONS.find((entry) => entry.id === field)?.prompt;
    return `${prompt}\n  → ${answerLabel(field, enquiry.answers[field])}`;
  });

  return [
    `${enquiry.organisation} — health plan enquiry`,
    "",
    `Name:          ${enquiry.name}`,
    `Email:         ${enquiry.email}`,
    `Organisation:  ${enquiry.organisation}`,
    enquiry.phone ? `Phone:         ${enquiry.phone}` : null,
    "",
    ...lines,
    "",
    enquiry.note ? `They added:\n${enquiry.note}\n` : null,
    "—",
    `Reply directly to this email to reach them.`,
    `${SITE_URL}/hmos`,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

export async function POST(request: Request) {
  let body: unknown;

  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "That is too long." }, { status: 413 });
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Could not read that." }, { status: 400 });
  }

  const parsed = parseEnquiry(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.reason }, { status: 400 });
  }

  const enquiry = parsed.enquiry;

  // `getAdminDb()` throws when the service-account credentials are
  // missing or cannot be exchanged for a token. Uncaught, that became
  // Next's HTML error page rather than JSON — and the form, parsing
  // it, told the reader we could not be reached. Every exit from this
  // route is JSON so the message a person sees matches what happened.
  let ref;
  try {
    ref = getAdminDb()
      .collection("hmoEnquiries")
      .doc(dayKey(enquiry.email));
  } catch (error) {
    console.error("[hmo/enquiry] admin unavailable:", error);
    return NextResponse.json(
      { error: "We could not record that. Please email us instead." },
      { status: 503 },
    );
  }

  try {
    await ref.create({
      ...enquiry,
      createdAt: Timestamp.now(),
      notified: false,
      source: "hmos-page",
    });
  } catch (error) {
    // `.create()` throws ALREADY_EXISTS on the second submission from
    // the same address today. That is a success from the sender's
    // point of view — their enquiry is recorded — so it is reported
    // as one rather than as an error they would try to fix.
    const code = (error as { code?: number | string })?.code;
    if (code === 6 || code === "already-exists") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    console.error("[hmo/enquiry] write failed:", error);
    return NextResponse.json(
      { error: "We could not record that. Please email us instead." },
      { status: 500 },
    );
  }

  // Everything below is best-effort. The enquiry is already saved.
  try {
    const to = process.env.HMO_ENQUIRY_TO ?? process.env.MAIL_REPLY_TO;
    if (!to) {
      console.warn("[hmo/enquiry] no recipient configured; record saved only");
    } else {
      const result = await mailer.send({
        to,
        subject: `Health plan enquiry — ${enquiry.organisation}`,
        text: notificationBody(enquiry),
        // So a reply goes to the HMO rather than to ourselves. This is
        // the whole reason the enquiry is worth collecting.
        replyTo: enquiry.email,
        tags: { kind: "hmo_enquiry" },
      });
      if (result.sent) await ref.update({ notified: true });
      else console.warn("[hmo/enquiry] not sent:", result.skipped ?? result.error);
    }
  } catch (error) {
    console.error("[hmo/enquiry] notification failed:", error);
  }

  return NextResponse.json({ ok: true });
}
