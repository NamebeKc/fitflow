// src/components/partners/CoachRosterPanel.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CalendarCheck,
  ChevronDown,
  Loader2,
  ShieldCheck,
  Users,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers/AuthProvider";
import { AssignSheet } from "@/components/partners/AssignSheet";
import type { CoachRoster } from "@/lib/coach-link";
import {
  GRANT_WINDOW_MAX_DAYS,
  type GrantMember,
} from "@/lib/data-grants";

/**
 * ── THE CLIENTS TAB ─────────────────────────────────────────────────
 * Who trained, on which day, and a button to set what they do next.
 *
 * ── THE GRID IS THE PRODUCT ─────────────────────────────────────────
 * A trainer with twenty clients does not want twenty cards. They want
 * one glance that answers "who has gone quiet", which is the only
 * question a dot grid answers better than prose. Columns are days,
 * rows are people, and a filled dot is a logged session. The dashboard
 * uses the same vocabulary in its week strip, so nobody has to learn
 * two.
 *
 * A RING MEANS ASSIGNED-BUT-NOT-DONE, which is the state worth
 * seeing: a trainer set Tuesday, Tuesday has passed, nothing was
 * logged. That is the conversation to have, and it is invisible if
 * assignment and completion are drawn the same way.
 *
 * ── WHAT IS DELIBERATELY ABSENT ─────────────────────────────────────
 * No weight, no measurements, no blood pressure, no chat. The payload
 * does not carry them — see `buildCoachRoster` — and the trainee was
 * shown that list before they connected. If a future version wants to
 * show more, `COACH_SHARES` has to change first, because that array
 * is what the consent screen prints.
 *
 * ── THE LOG IS SELF-REPORTED AND SAYS SO ────────────────────────────
 * One line at the bottom of this panel, not buried in a tooltip. A
 * trainer who believes these dots are verified will eventually accuse
 * a client of lying about a session the app never had a way to check.
 * AdimFit has no wearable integration — see the long note on `steps`
 * in `lib/workouts.ts` for why that is permanent rather than pending.
 * ─────────────────────────────────────────────────────────────────────
 */

const WINDOWS = [
  { days: 14, label: "14 days" },
  { days: 30, label: "30 days" },
  { days: GRANT_WINDOW_MAX_DAYS, label: "3 months" },
];

export function CoachRosterPanel() {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const [roster, setRoster] = useState<CoachRoster | null>(null);
  const [days, setDays] = useState(14);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(
    async (windowDays: number) => {
      if (!user) return;
      setState("loading");
      try {
        const token = await user.getIdToken();
        const to = new Date().toISOString().slice(0, 10);
        const fromDate = new Date(`${to}T00:00:00Z`);
        fromDate.setUTCDate(fromDate.getUTCDate() - (windowDays - 1));
        const from = fromDate.toISOString().slice(0, 10);

        const response = await fetch(
          `/api/coach/clients?from=${from}&to=${to}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!response.ok) {
          setState("error");
          return;
        }
        setRoster((await response.json()) as CoachRoster);
        setState("ready");
      } catch {
        setState("error");
      }
    },
    [user],
  );

  useEffect(() => {
    void load(days);
  }, [load, days]);

  async function toggleCoaching(enabled: boolean) {
    if (!user || toggling) return;
    setToggling(true);
    try {
      const token = await user.getIdToken();
      await fetch("/api/coach/clients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ coachingEnabled: enabled }),
      });
      await load(days);
    } finally {
      setToggling(false);
    }
  }

  const clients = roster?.clients ?? [];

  const selectedLabel = useMemo(() => {
    if (selected.size === 1) {
      const only = clients.find((client) => selected.has(client.memberRef));
      return only?.displayName ?? "1 client";
    }
    return `${selected.size} clients`;
  }, [selected, clients]);

  async function assign(payload: {
    dates: string[];
    title: string;
    activity: string;
    intensity: string;
    estimatedMinutes: number;
    exercises: { name: string; prescription: string; note?: string }[];
    note: string;
  }): Promise<string | null> {
    if (!user) return "Please sign in again.";
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/coach/assign", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...payload,
          memberRefs: Array.from(selected),
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        written?: number;
        clients?: number;
        days?: number;
        dropped?: number;
      };

      if (!response.ok) {
        return body.error ?? "That didn't send. Try again in a moment.";
      }

      setFlash(
        `Sent to ${body.clients ?? selected.size} client${
          (body.clients ?? 1) === 1 ? "" : "s"
        } across ${body.days ?? payload.dates.length} day${
          (body.days ?? 1) === 1 ? "" : "s"
        }.` +
          (body.dropped
            ? ` ${body.dropped} skipped — no longer connected to you.`
            : ""),
      );
      setSelected(new Set());
      await load(days);
      return null;
    } catch {
      return "That didn't send. Try again in a moment.";
    }
  }

  /* ── Not opted in ───────────────────────────────────────────────── */
  if (state === "ready" && roster && !roster.coachingEnabled) {
    return (
      <Panel>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-lime-wash">
            <ShieldCheck className="size-4 text-moss" strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">
              Coach the people who join through your link
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
              Turn this on and everyone who signs up through your link is asked
              — once, by name — whether to connect with you. The ones who say
              yes show up here: which days they trained, and a box to set their
              sessions. Their AI coach then builds around what you set.
            </p>
            <p className="mt-3 text-[14px] leading-relaxed text-ink-muted">
              It also changes how you earn. While a client stays connected to
              you, you keep {roster.renewalSharePercent}% of every renewal they
              pay — not just their first payment.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void toggleCoaching(true)}
          disabled={toggling}
          className="mt-6 flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-3 text-[15px] font-semibold text-on-lime outline-none transition-all hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px disabled:opacity-40"
        >
          {toggling && (
            <Loader2 className="size-4 animate-spin" strokeWidth={2.5} />
          )}
          Turn on coaching
        </button>

        <p className="mt-4 text-[12px] leading-relaxed text-ink-faint">
          You never see anyone who hasn&apos;t agreed, and they can disconnect
          at any time. You won&apos;t see their email, their weight, their
          measurements, or anything they say to their AI coach.
        </p>
      </Panel>
    );
  }

  /* ── Loading ────────────────────────────────────────────────────── */
  if (state === "loading" && !roster) {
    return (
      <Panel>
        <Skeleton className="h-3 w-24 rounded bg-paper-sunken" />
        <div className="mt-5 space-y-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-md bg-paper-sunken" />
          ))}
        </div>
      </Panel>
    );
  }

  if (state === "error" || !roster) {
    return (
      <Panel>
        <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
          Can&apos;t load your clients
        </h2>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
          Nothing is lost — try again in a minute.
        </p>
        <button
          type="button"
          onClick={() => void load(days)}
          className="mt-5 rounded-full border border-rule px-4 py-2.5 text-[13px] text-ink-muted outline-none transition-colors hover:bg-paper-sunken hover:text-ink"
        >
          Try again
        </button>
      </Panel>
    );
  }

  // Named `dayColumns`, not `window`: the grid's columns come from the
  // first client's day array, and a local called `window` shadows the
  // global one inside a client component.
  const dayColumns = clients[0]?.days ?? [];

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-moss">
              Your clients
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink">
              {clients.length === 0
                ? "Nobody connected yet"
                : `${clients.length} connected`}
            </h2>
          </div>

          <div
            role="group"
            aria-label="Window"
            className="flex overflow-hidden rounded-full border border-rule"
          >
            {WINDOWS.map((option) => (
              <button
                key={option.days}
                type="button"
                onClick={() => setDays(option.days)}
                aria-pressed={days === option.days}
                className={cn(
                  "px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.1em] outline-none transition-colors",
                  days === option.days
                    ? "bg-lime-wash text-moss"
                    : "text-ink-faint hover:bg-paper-sunken hover:text-ink-muted",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {flash && (
          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 rounded-md border border-moss/25 bg-lime-wash px-3.5 py-2.5 text-[13px] leading-relaxed text-moss"
          >
            {flash}
          </motion.p>
        )}

        {clients.length === 0 ? (
          <div className="mt-6 rounded-md border border-rule bg-paper-sunken p-6 text-center">
            <Users
              className="mx-auto size-5 text-ink-faint"
              strokeWidth={1.75}
              aria-hidden
            />
            <p className="mt-3 text-[14px] leading-relaxed text-ink-muted">
              {roster.awaiting > 0
                ? `${roster.awaiting} ${roster.awaiting === 1 ? "person has" : "people have"} joined through your link and ${roster.awaiting === 1 ? "hasn't" : "haven't"} answered the connect prompt yet.`
                : "Share your link. Everyone who joins through it is asked whether to connect with you."}
            </p>
            {roster.declined > 0 && (
              <p className="mt-2 text-[12px] leading-relaxed text-ink-faint">
                {roster.declined} said no, which is their call — they stay your
                referral either way.
              </p>
            )}
          </div>
        ) : (
          <>
            {/* ── The grid ──────────────────────────────────────── */}
            <div className="-mx-6 mt-6 overflow-x-auto px-6 pb-1">
              <table className="w-full min-w-[520px] border-separate border-spacing-0">
                <caption className="sr-only">
                  Sessions logged per client, {roster.from} to {roster.to}
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className="w-10 pb-2.5 text-left">
                      <span className="sr-only">Select</span>
                    </th>
                    <th
                      scope="col"
                      className="pb-2.5 text-left font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-ink-faint"
                    >
                      Client
                    </th>
                    {dayColumns.map((day) => (
                      <th
                        key={day.date}
                        scope="col"
                        className="pb-2.5 text-center font-mono text-[9px] font-normal uppercase tracking-wider text-ink-faint"
                      >
                        {new Date(`${day.date}T00:00:00Z`).toLocaleDateString(
                          undefined,
                          { weekday: "narrow", timeZone: "UTC" },
                        )}
                      </th>
                    ))}
                    <th
                      scope="col"
                      className="pb-2.5 pl-3 text-right font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-ink-faint"
                    >
                      Last
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {clients.map((client) => (
                    <Row
                      key={client.memberRef}
                      client={client}
                      selected={selected.has(client.memberRef)}
                      expanded={expanded === client.memberRef}
                      onSelect={() =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (next.has(client.memberRef))
                            next.delete(client.memberRef);
                          else next.add(client.memberRef);
                          return next;
                        })
                      }
                      onExpand={() =>
                        setExpanded((prev) =>
                          prev === client.memberRef ? null : client.memberRef,
                        )
                      }
                    />
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setSelected((prev) =>
                    prev.size === clients.length
                      ? new Set()
                      : new Set(clients.map((client) => client.memberRef)),
                  )
                }
                className="rounded-full border border-rule px-4 py-2 text-[13px] text-ink-muted outline-none transition-colors hover:bg-paper-sunken hover:text-ink"
              >
                {selected.size === clients.length
                  ? "Clear selection"
                  : "Select everyone"}
              </button>
              {roster.awaiting > 0 && (
                <p className="text-[12px] text-ink-faint">
                  {roster.awaiting} referred, not yet connected.
                </p>
              )}
            </div>

            <p className="mt-5 border-t border-rule pt-5 text-[12px] leading-relaxed text-ink-faint">
              Sessions are what your client logged themselves — AdimFit has no
              watch or phone sensor to check it against, so treat a gap as a
              conversation rather than a fact. A hollow ring is work you set
              that wasn&apos;t logged.
            </p>
          </>
        )}
      </Panel>

      {/* ── The action bar ────────────────────────────────────────── */}
      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div
            initial={prefersReducedMotion ? false : { y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { y: 16, opacity: 0 }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-paper-raised/95 px-4 py-3.5 backdrop-blur sm:px-6"
          >
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
              <p className="text-[14px] text-ink">
                {selectedLabel} selected
              </p>
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="flex items-center gap-2 rounded-full bg-lime px-5 py-2.5 text-[14px] font-semibold text-on-lime outline-none transition-all hover:bg-lime-press focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px"
              >
                <CalendarCheck className="size-4" strokeWidth={2.25} />
                Set the work
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {sheetOpen && (
        <AssignSheet
          clientCount={selected.size}
          clientLabel={selectedLabel}
          onClose={() => setSheetOpen(false)}
          onSubmit={assign}
        />
      )}
    </>
  );
}

/* ── One client ───────────────────────────────────────────────────── */

function Row({
  client,
  selected,
  expanded,
  onSelect,
  onExpand,
}: {
  client: GrantMember;
  selected: boolean;
  expanded: boolean;
  onSelect: () => void;
  onExpand: () => void;
}) {
  /*
   * `days`, `displayName` and `setup` are optional on `GrantMember`
   * because the scope table decides which of them a counterparty is
   * served at all — see `projectMember`. This panel runs on the
   * trainer scope, which includes every one of them, but the
   * fallbacks stay: a scope change must degrade this grid rather than
   * crash it.
   */
  const days = client.days ?? [];
  const trained = days.filter((day) => day.trained);
  const setup = client.setup ?? null;
  const displayName = client.displayName ?? "Member";

  return (
    <>
      <tr className={cn(selected && "bg-lime-wash/40")}>
        <td className="border-t border-rule py-3">
          <input
            type="checkbox"
            checked={selected}
            onChange={onSelect}
            aria-label={`Select ${displayName}`}
            className="size-4 accent-moss"
          />
        </td>
        <td className="border-t border-rule py-3">
          <button
            type="button"
            onClick={onExpand}
            aria-expanded={expanded}
            className="flex items-center gap-1.5 text-left text-[14px] text-ink outline-none transition-colors hover:text-moss"
          >
            <span className="max-w-[9rem] truncate">{displayName}</span>
            <ChevronDown
              className={cn(
                "size-3 shrink-0 text-ink-faint transition-transform",
                expanded && "rotate-180",
              )}
              strokeWidth={2.5}
            />
          </button>
        </td>
        {days.map((day) => (
          <td key={day.date} className="border-t border-rule py-3 text-center">
            <span
              title={
                day.trained
                  ? `${day.date} — ${day.summary ?? "logged"}`
                  : day.assigned
                    ? `${day.date} — you set work, nothing logged`
                    : `${day.date} — nothing logged`
              }
              className={cn(
                "mx-auto block size-2.5 rounded-full border",
                day.trained
                  ? "border-moss bg-lime"
                  : day.assigned
                    ? "border-moss bg-transparent"
                    : "border-rule bg-transparent",
              )}
            />
          </td>
        ))}
        <td className="border-t border-rule py-3 pl-3 text-right font-mono text-[11px] tabular-nums text-ink-muted">
          {client.lastTrainedAt
            ? new Date(`${client.lastTrainedAt}T00:00:00Z`).toLocaleDateString(
                undefined,
                { day: "numeric", month: "short", timeZone: "UTC" },
              )
            : "—"}
        </td>
      </tr>

      {expanded && (
        <tr>
          <td colSpan={days.length + 3} className="border-t border-rule">
            <div className="py-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border border-rule bg-paper-sunken p-3.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    Their setup
                  </p>
                  {setup ? (
                    <dl className="mt-2 space-y-1 text-[13px] leading-relaxed">
                      <Detail label="Goal" value={setup.goals.join(", ")} />
                      <Detail
                        label="Prefers"
                        value={setup.activities.join(", ")}
                      />
                      <Detail
                        label="Trains"
                        value={setup.environment.join(", ")}
                      />
                      <Detail
                        label="Equipment"
                        value={
                          setup.equipment.length > 0
                            ? setup.equipment.join(", ")
                            : "Bodyweight only"
                        }
                      />
                    </dl>
                  ) : (
                    <p className="mt-2 text-[13px] text-ink-faint">
                      They haven&apos;t finished setup yet.
                    </p>
                  )}
                </div>

                <div className="rounded-md border border-rule bg-paper-sunken p-3.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    {trained.length} session
                    {trained.length === 1 ? "" : "s"} in this window
                  </p>
                  {trained.length === 0 ? (
                    <p className="mt-2 text-[13px] text-ink-faint">
                      Nothing logged in this window.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {trained
                        .slice(-6)
                        .reverse()
                        .map((day) => (
                          <li key={day.date} className="text-[13px] leading-relaxed">
                            <span className="font-mono text-[11px] text-ink-faint">
                              {day.date.slice(5)}
                            </span>{" "}
                            <span className="text-ink-muted">{day.summary}</span>
                            {(day.strength?.length ?? 0) > 0 && (
                              <span className="block pl-10 font-mono text-[11px] text-ink-faint">
                                {day.strength!.join(" · ")}
                              </span>
                            )}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-ink-faint">{label}</dt>
      <dd className="min-w-0 text-ink-muted">{value}</dd>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-rule bg-paper-raised p-6 sm:p-7">
      {children}
    </section>
  );
}
