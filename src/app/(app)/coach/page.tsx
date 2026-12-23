// src/app/(app)/coach/page.tsx
import { Suspense } from "react";

import { ChatInterface } from "@/components/coach/ChatInterface";
import { RestTimer } from "@/components/coach/RestTimer";
import { SessionTimer } from "@/components/coach/SessionTimer";

/**
 * AI Coach route.
 *
 * The conversation is the page, so it gets the height. The card is
 * pinned to the viewport and scrolls internally while the composer
 * stays anchored; `dvh` rather than `vh` because mobile browsers shrink
 * the visible area when their address bar shows.
 *
 * WHY THE TIMERS LIVE IN THE CHAT'S TOP BAR. They used to be two full
 * cards above the conversation, plus a two-line page title — about
 * 230px of chrome on a laptop, which left room for one message bubble.
 * The session stopwatch and rest presets are glanced at, not read, so
 * they now share the transcript's existing 48px header row and the
 * transcript gets the rest. Behaviour is unchanged: same timestamps,
 * same persistence, same handoff to History.
 *
 * Heights: the (app) layout pads `py-6` + a 5rem tab bar on mobile and
 * `py-10` on desktop. The negative margin on md+ gives back 1rem top
 * and bottom, which on a 768px-tall laptop is another full message.
 */
export default function CoachPage() {
  return (
    <div className="flex h-[calc(100dvh-8rem-env(safe-area-inset-bottom))] flex-col gap-3 md:-my-4 md:h-[calc(100dvh-3rem)]">
      <header className="flex items-baseline gap-3">
        <h1 className="text-xl font-semibold tracking-[-0.03em] text-ink md:text-2xl">
          AI Coach
        </h1>
        <p className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted sm:block">
          Adaptive coaching
        </p>
      </header>

      <Suspense fallback={null}>
        <ChatInterface
          toolbar={
            <>
              <SessionTimer compact />
              <span className="h-5 w-px shrink-0 bg-rule" aria-hidden />
              <RestTimer compact />
            </>
          }
        />
      </Suspense>
    </div>
  );
}
