// src/components/partners/PartnerApplyForm.tsx
"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/providers/AuthProvider";
import { track } from "@/lib/analytics";
import {
  PARTNER_QUALIFY_DAYS,
  SHARE_BAND_DISPLAY,
  shareExample,
  type PartnerCurrency,
} from "@/lib/partner-terms";

/**
 * ── THE APPLICATION FORM ────────────────────────────────────────────
 * One screen, no application to be reviewed, no waiting. A trainer
 * fills this in and lands on their dashboard with a working link.
 *
 * WHY THERE IS NO "PENDING" STATE IN THIS UI. Approval exists, but it
 * sits in front of the MONEY, not in front of the link — the partner
 * is `active` on creation so their first share counts, and
 * `payout-run.mjs` refuses to transfer until a human approves. A
 * trainer who signs up on Friday night can post their link on Friday
 * night. The alternative was a form that says "we'll be in touch",
 * which is where trainer recruitment goes to die.
 *
 * ACCOUNT FIRST, PARTNER SECOND. Creating the Firebase account
 * happens client-side through the existing AuthProvider, exactly as
 * the landing page's signup does, so no password ever reaches our
 * server or these logs. Only then does the ID token go to
 * `/api/partners/apply`.
 *
 * ── A TRAINER WHO ALREADY USES ADIMFIT IS THE COMMON CASE ───────────
 * Trainers train. Most of them will already have an account, and the
 * first version of this form handled only two states: signed in, or
 * brand new. Somebody signed out on this browser with an existing
 * account typed their email, got "that email already has an account,
 * try signing in instead", and found no way to sign in anywhere on
 * this page — a dead end for the likeliest applicant there is.
 *
 * So the form routes on `checkSignInMethods` before it decides:
 * nothing registered means sign up, a password account means sign in,
 * a Google account means say so and point at the Google button. There
 * is one screen and one submit either way; the partner document
 * attaches to whichever account they end up in.
 *
 * AND IT FALLS BACK, because `checkSignInMethods` is not reliable.
 * Firebase's email-enumeration protection makes
 * `fetchSignInMethodsForEmail` return an empty list for every
 * address — correctly, since the whole point is not confirming which
 * emails exist. With it on, every applicant looks new, so a failed
 * sign-up retries as a sign-in with the same credentials. That is the
 * path that actually runs in production if the protection is enabled,
 * not a safety net.
 *
 * THE FORM IS IDEMPOTENT because the route is. Someone who
 * double-submits, or who already has a partner account and fills
 * this in again, is sent to the dashboard they already had rather
 * than being given a second link that splits their own attribution.
 */

/**
 * The figures here are the SHARE ON THE ANNUAL PLAN, derived from the
 * catalogue, because that is the number a trainer is deciding
 * against — and pointing them at the annual plan from the first
 * screen is the entire reason the terms are a percentage.
 *
 * The currency a partner picks is also the currency their clients
 * must pay in for the share to accrue; `referral.ts` will not value
 * a dollar charge against naira terms. The hint says so without
 * making a paragraph of it.
 */
const CURRENCIES: {
  id: PartnerCurrency;
  label: string;
  annual: string;
  hint: string;
}[] = [
  {
    id: "NGN",
    label: "Naira",
    annual: shareExample("annual_ngn_2026").earns,
    hint: "Paid in ₦. For clients who pay in naira.",
  },
  {
    id: "USD",
    label: "Dollars",
    annual: shareExample("annual_usd_2026").earns,
    hint: "Paid in $. For clients who pay in dollars.",
  },
];

export function PartnerApplyForm() {
  const router = useRouter();
  const {
    user,
    isLoading,
    signUpWithEmail,
    signInWithEmail,
    signInWithGoogle,
    checkSignInMethods,
  } = useAuth();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currency, setCurrency] = useState<PartnerCurrency>("NGN");
  const [country, setCountry] = useState("");
  const [audience, setAudience] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsAccount = !user;

  const submit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (busy || isLoading) return;

      setError(null);
      setBusy(true);
      track("partner_apply_started", { has_account: !needsAccount });

      try {
        let current = user;

        if (!current) {
          const address = email.trim();
          const methods = await checkSignInMethods(address);

          // A Google account cannot be reached with a password, and
          // telling them to "try signing in" without saying how is
          // the failure this branch exists to prevent.
          if (
            methods.length > 0 &&
            !methods.includes("password") &&
            methods.includes("google.com")
          ) {
            setError(
              "That email signs in with Google. Use the Google button above, then come back to this form.",
            );
            return;
          }

          // AuthProvider returns a human-readable string on failure
          // and nothing on success.
          let message = methods.includes("password")
            ? await signInWithEmail(address, password)
            : await signUpWithEmail(address, password, displayName.trim());

          // The fallback. See the note at the top: with enumeration
          // protection on, `methods` is empty for an existing address
          // too, so the sign-up above fails and this is what actually
          // signs an existing trainer in.
          if (message && !methods.includes("password")) {
            const retry = await signInWithEmail(address, password);
            if (!retry) message = null;
          }

          if (message) {
            setError(message);
            return;
          }

          // The auth call resolves before the provider's `user` state
          // has re-rendered this component, so the token is taken
          // from the auth instance rather than from props.
          const { auth } = await import("@/lib/firebase");
          current = auth.currentUser;
        }

        if (!current) {
          setError("Account created, but we could not sign you in. Try signing in.");
          return;
        }

        const token = await current.getIdToken();
        const response = await fetch("/api/partners/apply", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            displayName: displayName.trim(),
            currency,
            country: country.trim(),
            audience: audience.trim(),
          }),
        });

        if (!response.ok) {
          const data = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          setError(data?.error ?? "Something went wrong. Try again in a moment.");
          return;
        }

        const data = (await response.json()) as {
          slug: string;
          created: boolean;
        };
        track("partner_apply_completed", { created: data.created });
        router.push("/partners");
      } catch {
        setError("Something went wrong. Try again in a moment.");
      } finally {
        setBusy(false);
      }
    },
    [
      busy,
      isLoading,
      needsAccount,
      user,
      signUpWithEmail,
      signInWithEmail,
      checkSignInMethods,
      email,
      password,
      displayName,
      currency,
      country,
      audience,
      router,
    ],
  );

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Name clients will recognise" htmlFor="partner-name">
        <Input
          id="partner-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Adura Okonkwo"
          autoComplete="name"
          required
          minLength={2}
          maxLength={60}
        />
      </Field>

      {needsAccount ? (
        <>
          <Field label="Email" htmlFor="partner-email">
            <Input
              id="partner-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </Field>
          <Field
            label="Password"
            htmlFor="partner-password"
            hint="Already use AdimFit? Enter the same email and password and your link attaches to that account — you keep one login, and your own training stays as it is."
          >
            <Input
              id="partner-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              minLength={8}
            />
          </Field>

          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-rule" aria-hidden />
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
              or
            </span>
            <span className="h-px flex-1 bg-rule" aria-hidden />
          </div>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-rule px-6 py-3 text-[14px] font-medium text-ink outline-none transition-colors hover:bg-paper-sunken focus-visible:ring-2 focus-visible:ring-moss"
          >
            Continue with Google
          </button>
        </>
      ) : (
        <p className="rounded-md border border-rule bg-paper-sunken px-4 py-3 text-[13px] leading-relaxed text-ink-muted">
          Signed in as {user?.email}. Your partner link will be attached to
          this account.
        </p>
      )}

      <fieldset>
        <legend className="text-[13px] font-medium text-ink">
          How do you want to be paid?
        </legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {CURRENCIES.map((option) => {
            const selected = option.id === currency;
            return (
              <label
                key={option.id}
                className={cn(
                  "cursor-pointer rounded-md border px-4 py-3 transition-colors",
                  selected
                    ? "border-moss bg-lime-wash"
                    : "border-rule bg-paper-raised hover:border-rule-strong",
                )}
              >
                <input
                  type="radio"
                  name="partner-currency"
                  value={option.id}
                  checked={selected}
                  onChange={() => setCurrency(option.id)}
                  className="peer sr-only"
                />
                <span className="block text-[14px] font-semibold text-ink peer-focus-visible:underline">
                  {option.annual} per annual client
                </span>
                <span className="mt-1 block text-[12px] leading-relaxed text-ink-muted">
                  {option.hint}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <Field label="Where do you train?" htmlFor="partner-country" optional>
        <Input
          id="partner-country"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          placeholder="Lagos, Nigeria"
          maxLength={60}
        />
      </Field>

      <Field
        label="Who are your clients?"
        htmlFor="partner-audience"
        optional
        hint="One line. It helps us understand which trainers this works for."
      >
        <Input
          id="partner-audience"
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          placeholder="Postnatal strength, mostly women in their 30s"
          maxLength={280}
        />
      </Field>

      <AnimatePresence>
        {error ? (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden rounded-md border border-danger/25 bg-laterite-wash px-4 py-3 text-[13px] leading-relaxed text-danger"
            role="alert"
          >
            {error}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <Button
        type="submit"
        disabled={busy || isLoading}
        className="w-full rounded-full bg-lime py-6 text-[15px] font-semibold text-on-lime hover:bg-lime-press"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" strokeWidth={2.5} />
        ) : (
          <>
            Get my partner link
            <ArrowRight data-icon="inline-end" className="size-4" strokeWidth={2.5} />
          </>
        )}
      </Button>

      <p className="text-center text-[12px] leading-relaxed text-ink-muted">
        {SHARE_BAND_DISPLAY} of the first payment depending on the plan, once
        per client, confirmed after {PARTNER_QUALIFY_DAYS} days. Your link
        works immediately; payouts are reviewed before the first transfer and
        sent monthly.
      </p>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  optional = false,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="flex items-baseline justify-between gap-3 text-[13px] font-medium text-ink"
      >
        {label}
        {optional ? (
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            Optional
          </span>
        ) : null}
      </label>
      <div className="mt-2">{children}</div>
      {hint ? (
        <p className="mt-2 text-[12px] leading-relaxed text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}
