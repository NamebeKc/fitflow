// src/app/api/grants/route.ts
import { NextResponse } from "next/server";

import { getAdminAuth } from "@/lib/firebase-admin";
import { getGrantState, setGrant } from "@/lib/data-grants-admin";
import { GRANT_SCOPES, type GrantKind } from "@/lib/data-grants";

/**
 * ── THE MEMBER'S SIDE OF EVERY CONSENT DECISION ─────────────────────
 * GET asks "is there anything to decide, and who can see me?"; POST
 * records the decision. One route for a trainer, a gym and a health
 * plan, because the decision is the same decision and a second
 * endpoint would be a second place for the rules to drift.
 *
 * THERE IS NO WAY TO ACT FOR SOMEONE ELSE. The uid comes from the
 * verified token and never from the body, so the worst a forged
 * request can do is grant or revoke the caller's own access.
 *
 * REVOKING IS NEVER REFUSED for a reason that is not an error: a
 * suspended counterparty, a lapsed claim or connections switched off
 * at their end must not be able to trap somebody in a disclosure.
 * See `setGrant`.
 */

export const dynamic = "force-dynamic";

const ACTIONS = new Set(["grant", "decline", "revoke"]);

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
    return NextResponse.json(await getGrantState(uid));
  } catch (error) {
    console.error("[grants] State failed:", uid, error);
    // An empty state rather than a 503: a prompt that does not appear
    // is a missed opportunity, while an error on the dashboard is a
    // bug the user sees. This endpoint is never load-bearing.
    return NextResponse.json({ invite: null, connections: [] });
  }
}

export async function POST(request: Request) {
  const uid = await uidFrom(request);
  if (!uid) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let body: {
    action?: unknown;
    kind?: unknown;
    counterpartyId?: unknown;
    displayName?: unknown;
    counterpartyReference?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const kind = typeof body.kind === "string" ? body.kind : "";
  const counterpartyId =
    typeof body.counterpartyId === "string"
      ? body.counterpartyId.trim().toLowerCase()
      : "";
  const displayName =
    typeof body.displayName === "string" ? body.displayName : "";
  const counterpartyReference =
    typeof body.counterpartyReference === "string"
      ? body.counterpartyReference
      : "";

  // `kind in GRANT_SCOPES` is the whole allow-list. There is no
  // employer scope, so "employer" fails here with a 400 and cannot be
  // smuggled past by a client that invents it.
  if (
    !ACTIONS.has(action) ||
    !(kind in GRANT_SCOPES) ||
    !/^[a-z0-9][a-z0-9-]{1,30}$/.test(counterpartyId)
  ) {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const scope = GRANT_SCOPES[kind as GrantKind];

  if (action === "grant") {
    if (displayName.trim().length < 1) {
      return NextResponse.json(
        { error: `Choose the name your ${scope.label.toLowerCase()} will see.` },
        { status: 400 },
      );
    }
    if (scope.referenceLabel && counterpartyReference.trim().length < 1) {
      return NextResponse.json(
        { error: `${scope.referenceLabel} is needed to match your record.` },
        { status: 400 },
      );
    }
  }

  try {
    const result = await setGrant(
      uid,
      kind as GrantKind,
      counterpartyId,
      action as "grant" | "decline" | "revoke",
      displayName,
      counterpartyReference,
    );

    if (!result.ok) {
      return NextResponse.json(
        {
          error:
            result.reason === "no_claim"
              ? "We have no record of them referring or enrolling you, so there is nothing to connect."
              : result.reason === "reference_required"
                ? `${scope.referenceLabel} is needed to match your record.`
                : "They are not taking connections through AdimFit right now.",
        },
        { status: 409 },
      );
    }

    // The fresh state, so the caller never has to guess what it did.
    return NextResponse.json(await getGrantState(uid));
  } catch (error) {
    console.error("[grants] Write failed:", uid, kind, counterpartyId, error);
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }
}
