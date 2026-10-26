// src/app/api/coach-link/route.ts
import { NextResponse } from "next/server";

import { getAdminAuth } from "@/lib/firebase-admin";
import { getCoachLinkState, setCoachLink } from "@/lib/coach-link-admin";

/**
 * ── THE TRAINEE'S SIDE OF THE COACHING CONNECTION ───────────────────
 * GET asks "is there anything to decide, and who can see me?"; POST
 * records the decision. Both are the trainee's own, authenticated by
 * their Firebase ID token — a trainer cannot reach this route for
 * someone else, in either direction.
 *
 * THERE IS NO WAY TO CONNECT SOMEONE ELSE. The uid is taken from the
 * verified token and never from the body, so the worst a forged
 * request can do is connect or disconnect the caller's own account.
 *
 * DISCONNECT IS NEVER REFUSED for a reason that is not an error: a
 * paused partner, a lapsed attribution window or coaching switched
 * off at the trainer's end must not be able to trap someone in a
 * disclosure. See `setCoachLink`.
 */

export const dynamic = "force-dynamic";

const ACTIONS = new Set(["connect", "decline", "disconnect"]);

async function uidFrom(request: Request): Promise<string | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  try {
    return (await getAdminAuth().verifyIdToken(token)).uid;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const uid = await uidFrom(request);
  if (!uid) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    return NextResponse.json(await getCoachLinkState(uid));
  } catch (error) {
    console.error("[coach-link] State failed:", uid, error);
    // An empty state rather than a 503: the prompt not appearing is a
    // missed opportunity, while an error on the dashboard is a bug the
    // user sees. This endpoint is never load-bearing.
    return NextResponse.json({ invite: null, connections: [] });
  }
}

export async function POST(request: Request) {
  const uid = await uidFrom(request);
  if (!uid) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let body: { action?: unknown; partnerSlug?: unknown; displayName?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const slug =
    typeof body.partnerSlug === "string"
      ? body.partnerSlug.trim().toLowerCase()
      : "";
  const displayName =
    typeof body.displayName === "string" ? body.displayName : "";

  if (!ACTIONS.has(action) || !/^[a-z0-9][a-z0-9-]{1,30}$/.test(slug)) {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  if (action === "connect" && displayName.trim().length < 1) {
    return NextResponse.json(
      { error: "Choose the name your trainer will see." },
      { status: 400 },
    );
  }

  try {
    const result = await setCoachLink(
      uid,
      slug,
      action as "connect" | "decline" | "disconnect",
      displayName,
    );

    if (!result.ok) {
      return NextResponse.json(
        {
          error:
            result.reason === "not_referred"
              ? "That trainer didn't refer you, so there's nothing to connect."
              : "That trainer isn't taking clients through AdimFit right now.",
        },
        { status: 409 },
      );
    }

    // The fresh state, so the caller never has to guess what it did.
    return NextResponse.json(await getCoachLinkState(uid));
  } catch (error) {
    console.error("[coach-link] Write failed:", uid, slug, action, error);
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }
}
