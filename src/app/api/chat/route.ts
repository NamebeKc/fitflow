// src/app/api/chat/route.ts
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
import type { UserProfile } from "@/lib/profile";
import type { WorkoutEntry } from "@/lib/workouts";

/**
 * ── THE COACH'S REAL BRAIN ──────────────────────────────────────────
 * Authenticated, streaming, and now DATE-AWARE.
 *
 * A language model has no clock. Without being told, it cannot know
 * what "today" is, how long ago a session was, or whether a plan for
 * "Monday" is tomorrow or six days out. Every date fact it needs is
 * computed here and stated explicitly.
 *
 * The coach also emits a structured <plan> block when it prescribes a
 * session, which the client turns into a one-tap logging card.
 * ─────────────────────────────────────────────────────────────────────
 */

const anthropic = new Anthropic();

const MAX_HISTORY_MESSAGES = 20;

interface IncomingMessage {
  role: "user" | "coach";
  content: string;
}

interface ChatRequestBody {
  messages: IncomingMessage[];
  /** IANA zone from the browser, e.g. "Africa/Lagos". */
  timeZone?: string;
}

/**
 * The model, as a constant so cost reporting can name what it priced.
 * Changing it changes the bill — see `src/lib/ops/cost.ts`, which
 * carries the published rates for this model and for the cheaper
 * Sonnet that could replace it.
 */
/**
 * ── THE MODEL, AND THE SAVING NOT YET TAKEN ─────────────────────────
 * Sonnet 5.5 is $2.00/$10.00 per MTok against 4.6's $3.00/$15.00, and
 * $0.10 against $0.30 on cache reads — roughly a third off input and
 * output, two thirds off cached context.
 *
 * That is not a small lever here. AI cost is most of COGS, COGS is
 * what decides whether the referral programme pays for itself, and
 * `claude/adimfit-referral-economics.md` works the whole thing
 * through: at ₦3,500/user/month the annual share can only bear about
 * 8%, at ₦2,000 it bears 26%.
 *
 * SO WHY IS THE DEFAULT STILL 4.6. Because swapping the model that
 * answers a coaching question is a quality change, not a billing
 * change, and it ships behind an eval pass — the ai-evals skill is in
 * the project for exactly this. The env var makes the switch, and the
 * revert, a one-line config change with no deploy.
 */
const MODEL = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-6";

export async function POST(request: Request) {
  // ── Verify the caller is a signed-in AdimFit user ─────────────────
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return NextResponse.json(
      { error: "Sign in to chat with your coach." },
      { status: 401 },
    );
  }

  let uid: string;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    uid = decoded.uid;
  } catch (error) {
    console.error("[/api/chat] Token verification failed:", error);
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401 },
    );
  }

  // ── Entitlement ──────────────────────────────────────────────────
  // Checked HERE, on the server, before any billable work happens.
  // The paywall in the UI is a courtesy; this is the actual gate, and
  // it also starts the trial clock on first use rather than at signup.
  try {
    const billing = await getOrCreateBilling(uid);
    if (!isEntitled(billing)) {
      // The moment a real user actually hits the gate — distinct from
      // `trial_started`, which fires on first use regardless of outcome.
      // `status` separates an expired trial from a lapsed subscription
      // from a payment past its grace period; all three return the same
      // 402 but mean different things for the monetization funnel.
      await trackServer(uid, "entitlement_denied", {
        status: billing.status,
      });
      return NextResponse.json(
        {
          error:
            "Your trial has ended. Subscribe to keep training with your coach.",
          reason: "subscription_required",
        },
        { status: 402 },
      );
    }
  } catch (error) {
    console.error("[/api/chat] Entitlement check failed:", error);
    return NextResponse.json(
      { error: "Couldn't verify your subscription. Please try again." },
      { status: 503 },
    );
  }

  // ── Parse the conversation ────────────────────────────────────────
  let body: ChatRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const history = (body.messages ?? [])
    .filter(
      (message) =>
        (message.role === "user" || message.role === "coach") &&
        typeof message.content === "string" &&
        message.content.trim().length > 0,
    )
    .slice(-MAX_HISTORY_MESSAGES);

  if (history.length === 0 || history[history.length - 1].role !== "user") {
    return NextResponse.json(
      { error: "The last message must be from the user." },
      { status: 400 },
    );
  }

  // Repair the conversation before sending it on. See normalizeHistory
  // — a transcript with consecutive same-role turns is rejected by the
  // API outright, and once one exists every later request fails too.
  const conversation = normalizeHistory(history);

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      {
        error:
          "Server is missing ANTHROPIC_API_KEY. Add it to .env.local and restart the dev server.",
      },
      { status: 500 },
    );
  }

  // ── Load this user's own profile + workouts ──────────────────────
  let profile: UserProfile | null;
  let workouts: WorkoutEntry[];
  try {
    [profile, workouts] = await Promise.all([
      loadProfileForUid(uid),
      loadWorkoutsForUid(uid),
    ]);
  } catch (error) {
    console.error("[/api/chat] Failed to load user context:", error);
    return NextResponse.json(
      {
        error:
          "I couldn't reach your training data just now, so I'd rather not guess. Please try again in a moment.",
      },
      { status: 503 },
    );
  }

  const timeZone = isValidTimeZone(body.timeZone)
    ? (body.timeZone as string)
    : "UTC";

  /*
   * ── WORK A HUMAN TRAINER HAS SET ─────────────────────────────────
   * Three days, in the user's own zone: today and the next two. Not
   * the whole week, because the coach only needs to know what it must
   * not contradict and what it should help them get to.
   *
   * `loadAssignments` swallows its own failures and returns an empty
   * map, which is the right degradation: a coach that has lost sight
   * of the trainer's plan still answers, it just answers as though
   * there were none. Failing the request instead would break chat for
   * a feature almost no user has.
   */
  const todayForUser = todayInZone(timeZone);
  const assignments = await loadAssignments(uid, [
    todayForUser,
    shiftISO(todayForUser, 1),
    shiftISO(todayForUser, 2),
  ]);

  // ── Stream Claude's reply ─────────────────────────────────────────
  const encoder = new TextEncoder();

  /**
   * Usage is collected from the stream itself rather than from a
   * `finalMessage()` await, so a stream that dies halfway still
   * reports what it burned. A truncated request costs real money and
   * is exactly the kind that would otherwise go unmeasured.
   *
   * `message_start` carries the input side, including the cache split.
   * `message_delta` carries the running output count.
   */
  const usage: TokenUsage = { ...EMPTY_USAGE };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      /**
       * KEEP-ALIVE HEARTBEAT.
       *
       * The response returns 200 and sends headers immediately, but the
       * first token can be several seconds away — the system prompt is
       * long, and the model has to read all of it before producing
       * anything. During that window the connection is open with zero
       * bytes flowing, and an idle connection through Google's frontend
       * can be dropped. The server logs a clean 200; the browser sees
       * a rejected fetch and reports "Failed to fetch".
       *
       * A space every few seconds keeps bytes moving. The client skips
       * whitespace-only accumulations, so nothing appears in the
       * transcript — it exists purely so the connection is never idle.
       */
      let firstTokenSent = false;

      controller.enqueue(encoder.encode(" "));

      const heartbeat = setInterval(() => {
        if (firstTokenSent) return;
        try {
          controller.enqueue(encoder.encode(" "));
        } catch {
          // Stream already closed — nothing to keep alive.
        }
      }, 4000);

      try {
        const claudeStream = anthropic.messages.stream({
          model: MODEL,
          // Raised from 1200 when nutrition coaching shipped. A reply
          // that carries a full day of eating alongside the usual
          // reasoning runs past 1200 and was being truncated
          // mid-meal. This is a ceiling, not a spend.
          max_tokens: 2000,
          system: [
            {
              type: "text" as const,
              text: buildStaticRules(),
              // Cached across every request from every user. Reduces
              // both cost on these tokens and — the reason this
              // matters here — time to first token, which is what
              // was letting streams idle long enough to be dropped.
              cache_control: { type: "ephemeral" as const },
            },
            {
              type: "text" as const,
              text: buildUserContext(
                profile,
                workouts,
                timeZone,
                assignments,
              ),
            },
          ],
          messages: conversation,
        });

        for await (const event of claudeStream) {
          if (event.type === "message_start") {
            const u = event.message.usage;
            usage.inputTokens = u.input_tokens ?? 0;
            usage.cacheWriteTokens = u.cache_creation_input_tokens ?? 0;
            usage.cacheReadTokens = u.cache_read_input_tokens ?? 0;
            usage.outputTokens = u.output_tokens ?? 0;
          } else if (event.type === "message_delta") {
            usage.outputTokens = event.usage.output_tokens ?? usage.outputTokens;
          } else if (
            event.type === "content_block_delta" &&
            event.delta.type === "text_delta"
          ) {
            firstTokenSent = true;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
      } catch (error) {
        console.error("[/api/chat] Claude stream failed:", error);
        controller.enqueue(
          encoder.encode(
            "\n\n(The connection to your coach dropped. Please try again.)",
          ),
        );
      } finally {
        clearInterval(heartbeat);
        controller.close();

        // AFTER the stream is closed, deliberately. The user already
        // has their reply; a metrics write must never sit between
        // them and it, and `recordAiUsage` swallows its own errors
        // for the same reason.
        void recordAiUsage(uid, usage, MODEL);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // `no-transform` stops intermediaries from buffering or
      // re-encoding the body, which would defeat streaming entirely.
      "Cache-Control": "no-cache, no-store, no-transform",
      "X-Accel-Buffering": "no",
      "Content-Encoding": "none",
      Connection: "keep-alive",
    },
  });
}

/**
 * Makes a transcript safe to send.
 *
 * The Anthropic API requires strictly alternating user and assistant
 * turns. A transcript can drift out of that shape easily: if a request
 * fails, the user's message stays in the log while no reply is ever
 * written, so the next attempt sends two user turns in a row. That is
 * rejected, which leaves another orphan, which guarantees the next
 * attempt fails too — a conversation that breaks once stays broken
 * forever without this.
 *
 * Repairing here rather than only preventing it client-side matters:
 * it also RESCUES transcripts that are already corrupted, which is the
 * difference between existing users recovering on their own and having
 * to clear their conversation.
 *
 * Consecutive user turns are merged rather than dropped — the person
 * rephrasing three times meant all three, and the last one alone often
 * loses the context of the first.
 */
function normalizeHistory(
  history: IncomingMessage[],
): Array<{ role: "user" | "assistant"; content: string }> {
  const turns: Array<{ role: "user" | "assistant"; content: string }> = [];

  for (const message of history) {
    const role = message.role === "coach" ? "assistant" : "user";
    const content = message.content.trim();
    if (!content) continue;

    const previous = turns[turns.length - 1];

    if (previous && previous.role === role) {
      if (role === "user") {
        // Keep both — a rephrasing still carries intent.
        previous.content = `${previous.content}\n\n${content}`;
      } else {
        // Two assistant turns shouldn't happen; the later one wins.
        previous.content = content;
      }
      continue;
    }

    turns.push({ role, content });
  }

  // The API also requires the first turn to be from the user.
  while (turns.length > 0 && turns[0].role === "assistant") {
    turns.shift();
  }

  return turns;
}
