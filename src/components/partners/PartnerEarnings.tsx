// src/components/partners/PartnerEarnings.tsx
"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Copy } from "lucide-react";

import type { PartnerStats } from "@/lib/partner-stats";

/**
 * ── WHAT A PARTNER IS OWED ──────────────────────────────────────────
 * Lifted out of `/partners/page.tsx` when the Clients tab arrived, so
 * that the page became a shell holding two panels rather than one
 * component doing both jobs.
 *
 * AMOUNT DUE IS STILL THE HEADLINE, not lifetime earned. Lifetime
 * earned is the flattering number and the one a partner cannot act
 * on; what they want to know, every time they open this, is what is
 * still coming.
 *
 * RENEWALS ARE SHOWN SEPARATELY FROM CONVERSIONS, because they are
 * different work. A conversion is a client won; a renewal is a client
 * kept. Rolling them into one figure would hide the number that tells
 * a trainer their coaching is working.
 */
export function PartnerEarnings({
  stats,
  slug,
}: {
  stats: PartnerStats;
  slug: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);

  const link =
    typeof window === "undefined"
      ? `/r/${slug}`
      : `${window.location.origin}/r/${slug}`;

  const money = (amount: number) =>
    stats.currency === "NGN"
      ? `₦${Math.round(amount).toLocaleString("en-NG")}`
      : `$${amount.toFixed(2)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked — the link is visible and selectable anyway.
    }
  }

  return (
    <div className="space-y-3">
      {/* The one number they came for. */}
      <AnimatePresence>
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-lg border border-moss/25 bg-lime-wash p-6"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-moss">
            Due to you
          </p>
          <p className="mt-2 font-mono text-4xl tabular-nums text-moss">
            {money(stats.amountDue)}
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
            {stats.sharePercent !== null
              ? `${stats.shareBand} of each client's first payment, by plan — the longer the plan, the more it pays.`
              : `${money(stats.perConversion)} per subscriber.`}
            {stats.coachingEnabled
              ? ` Plus ${stats.renewalSharePercent}% of every renewal, for as long as you're still coaching them.`
              : ""}
            {stats.amountDue > 0 && stats.amountDue < stats.payoutMinimum
              ? ` Paid out once your balance reaches ${money(
                  stats.payoutMinimum,
                )} — it rolls over until then.`
              : ""}
            {stats.amountPaid > 0 &&
              ` ${money(stats.amountPaid)} already paid out.`}
          </p>
        </motion.div>
      </AnimatePresence>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Views" value={stats.views.toLocaleString()} />
        <Stat label="Signups" value={stats.signups.toLocaleString()} />
        <Stat label="Subscribed" value={stats.conversions.toLocaleString()} />
        <Stat label="Renewals" value={stats.renewals.toLocaleString()} />
      </div>

      {(stats.viewToSignup !== null || stats.signupToPaid !== null) && (
        <p className="text-[13px] leading-relaxed text-ink-faint">
          {stats.viewToSignup !== null && (
            <>{stats.viewToSignup}% of views sign up</>
          )}
          {stats.viewToSignup !== null && stats.signupToPaid !== null && " · "}
          {stats.signupToPaid !== null && (
            <>{stats.signupToPaid}% of signups subscribe</>
          )}
        </p>
      )}

      <div className="rounded-md border border-rule bg-paper-sunken p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          Your link
        </p>
        <div className="mt-2.5 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink">
            {link}
          </code>
          <button
            type="button"
            onClick={() => void copy()}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-rule px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted outline-none transition-colors hover:bg-paper hover:text-ink"
          >
            <Copy className="size-3" strokeWidth={2.5} />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {stats.capTotal !== null && (
        <p className="text-[13px] leading-relaxed text-ink-faint">
          This campaign is capped at {money(stats.capTotal)} total.
        </p>
      )}

      {stats.status !== "active" && (
        <p className="rounded-md border border-rule bg-paper-sunken px-3.5 py-3 text-[13px] leading-relaxed text-ink-muted">
          This campaign is paused, so new signups won&apos;t earn. Anything
          shown above is still owed and still paid.
        </p>
      )}

      <p className="border-t border-rule pt-6 text-[12px] leading-relaxed text-ink-faint">
        Views are counted once per person per day, so previews and crawlers
        don&apos;t inflate them. Payouts run monthly — we&apos;ll email the
        transfer reference.{" "}
        <a
          href="mailto:support@adimfit.com?subject=Partner%20payout"
          className="underline underline-offset-4 hover:text-ink-muted"
        >
          support@adimfit.com
        </a>
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-rule bg-paper-sunken p-3.5">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
        {label}
      </p>
      <p className="mt-1.5 font-mono text-xl tabular-nums text-ink">{value}</p>
    </div>
  );
}
