// src/components/coach/GrantPrompt.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Loader2, ShieldCheck, X } from "lucide-react";

import { track } from "@/lib/analytics";
import { useAuth } from "@/components/providers/AuthProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import {
  GRANT_SCOPES,
  LOGGING_HONESTY_SHARED,
  type GrantState,
} from "@/lib/data-grants";

/**
 * ── THE CONSENT PROMPT ──────────────────────────────────────────────
 * One component for a trainer, a gym and a health plan. The prompt
 * is shown once, only to somebody a counterparty has a recorded claim
 * to ask — referred them, or enrolled them.
 *
 * ── IT PRINTS THE SCOPE, IT DOES NOT DESCRIBE IT ────────────────────
 * The two lists below are `GRANT_SCOPES[kind].shares` and
 * `.withholds` rendered verbatim, and the payload the counterparty
 * receives is built by `projectMember` from the `fields` on the same
 * object. There is no second description of this anywhere, which is
 * the point: the screen cannot become a stale account of what is
 * disclosed, because the disclosure is filtered by the thing the
 * screen is printing.
 *
 * ── FIVE THINGS IT DOES ON PURPOSE ──────────────────────────────────
 *
 * 1. IT LISTS WHAT IS NOT SHARED, not only what is. A permission
 *    dialog that enumerates only what it takes reads as a formality.
 *    Weight, measurements, blood pressure and anything said to the AI
 *    coach are named, because those are what people actually worry
 *    about and the answer is reassuring.
 *
 * 2. THE PERSON NAMES THEMSELVES. Pre-filled with the first name on
 *    their profile and editable to anything. It is the only string
 *    about them the counterparty ever reads; their email never goes
 *    near this.
 *
 * 3. IT SAYS, HERE, THAT THE LOG IS WHAT THEY TYPED. A consent screen
 *    that implies the counterparty will see verified activity is
 *    misleading in both directions — AdimFit has no sensor, and the
 *    person should know their own entries are the entire picture.
 *
 * 4. "NO THANKS" IS FINAL AND SAYS SO. It writes a declined record,
 *    so the prompt never returns. A consent question that reappears
 *    is not a question.
 *
 * 5. IT NEVER BLOCKS ANYTHING. No modal, no overlay, no dismissal
 *    counter in localStorage — the server knows whether it has been
 *    answered, which is the only place that survives a new device.
 * ─────────────────────────────────────────────────────────────────────
 */

export function GrantPrompt() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [state, setState] = useState<GrantState | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState<"grant" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [granted, setGranted] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/grants", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return;
      setState((await response.json()) as GrantState);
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
  const scope = invite ? GRANT_SCOPES[invite.kind] : null;

  useEffect(() => {
    if (invite) {
      track("grant_prompted", {
        kind: invite.kind,
        counterparty: invite.counterpartyId,
      });
    }
  }, [invite]);

  async function answer(action: "grant" | "decline") {
    if (!user || !invite || busy) return;
    setBusy(action);
    setError(null);
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/grants", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          kind: invite.kind,
          counterpartyId: invite.counterpartyId,
          displayName,
          counterpartyReference: reference,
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

      track(action === "grant" ? "grant_given" : "grant_declined", {
        kind: invite.kind,
        counterparty: invite.counterpartyId,
      });
      if (action === "grant") setGranted(true);
      setState((await response.json()) as GrantState);
      setBusy(null);
    } catch {
      setError("That didn't work. Try again in a moment.");
      setBusy(null);
    }
  }

  // A one-off confirmation, then nothing. The live grant lives in
  // Profile from here on, where it can be ended.
  if (granted && !invite) {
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

  if (!invite || !scope) return null;

  const canSubmit =
    busy === null &&
    displayName.trim().length > 0 &&
    (!scope.referenceLabel || reference.trim().length > 0);

  return (
    <AnimatePresence>
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0 }}
        aria-labelledby="grant-prompt-heading"
        className="rounded-lg border border-rule bg-paper-raised p-6"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-lime-wash">
            <ShieldCheck className="size-4 text-moss" strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
              {scope.label}
            </p>
            <h2
              id="grant-prompt-heading"
              className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink"
            >
              {headline(invite.kind, invite.name)}
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
              {explainer(invite.kind, invite.name)}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <ScopeList
            tone="shared"
            heading={`What ${invite.name} will see`}
            items={scope.shares}
          />
          <ScopeList
            tone="private"
            heading="What stays private"
            items={scope.withholds}
          />
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Field
            label={`The name ${invite.name} will see`}
            value={displayName}
            onChange={setDisplayName}
            placeholder="First name, or whatever you like"
            max={40}
          />
          {scope.referenceLabel && (
            <Field
              label={scope.referenceLabel}
              value={reference}
              onChange={setReference}
              placeholder="As it appears on your card"
              max={60}
            />
          )}
        </div>

        {/* Said here rather than only on the log form, because this is
            the screen where a false entry acquires an audience. */}
        <p className="mt-4 rounded-md border border-rule bg-paper-sunken px-3.5 py-3 text-[13px] leading-relaxed text-ink-muted">
          {LOGGING_HONESTY_SHARED}
        </p>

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
            onClick={() => void answer("grant")}
            disabled={!canSubmit}
            className="flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-3 text-[15px] font-semibold text-on-lime outline-none transition-all hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px disabled:opacity-40"
          >
            {busy === "grant" ? (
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
          Connecting changes nothing about your subscription or your cover, and
          you can end it in one tap from your profile. Saying no keeps
          everything exactly as it is — we won&apos;t ask again.
        </p>
      </motion.section>
    </AnimatePresence>
  );
}

/* ── Per-kind wording ─────────────────────────────────────────────── */

/**
 * The three kinds need genuinely different sentences, not one
 * sentence with the noun swapped. A trainer is a person offering to
 * coach you; a gym is a place you attend; a health plan is an
 * institution that may pay you for activity. Treating them the same
 * would make all three vague.
 */
function headline(kind: string, name: string): string {
  if (kind === "trainer") return `Train with ${name} inside AdimFit?`;
  if (kind === "gym") return `Let ${name} see that you're training?`;
  return `Let ${name} count your training?`;
}

function explainer(kind: string, name: string): string {
  if (kind === "trainer") {
    return `You joined through ${name}'s link. If you connect, they can see whether you trained and set your sessions for the week — and your AI coach will build around what they set.`;
  }
  if (kind === "gym") {
    return `${name} has you as a member. If you connect, they can see which days you trained and how much — nothing about what you did or why.`;
  }
  return `${name} has you as an enrollee and can count your activity towards whatever reward or benefit they offer for it. If you connect, they see your training days and whether each month met the 150-minutes-a-week mark. They cannot see what you did, and your employer never sees any of it.`;
}

/* ── Bits ─────────────────────────────────────────────────────────── */

function ScopeList({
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

function Field({
  label,
  value,
  onChange,
  placeholder,
  max,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  max: number;
}) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
        {label}
      </span>
      <input
        type="text"
        value={value}
        maxLength={max}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-1.5 w-full rounded-md border border-rule bg-paper px-3.5 py-3 text-[15px] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-moss focus-visible:ring-2 focus-visible:ring-moss"
      />
    </label>
  );
}
