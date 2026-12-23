// src/app/api/coach/clients/route.ts
import { NextResponse } from "next/server";
import type { QueryDocumentSnapshot } from "firebase-admin/firestore";

import { getAdminAuth } from "@/lib/firebase-admin";
import {
  buildCoachRoster,
  partnerForAuthUid,
  setCoachingEnabled,
} from "@/lib/coach-link-admin";
import {
  GRANT_WINDOW_MAX_DAYS,
  defaultGrantWindow,
  shiftISO,
  validISODate,
} from "@/lib/data-grants";

/**
 * ── THE TRAINER'S ROSTER ────────────────────────────────────────────
 * GET returns every connected client's window; POST turns coaching on
 * or off for the trainer's own link.
 *
 * TWO GATES, BOTH ON EVERY REQUEST. The caller must hold a partner
 * document (`partners.authUid`, written only by the apply route and
 * `partner-add.mjs`), and each client in the response must hold a
 * `coachLinks` document in `connected` state. The first makes them a
 * trainer; only the second lets them see anyone. A trainer with
 * coaching switched on and nobody connected gets an empty roster, not
 * a list of the people they referred.
 *
 * 404 RATHER THAN 403 for a signed-in non-partner, matching
 * `/api/partners/me`: whether an account is a partner is not a fact
 * this endpoint should confirm to someone who is not one.
 */

export const dynamic = "force-dynamic";

/**
 * A discriminated union with `error: null` on the success arm, rather
 * than an arm with no `error` key at all.
 *
 * The obvious shape — `{ error } | { partner, slug }` — does not
 * narrow with `"error" in trainer`, because TypeScript widens the
 * success arm's `error` to `undefined` and `unauthorized()` then sees
 * `"unauthenticated" | "not_partner" | undefined`. Naming the field on
 * both arms makes a plain truthiness check narrow correctly.
 */
type TrainerResult =
  | { error: "unauthenticated" | "not_partner" }
  | { error: null; partner: QueryDocumentSnapshot; slug: string };

async function trainerFrom(request: Request): Promise<TrainerResult> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return { error: "unauthenticated" };

  let uid: string;
  try {
    uid = (await getAdminAuth().verifyIdToken(token)).uid;
  } catch {
    return { error: "unauthenticated" };
  }

  const partner = await partnerForAuthUid(uid);
  if (!partner) return { error: "not_partner" };
  return { error: null, partner, slug: partner.id };
}

function unauthorized(kind: "unauthenticated" | "not_partner") {
  return kind === "unauthenticated"
    ? NextResponse.json(
        { error: "Your session has expired. Please sign in again." },
        { status: 401 },
      )
    : NextResponse.json({ error: "Not found." }, { status: 404 });
}

export async function GET(request: Request) {
  const trainer = await trainerFrom(request);
  if (trainer.error) return unauthorized(trainer.error);

  const url = new URL(request.url);
  const today = new Date().toISOString().slice(0, 10);
  const [defaultFrom, defaultTo] = defaultGrantWindow(today);

  const to = validISODate(url.searchParams.get("to")) ?? defaultTo;
  let from = validISODate(url.searchParams.get("from")) ?? defaultFrom;

  // Clamped rather than rejected. A trainer dragging a date picker
  // past the limit should see 92 days, not an error — and the cap is
  // what bounds the per-client fan-out in `buildCoachRoster`.
  if (from > to) from = to;
  const earliest = shiftISO(to, -(GRANT_WINDOW_MAX_DAYS - 1));
  if (from < earliest) from = earliest;

  try {
    return NextResponse.json(
      await buildCoachRoster(trainer.partner, trainer.slug, from, to),
    );
  } catch (error) {
    console.error("[coach/clients] Failed:", trainer.slug, error);
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }
}

/**
 * Opt in to coaching.
 *
 * SEPARATE FROM BEING A PARTNER, because most partners are not
 * coaches. A media partner who shares a link has no business being
 * offered someone's training log, and their referred users should
 * never see a prompt asking whether to share it — so the prompt in
 * `getCoachLinkState` is gated on this flag, and this flag is off
 * until the trainer sets it.
 *
 * TURNING IT OFF DOES NOT DISCONNECT ANYONE. It stops new prompts.
 * Severing a live connection is the trainee's decision, not the
 * trainer's — a trainer who wants to stop coaching someone can simply
 * stop assigning, and a trainee who wants it to end has a disconnect
 * button that does not consult anybody.
 */
export async function POST(request: Request) {
  const trainer = await trainerFrom(request);
  if (trainer.error) return unauthorized(trainer.error);

  let body: { coachingEnabled?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  if (typeof body.coachingEnabled !== "boolean") {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  try {
    await setCoachingEnabled(trainer.slug, body.coachingEnabled);
    return NextResponse.json({ coachingEnabled: body.coachingEnabled });
  } catch (error) {
    console.error("[coach/clients] Toggle failed:", trainer.slug, error);
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }
}
