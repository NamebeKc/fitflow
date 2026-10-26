// src/components/profile/CoachAccessCard.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";

import { track } from "@/lib/analytics";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  COACH_NEVER_SHARES,
  COACH_SHARES,
  type CoachLinkState,
} from "@/lib/coach-link";

/**
 * ── WHO CAN SEE YOUR TRAINING ───────────────────────────────────────
 * The live record of every coaching connection, with a button that
 * ends one.
 *
 * ── WHY THIS CARD EXISTS SEPARATELY FROM THE PROMPT ─────────────────
 * Consent that cannot be withdrawn in the same number of taps it was
 * given is not consent. The prompt on the dashboard appears once and
 * is gone; this is the permanent address for the question "who is
 * looking at my log, and how do I stop them". It lists the same two
 * disclosure arrays the prompt did, because somebody reading this six
 * months later has forgotten what they agreed to and should not have
 * to take our word for it.
 *
 * NO CONFIRMATION DIALOG ON DISCONNECT, deliberately. The action is
 * free to reverse — their trainer can be reconnected, and the handle
 * is kept so the history survives — while a modal between a person
 * and withdrawing permission is friction in the one direction it must
 * never be.
 *
 * RENDERS NOTHING when there are no connections, which is almost
 * everyone. A card explaining a feature nobody is using is noise on
 * the page where people come to cancel things.
 */
export function CoachAccessCard() {
  const { user } = useAuth();
  const [state, setState] = useState<CoachLinkState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      // Silent: an unreachable endpoint must not break the profile page.
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function disconnect(partnerSlug: string) {
    if (!user || busy) return;
    setBusy(partnerSlug);
    setError(null);
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/coach-link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "disconnect", partnerSlug }),
      });
      if (!response.ok) {
        setError("That didn't work. Try again in a moment.");
        setBusy(null);
        return;
      }
      track("coach_disconnected", { partner: partnerSlug });
      setState((await response.json()) as CoachLinkState);
      setBusy(null);
    } catch {
      setError("That didn't work. Try again in a moment.");
      setBusy(null);
    }
  }

  const connections = state?.connections ?? [];
  if (connections.length === 0) return null;

  return (
    <section
      aria-labelledby="coach-access-heading"
      className="rounded-lg border border-rule bg-paper-raised p-6"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-7 items-center justify-center rounded-full bg-lime-wash">
          <ShieldCheck className="size-3.5 text-moss" strokeWidth={2.25} />
        </span>
        <h2
          id="coach-access-heading"
          className="text-[15px] font-semibold tracking-[-0.01em] text-ink"
        >
          Your trainer&apos;s access
        </h2>
      </div>

      <ul className="mt-4 divide-y divide-rule">
        {connections.map((connection) => (
          <li
            key={connection.partnerSlug}
            className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0"
          >
            <div className="min-w-0">
              <p className="truncate text-[15px] text-ink">
                {connection.trainerName}
              </p>
              <p className="mt-0.5 text-[12px] text-ink-faint">
                Connected since{" "}
                {new Date(connection.connectedAt).toLocaleDateString(undefined, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
                {connection.displayName
                  ? ` · they see you as "${connection.displayName}"`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void disconnect(connection.partnerSlug)}
              disabled={busy !== null}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-rule px-4 py-2 text-[13px] text-ink-muted outline-none transition-colors hover:bg-paper-sunken hover:text-ink disabled:opacity-40"
            >
              {busy === connection.partnerSlug && (
                <Loader2 className="size-3.5 animate-spin" strokeWidth={2.5} />
              )}
              Disconnect
            </button>
          </li>
        ))}
      </ul>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-md border border-danger/25 bg-laterite-wash px-3.5 py-2.5 text-[13px] leading-relaxed text-danger"
        >
          {error}
        </p>
      )}

      <div className="mt-4 grid gap-2 border-t border-rule pt-4 sm:grid-cols-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            They see
          </p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">
            {COACH_SHARES.join(". ")}.
          </p>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            They never see
          </p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">
            {COACH_NEVER_SHARES.join(". ")}.
          </p>
        </div>
      </div>

      <p className="mt-4 text-[12px] leading-relaxed text-ink-faint">
        Disconnecting takes effect immediately — they stop seeing new sessions
        and can no longer set your training. Anything they already set stays in
        your app until you clear it.
      </p>
    </section>
  );
}
