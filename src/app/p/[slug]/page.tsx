// src/app/p/[slug]/page.tsx
"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";

import { Skeleton } from "@/components/ui/skeleton";
import type { PartnerStats } from "@/lib/partner-stats";

/**
 * A partner's dashboard.
 *
 * Lives at the app root rather than inside the `(app)` group, so it
 * inherits neither AuthGate nor PaywallGate. A partner has no AdimFit
 * account and should not be asked to make one, or to subscribe, to see
 * how many people they sent.
 *
 * The link carries its own credential (`?t=`). That means it must be
 * treated like a password when it is sent, and it can be revoked with
 * `partner-add.mjs --rotate-token` without touching anything else.
 */

/**
 * THE SERVER'S SHAPE, NOT A COPY OF IT.
 *
 * This was a hand-written interface listing the fields someone
 * believed `/api/partners/stats` returned, and it had drifted. It
 * declared `conversionRate` and `accruedAmount`; the API returns
 * `signupToPaid` and `amountDue`. Because the fetch result is cast
 * with `as Stats`, TypeScript accepted the lie, and this dashboard
 * rendered "Conversion —" and "Earned ₦NaN" to every partner who
 * opened a token link. It took a build error on an unrelated field
 * to surface it.
 *
 * `partner-stats.ts` exists to stop exactly this — its own header
 * says a partner reading two different totals depending on how they
 * arrived is "a conversation about whether we can count". The
 * signed-in dashboard at /partners already extends `PartnerStats`.
 * This one now does too, so the contract is checked rather than
 * described.
 */
interface Stats extends PartnerStats {
  slug?: string;
}

export default function PartnerPage() {
  return (
    <Suspense fallback={<Frame><Skeleton className="h-40 w-full" /></Frame>}>
      <PartnerDashboard />
    </Suspense>
  );
}

function PartnerDashboard() {
  const params = useParams<{ slug: string }>();
  const search = useSearchParams();
  const slug = params?.slug ?? "";
  const token = search.get("t") ?? "";

  const [stats, setStats] = useState<Stats | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "denied" | "error">(
    "loading",
  );

  useEffect(() => {
    if (!slug || !token) {
      setState("denied");
      return;
    }
    let cancelled = false;

    fetch(
      `/api/partners/stats?slug=${encodeURIComponent(slug)}&t=${encodeURIComponent(token)}`,
    )
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 404) {
          setState("denied");
          return;
        }
        if (!response.ok) {
          setState("error");
          return;
        }
        setStats((await response.json()) as Stats);
        setState("ok");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [slug, token]);

  if (state === "loading") {
    return (
      <Frame>
        <Skeleton className="h-8 w-40" />
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </Frame>
    );
  }

  if (state === "denied") {
    return (
      <Frame>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink">
          This link isn&apos;t valid
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
          It may have been rotated. Ask us for a fresh one and we&apos;ll send
          it over.
        </p>
      </Frame>
    );
  }

  if (state === "error" || !stats) {
    return (
      <Frame>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink">
          Can&apos;t load your numbers right now
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
          Nothing is lost — try again in a minute.
        </p>
      </Frame>
    );
  }

  const money = (amount: number) =>
    stats.currency === "NGN"
      ? `₦${amount.toLocaleString("en-NG")}`
      : `$${amount.toFixed(2)}`;

  return (
    <Frame>
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
        AdimFit partner
      </p>
      <h1 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
        {stats.name}
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
        {stats.sharePercent !== null
          ? `${stats.shareBand} of the first payment from each person who subscribes through your link, depending on the plan they pick.`
          : `${money(stats.perConversion)} per person who subscribes through your link.`}
      </p>

      <div className="mt-7 grid grid-cols-2 gap-3">
        <Stat label="Signups" value={stats.signups.toLocaleString()} />
        <Stat
          label="Subscribed"
          value={stats.conversions.toLocaleString()}
          accent
        />
        <Stat
          label="Conversion"
          value={stats.signupToPaid === null ? "—" : `${stats.signupToPaid}%`}
        />
        {/*
          Owed, not lifetime earned — the same choice the signed-in
          dashboard makes. Lifetime is the flattering number and the
          one a partner cannot act on; what they open this to find out
          is what is still coming.
        */}
        <Stat label="Owed" value={money(stats.amountDue)} accent />
      </div>

      {/*
        Why a small balance has not arrived. Without this a partner
        reads a figure they are owed, waits a month, and concludes the
        programme does not pay.
      */}
      {stats.amountDue > 0 && stats.amountDue < stats.payoutMinimum && (
        <p className="mt-4 rounded-md border border-rule bg-paper-sunken px-3.5 py-3 text-[13px] leading-relaxed text-ink-muted">
          Payouts go out once your balance reaches{" "}
          {money(stats.payoutMinimum)} — transfer fees make anything
          smaller cost more than it is worth to send. Nothing expires;
          it rolls into the next run.
        </p>
      )}

      {stats.capTotal !== null && (
        <p className="mt-4 text-[13px] leading-relaxed text-ink-faint">
          Capped at {money(stats.capTotal)} for this campaign.
        </p>
      )}

      {stats.status !== "active" && (
        <p className="mt-4 rounded-md border border-rule bg-paper-sunken px-3.5 py-3 text-[13px] leading-relaxed text-ink-muted">
          This campaign is paused, so new signups won&apos;t earn. Anything
          already shown above is still owed and still paid.
        </p>
      )}

      <p className="mt-7 border-t border-rule pt-6 text-[12px] leading-relaxed text-ink-faint">
        Updated live. Payouts run monthly — we&apos;ll email you the reference
        when each one is sent. Questions:{" "}
        <a
          href="mailto:support@adimfit.com?subject=Partner%20payout"
          className="underline underline-offset-4 hover:text-ink-muted"
        >
          support@adimfit.com
        </a>
      </p>
    </Frame>
  );
}

function Stat({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-md border p-4 ${
        accent
          ? "border-moss/25 bg-lime-wash"
          : "border-rule bg-paper-sunken"
      }`}
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
        {label}
      </p>
      <p
        className={`mt-2 font-mono text-2xl tabular-nums ${
          accent ? "text-moss" : "text-ink"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-paper px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md rounded-lg border border-rule bg-paper-raised p-6 sm:p-7">
        {children}
      </div>
    </main>
  );
}
