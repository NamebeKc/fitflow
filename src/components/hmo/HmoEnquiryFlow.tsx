// src/components/hmo/HmoEnquiryFlow.tsx
"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import {
  ENQUIRY_QUESTIONS,
  outcomeFor,
  type EnquiryFieldId,
} from "@/lib/hmo-enquiry";

/**
 * ── THE QUALIFYING FLOW ─────────────────────────────────────────────
 * Five taps and one short form, in place of a contact box.
 *
 * WHY A FLOW AND NOT A FORM. A health plan executive who arrives from
 * a cold email has given this page perhaps ninety seconds. A single
 * screen with seven fields reads as work and gets abandoned; five
 * one-tap questions read as a conversation and finish. The same
 * instinct that rebuilt member onboarding applies here — the
 * difference is that each answer must earn its place by changing what
 * we send back, which is why every question carries a line saying why
 * it is being asked.
 *
 * SHOWING THE REASON IS NOT DECORATION. This audience is asked for
 * their details constantly and knows what a lead-capture form is.
 * Saying "below a thousand lives a pilot cannot carry a control
 * group" in the question itself is the only thing that distinguishes
 * this from one — and it is true, so it costs nothing to say.
 *
 * THE BACK BUTTON EXISTS. A buyer re-reads. The member onboarding
 * flow has no back button because an answer there is a preference
 * with no wrong value; an answer here will be quoted at them in a
 * reply, and someone who mis-tapped "under 1,000" and cannot fix it
 * closes the tab.
 *
 * NO ACCOUNT, NO PASSWORD, NO AUTH. Unlike the trainer form this
 * creates nothing — it records an enquiry and sends an email. The
 * person filling it in may never become a user of the product.
 */

/**
 * The address that actually exists.
 *
 * An earlier draft of this file offered `hello@adimfit.com`, which is
 * used nowhere else in the codebase and receives nothing. Every other
 * failure path on this site points at support@; an invented address
 * on the one screen a reader reaches only after a failure is a second
 * dead end on top of the first.
 */
const SUPPORT_EMAIL = "support@adimfit.com";

type Phase = "questions" | "contact" | "done";

const TOTAL_STEPS = ENQUIRY_QUESTIONS.length + 1;

export function HmoEnquiryFlow() {
  const [phase, setPhase] = useState<Phase>("questions");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Partial<Record<EnquiryFieldId, string>>>(
    {},
  );

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fired once, on the first answer rather than on mount.
   *
   * On mount it would count every reader who scrolled past the form,
   * which makes the completion rate look catastrophic and tells you
   * nothing about the thing you can actually change.
   */
  const started = useRef(false);

  const question = ENQUIRY_QUESTIONS[index];
  const position = phase === "contact" ? TOTAL_STEPS : index + 1;

  const choose = useCallback(
    (value: string) => {
      if (!started.current) {
        started.current = true;
        track("hmo_enquiry_started");
      }

      const next = { ...answers, [question.id]: value };
      setAnswers(next);
      track("hmo_enquiry_step_completed", { step: question.id });

      if (index >= ENQUIRY_QUESTIONS.length - 1) setPhase("contact");
      else setIndex(index + 1);
    },
    [answers, index, question],
  );

  const back = useCallback(() => {
    setError(null);
    if (phase === "contact") {
      setPhase("questions");
      setIndex(ENQUIRY_QUESTIONS.length - 1);
      return;
    }
    if (index > 0) setIndex(index - 1);
  }, [index, phase]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/hmo/enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers,
          name,
          email,
          organisation,
          phone,
          note,
        }),
      });

      // NOT `await response.json()` DIRECTLY. An unhandled server
      // exception returns Next's HTML error page, which throws here
      // and lands in the catch below — so a plain 500 was reporting
      // itself to the reader as "we could not reach the server",
      // which is a different problem with a different remedy. Caught
      // by walking the flow against a server with no credentials.
      const data = await response.json().catch(() => ({}) as { error?: string });

      if (!response.ok) {
        setError(
          data.error ??
            `Something went wrong at our end (${response.status}). Please email ${SUPPORT_EMAIL} and we will pick it up there.`,
        );
        setBusy(false);
        return;
      }

      // NOTHING IDENTIFYING IN THE EVENT. The answers are categories;
      // the name, address and organisation stay on our server.
      track("hmo_enquiry_completed", {
        lives: answers.lives,
        driver: answers.driver,
        timeline: answers.timeline,
      });
      setPhase("done");
    } catch {
      setError(
        `We could not reach the server. Email ${SUPPORT_EMAIL} and we will pick it up there.`,
      );
      setBusy(false);
    }
  }

  const outcome = useMemo(
    () =>
      phase === "done"
        ? outcomeFor(answers as Record<EnquiryFieldId, string>)
        : null,
    [answers, phase],
  );

  if (phase === "done" && outcome) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-lg border border-moss/25 bg-lime-wash p-8 sm:p-10"
      >
        <div className="flex size-11 items-center justify-center rounded-md border border-moss/25 bg-paper">
          <Check className="size-5 text-moss" strokeWidth={2.5} />
        </div>
        <h3 className="mt-6 text-[1.6rem] font-semibold tracking-[-0.02em] text-ink">
          {outcome.heading}
        </h3>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
          {outcome.body}
        </p>

        <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
          What the first conversation covers
        </p>
        <ul className="mt-4 space-y-3">
          {outcome.points.map((point) => (
            <li key={point} className="flex gap-3">
              <span
                aria-hidden
                className="mt-2 size-1.5 shrink-0 rounded-full bg-moss/50"
              />
              <span className="text-[15px] leading-relaxed text-ink-muted">
                {point}
              </span>
            </li>
          ))}
        </ul>
      </motion.div>
    );
  }

  return (
    <div className="rounded-lg border border-rule bg-paper p-6 sm:p-10">
      {/* ── Progress ──────────────────────────────────────────────
          Fixed length from the first screen. The member onboarding
          flow once grew a segment mid-conversation when a branch
          added a question, which reads as the finish line moving. */}
      <div className="flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: TOTAL_STEPS }).map((_, step) => (
          <span
            key={step}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-300",
              step < position - 1
                ? "bg-moss"
                : step === position - 1
                  ? "bg-moss/35"
                  : "bg-rule",
            )}
          />
        ))}
      </div>
      {/*
        "Question N of 5", not "Step N of 6".
        The section heading above this card promises five questions,
        and the sixth segment is the contact form — so a counter that
        read "Step 1 of 6" beside "Five questions" looked like one of
        the two was wrong. Caught by screenshotting the rendered page;
        it is invisible in the code, where both numbers are correct.
      */}
      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-faint">
        {phase === "contact"
          ? "Your details"
          : `Question ${position} of ${ENQUIRY_QUESTIONS.length}`}
      </p>

      <AnimatePresence mode="wait">
        <motion.div
          key={phase === "contact" ? "contact" : question.id}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          {phase === "questions" ? (
            <div className="mt-8">
              <h3 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.02em] text-ink">
                {question.prompt}
              </h3>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ink-muted">
                {question.because}
              </p>

              <div className="mt-7 grid gap-2.5">
                {question.options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => choose(option.id)}
                    className={cn(
                      "group flex items-start justify-between gap-4 rounded-md border px-5 py-4 text-left outline-none transition-all",
                      "border-rule hover:border-moss hover:bg-lime-wash/40",
                      "focus-visible:ring-2 focus-visible:ring-moss",
                      answers[question.id] === option.id &&
                        "border-moss bg-lime-wash/60",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium text-ink">
                        {option.label}
                      </span>
                      {option.hint && (
                        <span className="mt-1 block text-[13px] leading-snug text-ink-muted">
                          {option.hint}
                        </span>
                      )}
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-ink-faint transition-colors group-hover:text-moss"
                      strokeWidth={2}
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-8">
              <h3 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.02em] text-ink">
                Where should the answer go?
              </h3>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ink-muted">
                A person replies to this, not a sequence. Nothing is
                added to a mailing list.
              </p>

              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                <Field label="Your name">
                  <Input
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Adaeze Okonkwo"
                  />
                </Field>
                <Field label="Organisation">
                  <Input
                    required
                    autoComplete="organization"
                    value={organisation}
                    onChange={(event) => setOrganisation(event.target.value)}
                    placeholder="Your HMO or health plan"
                  />
                </Field>
                <Field label="Work email">
                  <Input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@yourplan.com"
                  />
                </Field>
                <Field label="Phone" optional>
                  <Input
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="+234"
                  />
                </Field>
              </div>

              <div className="mt-4">
                <Field label="Anything specific you want addressed" optional>
                  <Textarea
                    rows={3}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="A tender deadline, a client who is pushing back, a question about the evidence."
                  />
                </Field>
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-5 text-[14px] leading-relaxed text-danger"
                >
                  {error}
                </p>
              )}

              <div className="mt-7 flex items-center gap-3">
                <Button type="submit" disabled={busy} className="gap-2">
                  {busy ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Sending
                    </>
                  ) : (
                    <>
                      Send this
                      <ArrowRight className="size-4" strokeWidth={2.5} />
                    </>
                  )}
                </Button>
                <button
                  type="button"
                  onClick={back}
                  className="inline-flex items-center gap-1.5 text-[13px] text-ink-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
                >
                  <ArrowLeft className="size-3.5" strokeWidth={2} />
                  Back
                </button>
              </div>

              <p className="mt-6 text-[12px] leading-relaxed text-ink-faint">
                We store what you enter here to reply to you and for no
                other purpose. It is not shared, not sold, and not added
                to a newsletter. Ask us to delete it at any point and we
                will.
              </p>
            </form>
          )}
        </motion.div>
      </AnimatePresence>

      {phase === "questions" && index > 0 && (
        <button
          type="button"
          onClick={back}
          className="mt-7 inline-flex items-center gap-1.5 text-[13px] text-ink-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
        >
          <ArrowLeft className="size-3.5" strokeWidth={2} />
          Back
        </button>
      )}
    </div>
  );
}

function Field({
  label,
  optional,
  children,
}: {
  label: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-[13px] font-medium text-ink">
        {label}
        {optional && (
          <span className="ml-2 font-normal text-ink-faint">optional</span>
        )}
      </span>
      {children}
    </label>
  );
}
