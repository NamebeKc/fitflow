// src/components/coach/CoachConnectPrompt.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Loader2, ShieldCheck, X } from "lucide-react";

import { track } from "@/lib/analytics";
import { useAuth } from "@/components/providers/AuthProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import {
  COACH_NEVER_SHARES,
  COACH_SHARES,
  type CoachLinkState,
} from "@/lib/coach-link";

/**
 * ── THE CONSENT PROMPT ──────────────────────────────────────────────
 * Shown once, to a trainee whose trainer has opted in to coaching.
 * This component is the entire disclosure: whatever it says is what
 * the trainer gets, because `COACH_SHARES` and `COACH_NEVER_SHARES`
 * are the same arrays the roster builder is written against.
 *
 * ── FOUR THINGS IT DOES ON PURPOSE ──────────────────────────────────
 *
 * 1. IT LISTS WHAT IS NOT SHARED, not only what is. A permission
 *    dialog that only enumerates what it takes reads as a formality.
 *    Weight, body measurements, blood pressure and anything said to
 *    the AI coach are named, because those are what people are
 *    actually worried about and the answer is reassuring.
 *
 * 2. THE TRAINEE NAMES THEMSELVES. The field is pre-filled with the
 *    first name on their profile and they can change it to anything.
 *    It is the only string about them the trainer ever reads — their
 *    email never goes anywhere near this.
 *
 * 3. "NOT NOW" IS FINAL AND SAYS SO. It writes a declined record, so
 *    the prompt never returns. A consent question that reappears is
 *    not a question.
 *
 * 4. IT NEVER APPEARS TWICE AND NEVER BLOCKS ANYTHING. No modal, no
 *    overlay, no dismissal counter in localStorage — the server knows
 *    whether it has been answered, which is the only place that
 *    survives a new device.
 * ─────────────────────────────────────────────────────────────────────
 */

export function CoachConnectPrompt() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [state, setState] = useState<CoachLinkState | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState<"connect" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/coach-link", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return;
      setState((await response.json()) as CoachLinkState);
    } catch {
      // Silent. Nothing on this dashboard depends on the prompt.
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (profile?.firstName && !displayName) setDisplayName(profile.firstName);
  }, [profile, displayName]);

  const invite = state?.invite ?? null;

  useEffect(() => {
    if (invite) track("coach_connect_prompted", { partner: invite.partnerSlug });
  }, [invite]);

  async function answer(action: "connect" | "decline") {
    if (!user || !invite || busy) return;
    setBusy(action);
    setError(null);
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/coach-link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          partnerSlug: invite.partnerSlug,
          displayName,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(payload.error ?? "That didn't work. Try again in a moment.");
        setBusy(null);
        return;
      }

      track(
        action === "connect" ? "coach_connected" : "coach_connect_declined",
        { partner: invite.partnerSlug },
      );
      if (action === "connect") setConnected(true);
      setState((await response.json()) as CoachLinkState);
      setBusy(null);
    } catch {
      setError("That didn't work. Try again in a moment.");
      setBusy(null);
    }
  }

  // A one-off confirmation after connecting, then nothing. The live
  // connection lives in Profile from here on, where it can be ended.
  if (connected && !invite) {
    return (
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3 rounded-lg border border-moss/25 bg-lime-wash px-4 py-3.5"
      >
        <Check className="size-4 shrink-0 text-moss" strokeWidth={2.5} />
        <p className="text-[14px] leading-relaxed text-ink">
          Connected. You can end this any time from your profile.
        </p>
      </motion.div>
    );
  }

  if (!invite) return null;

  return (
    <AnimatePresence>
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0 }}
        aria-labelledby="coach-connect-heading"
        className="rounded-lg border border-rule bg-paper-raised p-6"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-lime-wash">
            <ShieldCheck className="size-4 text-moss" strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
              Your trainer
            </p>
            <h2
              id="coach-connect-heading"
              className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink"
            >
              Train with {invite.trainerName} inside AdimFit?
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
              You joined through {invite.trainerName}&apos;s link. If you
              connect, they can see whether you trained and set your sessions
              for the week — and your AI coach will build around what they set.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <ShareList
            tone="shared"
            heading="What they'll see"
            items={COACH_SHARES}
          />
          <ShareList
            tone="private"
            heading="What stays private"
            items={COACH_NEVER_SHARES}
          />
        </div>

        <label className="mt-6 block">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
            The name {invite.trainerName} will see
          </span>
          <input
            type="text"
            value={displayName}
            maxLength={40}
            onChange={(event) => setDisplayName(event.target.value)}
            className="mt-1.5 w-full rounded-md border border-rule bg-paper px-3.5 py-3 text-[15px] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-moss focus-visible:ring-2 focus-visible:ring-moss"
            placeholder="First name, or whatever you like"
          />
        </label>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-md border border-danger/25 bg-laterite-wash px-3.5 py-2.5 text-[13px] leading-relaxed text-danger"
          >
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void answer("connect")}
            disabled={busy !== null || displayName.trim().length === 0}
            className="flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-3 text-[15px] font-semibold text-on-lime outline-none transition-all hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px disabled:opacity-40"
          >
            {busy === "connect" ? (
              <Loader2 className="size-4 animate-spin" strokeWidth={2.5} />
            ) : (
              <Check className="size-4" strokeWidth={2.5} />
            )}
            Connect
          </button>
          <button
            type="button"
            onClick={() => void answer("decline")}
            disabled={busy !== null}
            className="flex items-center gap-2 rounded-full border border-rule px-5 py-3 text-[14px] text-ink-muted outline-none transition-colors hover:bg-paper-sunken hover:text-ink disabled:opacity-40"
          >
            {busy === "decline" ? (
              <Loader2 className="size-3.5 animate-spin" strokeWidth={2.5} />
            ) : (
              <X className="size-3.5" strokeWidth={2.5} />
            )}
            No thanks
          </button>
        </div>

        <p className="mt-4 text-[12px] leading-relaxed text-ink-faint">
          Connecting changes nothing about your subscription, and you can end it
          in one tap from your profile. Saying no keeps everything exactly as it
          is — we won&apos;t ask again.
        </p>
      </motion.section>
    </AnimatePresence>
  );
}

function ShareList({
  tone,
  heading,
  items,
}: {
  tone: "shared" | "private";
  heading: string;
  items: readonly string[];
}) {
  return (
    <div className="rounded-md border border-rule bg-paper-sunken p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
        {heading}
      </p>
      <ul className="mt-2.5 space-y-1.5">
        {items.map((item) => (
          <li
            key={item}
            className="flex gap-2 text-[13px] leading-relaxed text-ink-muted"
          >
            <span
              aria-hidden
              className={
                tone === "shared"
                  ? "mt-[7px] size-1.5 shrink-0 rounded-full bg-moss"
                  : "mt-[7px] size-1.5 shrink-0 rounded-full bg-ink-faint"
              }
            />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
