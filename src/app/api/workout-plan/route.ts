// src/app/api/workout-plan/route.ts
import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

import { getAdminAuth } from "@/lib/firebase-admin";
import { recordAiUsage } from "@/lib/ops/usage";
import { EMPTY_USAGE, type TokenUsage } from "@/lib/ops/cost";
import { getOrCreateBilling } from "@/lib/billing-admin";
import { isEntitled } from "@/lib/subscription";
import { trackServer } from "@/lib/analytics-server";
import {
  buildStaticRules,
  buildUserContext,
  isValidTimeZone,
  loadProfileForUid,
  loadWorkoutsForUid,
  todayInZone,
} from "@/lib/coach-context";
import { loadAssignments } from "@/lib/coach-link-admin";
import { shiftISO } from "@/lib/data-grants";
import { builderRequestText, parseBuilderRequest } from "@/lib/plan-builder";

/**
 * ── PLAN BUILDER ────────────────────────────────────────────────────
 * One-shot version of /api/chat for the Workout tab's "Build with AI
 * coach" sheet. Same auth, same server-side entitlement gate, same
 * system prompt (and therefore the same cached prefix and the same
 * safety rules) — only the transport differs: a single JSON response
 * instead of a stream, because the sheet shows a skeleton plan rather
 * than text arriving word by word.
 *
 * The reply is returned RAW, plan block included. The client parses it
 * with the same `extractPlan` the chat uses, saves the plan, and writes
 * both turns into the Coach transcript so the conversation remembers
 * what it built.
 * ─────────────────────────────────────────────────────────────────────
 */

const anthropic = new Anthropic();

/**
 * Same model as /api/chat, and switched by the same env var, so the
 * cached static prefix is shared and an eval-gated model change moves
 * both surfaces together.
 */
const MODEL = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-6";

/**
 * Appended to the user's request. It does not loosen the plan-block
 * rules; it states the one fact the model cannot infer — that this
 * request came from a form whose only purpose is to produce a session —
 * so the "only offering" and "multi-day overview" exclusions never fire.
 */
const BUILDER_DIRECTIVE = [
  "(Sent from the plan builder on the Workout tab.)",
  "Deliver the session now: two to four short lines on why this session suits me today, then the plan block for that one date.",
  "Prefer exercises that have in-app demonstrations when they fit my equipment and the focus.",
  "If anything I said means I should not train this way today, say so plainly instead and do not emit a plan block.",
].join("\n");

export async function POST(request: Request) {
  // ── Auth ──────────────────────────────────────────────────────────
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return NextResponse.json(
      { error: "Sign in to build a plan with your coach." },
      { status: 401 },
    );
  }

  let uid: string;
  try {
    uid = (await getAdminAuth().verifyIdToken(token)).uid;
  } catch (error) {
    console.error("[/api/workout-plan] Token verification failed:", error);
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401 },
    );
  }

  // ── Entitlement (server-side, before any billable work) ───────────
  try {
    const billing = await getOrCreateBilling(uid);
    if (!isEntitled(billing)) {
      await trackServer(uid, "entitlement_denied", {
        status: billing.status,
        surface: "plan_builder",
      });
      return NextResponse.json(
        {
          error: "Your trial has ended. Subscribe to keep training with your coach.",
          reason: "subscription_required",
        },
        { status: 402 },
      );
    }
  } catch (error) {
    console.error("[/api/workout-plan] Entitlement check failed:", error);
    return NextResponse.json(
      { error: "Couldn't verify your subscription. Please try again." },
      { status: 503 },
    );
  }

  // ── Request ───────────────────────────────────────────────────────
  let builder;
  try {
    builder = parseBuilderRequest(await request.json());
  } catch {
    builder = null;
  }
  if (!builder) {
    return NextResponse.json({ error: "Invalid plan request." }, { status: 400 });
  }

  const timeZone = isValidTimeZone(builder.timeZone)
    ? (builder.timeZone as string)
    : "UTC";

  if (builder.date < todayInZone(timeZone)) {
    return NextResponse.json(
      { error: "Plans can only be built for today or later." },
      { status: 400 },
    );
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "Server is missing ANTHROPIC_API_KEY." },
      { status: 500 },
    );
  }

  // ── Context ───────────────────────────────────────────────────────
  let profile;
  let workouts;
  let assignments;
  try {
    // A trainer's work is loaded exactly as chat loads it (today and
    // the next two days), plus the requested date. If a human trainer
    // has set that day, the shared rules tell the coach not to emit a
    // competing plan block — the sheet then shows its explanation.
    const today = todayInZone(timeZone);
    const dates = Array.from(
      new Set([today, shiftISO(today, 1), shiftISO(today, 2), builder.date]),
    );
    [profile, workouts, assignments] = await Promise.all([
      loadProfileForUid(uid),
      loadWorkoutsForUid(uid),
      loadAssignments(uid, dates),
    ]);
  } catch (error) {
    console.error("[/api/workout-plan] Failed to load user context:", error);
    return NextResponse.json(
      { error: "I couldn't reach your training data just now. Please try again in a moment." },
      { status: 503 },
    );
  }

  const requestText = builderRequestText(builder);
  const usage: TokenUsage = { ...EMPTY_USAGE };

  try {
    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1500,
      system: [
        {
          type: "text" as const,
          text: buildStaticRules(),
          cache_control: { type: "ephemeral" as const },
        },
        {
          type: "text" as const,
          text: buildUserContext(profile, workouts, timeZone, assignments),
        },
      ],
      messages: [
        { role: "user", content: `${requestText}\n\n${BUILDER_DIRECTIVE}` },
      ],
    });

    usage.inputTokens = message.usage.input_tokens ?? 0;
    usage.outputTokens = message.usage.output_tokens ?? 0;
    usage.cacheWriteTokens = message.usage.cache_creation_input_tokens ?? 0;
    usage.cacheReadTokens = message.usage.cache_read_input_tokens ?? 0;

    const reply = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();

    if (!reply) {
      return NextResponse.json(
        { error: "Your coach didn't reply. Please try again." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      request: requestText,
      reply,
      hasPlan: /<plan>[\s\S]*<\/plan>/i.test(reply),
    });
  } catch (error) {
    console.error("[/api/workout-plan] Claude request failed:", error);
    return NextResponse.json(
      { error: "The connection to your coach dropped. Please try again." },
      { status: 502 },
    );
  } finally {
    void recordAiUsage(uid, usage, MODEL);
  }
}
