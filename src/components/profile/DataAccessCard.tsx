// src/components/profile/DataAccessCard.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";

import { track } from "@/lib/analytics";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  GRANT_SCOPES,
  WHY_NOT_EMPLOYERS,
  type GrantState,
} from "@/lib/data-grants";

/**
 * ── WHO CAN SEE YOUR TRAINING ───────────────────────────────────────
 * The live record of every grant — trainer, gym or health plan — with
 * a button that ends one, and the scope of each spelled out again.
 *
 * ── WHY THIS IS SEPARATE FROM THE PROMPT ────────────────────────────
 * Consent that cannot be withdrawn in the same number of taps it was
 * given is not consent. The prompt appears once and is gone; this is
 * the permanent address for "who is looking at my log, and how do I
 * stop them". It reprints the scope because somebody reading it six
 * months later has forgotten what they agreed to and should not have
 * to take our word for it.
 *
 * NO CONFIRMATION DIALOG ON REVOKE, deliberately. The action is free
 * to reverse — the counterparty can be reconnected and the handle is
 * kept, so their history survives — while a modal between a person
 * and withdrawing permission is friction in the one direction it must
 * never be.
 *
 * THE EMPLOYER LINE IS SHOWN EVEN WITH NOTHING CONNECTED, because it
 * is the question people actually have and the answer is better than
 * they expect. It is the only part of this card that renders for
 * everybody.
 */
export function DataAccessCard() {
  const { user } = useAuth();
  const [state, setState] = useState<GrantState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      // Silent: an unreachable endpoint must not break the profile page.
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function revoke(kind: string, counterpartyId: string) {
    if (!user || busy) return;
    const key = `${kind}__${counterpartyId}`;
    setBusy(key);
    setError(null);
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/grants", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "revoke", kind, counterpartyId }),
      });
      if (!response.ok) {
        setError("That didn't work. Try again in a moment.");
        setBusy(null);
        return;
      }
      track("grant_revoked", { kind, counterparty: counterpartyId });
      setState((await response.json()) as GrantState);
      setBusy(null);
    } catch {
      setError("That didn't work. Try again in a moment.");
      setBusy(null);
    }
  }

  const connections = state?.connections ?? [];

  return (
    <section
      aria-labelledby="data-access-heading"
      className="rounded-lg border border-rule bg-paper-raised p-6"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-7 items-center justify-center rounded-full bg-lime-wash">
          <ShieldCheck className="size-3.5 text-moss" strokeWidth={2.25} />
        </span>
        <h2
          id="data-access-heading"
          className="text-[15px] font-semibold tracking-[-0.01em] text-ink"
        >
          Who can see your training
        </h2>
      </div>

      {connections.length === 0 ? (
        <p className="mt-4 text-[14px] leading-relaxed text-ink-muted">
          Nobody. Your log, your measurements and your coach conversations are
          visible to you alone. If a trainer, gym or health plan you already
          deal with offers to connect, we&apos;ll ask you here first.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-rule">
          {connections.map((connection) => {
            const scope = GRANT_SCOPES[connection.kind];
            const key = `${connection.kind}__${connection.counterpartyId}`;
            return (
              <li key={key} className="py-4 first:pt-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-moss">
                      {scope.label}
                    </p>
                    <p className="mt-1 truncate text-[15px] text-ink">
                      {connection.name}
                    </p>
                    <p className="mt-0.5 text-[12px] text-ink-faint">
                      {scope.purpose} · since{" "}
                      {new Date(connection.grantedAt).toLocaleDateString(
                        undefined,
                        { day: "numeric", month: "short", year: "numeric" },
                      )}
                      {connection.displayName
                        ? ` · they see you as "${connection.displayName}"`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void revoke(connection.kind, connection.counterpartyId)
                    }
                    disabled={busy !== null}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border border-rule px-4 py-2 text-[13px] text-ink-muted outline-none transition-colors hover:bg-paper-sunken hover:text-ink disabled:opacity-40"
                  >
                    {busy === key && (
                      <Loader2
                        className="size-3.5 animate-spin"
                        strokeWidth={2.5}
                      />
                    )}
                    Disconnect
                  </button>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                      They see
                    </p>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">
                      {scope.shares.join(". ")}.
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                      They never see
                    </p>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">
                      {scope.withholds.join(". ")}.
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-md border border-danger/25 bg-laterite-wash px-3.5 py-2.5 text-[13px] leading-relaxed text-danger"
        >
          {error}
        </p>
      )}

      <p className="mt-4 border-t border-rule pt-4 text-[12px] leading-relaxed text-ink-faint">
        <span className="text-ink-muted">Your employer never appears here.</span>{" "}
        {WHY_NOT_EMPLOYERS} There is no setting that changes this and no way for
        you to switch it on.
        {connections.length > 0 &&
          " Disconnecting anything above takes effect immediately; work a trainer already set stays in your app until you clear it."}
      </p>
    </section>
  );
}
