// src/app/for/busy-schedules/page.tsx
import type { Metadata } from "next";

import {
  ArticleLayout,
  Bullets,
  Callout,
  H2,
  P,
  Strong,
} from "@/components/content/ArticleLayout";
import { useCase } from "@/content/use-cases";
import { OG_IMAGE, SITE_NAME, absoluteUrl } from "@/lib/site";

const ENTRY = useCase("busy-schedules");

export const metadata: Metadata = {
  title: ENTRY.title,
  description: ENTRY.description,
  alternates: { canonical: `/for/${ENTRY.slug}` },
  openGraph: {
    type: "article",
    siteName: SITE_NAME,
    title: ENTRY.title,
    description: ENTRY.description,
    url: absoluteUrl(`/for/${ENTRY.slug}`),
    images: [OG_IMAGE],
  },
};

export default function Page() {
  return (
    <ArticleLayout slug={ENTRY.slug} collection="for">
      <P>
        Every programme worth following assumes four fixed days a week. Work
        does not negotiate with that. A deadline moves, a meeting runs long, a
        child is ill, and Tuesday is gone.
      </P>
      <P>
        The missed session is not the problem. The problem is what it does to
        the plan: you are now in week three of a four-day programme having
        done two days, and the honest options are to double up, to fall
        behind, or to quietly stop opening it. Most people pick the third.
      </P>

      <H2 id="time">Sessions sized to the time you have</H2>
      <P>
        You say how long you have. Twenty minutes gets a twenty-minute
        session — one that was designed for twenty minutes, not a
        sixty-minute session you are expected to triage on your own.
      </P>
      <P>
        Deciding what to cut is the skill, and it is the thing a static plan
        cannot do for you. Dropping the last two accessory movements is
        usually right. Dropping the warm-up and keeping the heaviest set is
        usually not.
      </P>

      <H2 id="streak">A streak that survives a rest day</H2>
      <P>
        Most streak counters reset if you miss a day, which quietly teaches
        you that rest is failure. That is both wrong as training advice and
        the fastest way to get someone to stop looking at the number.
      </P>
      <P>
        Here a streak counts <Strong>weeks in which you trained at least
        twice</Strong>. A planned rest day costs nothing. A hard week where
        you managed two sessions instead of four still counts, because it
        should.
      </P>

      <Callout>
        Two sessions a week that you keep doing beats four that you abandon in
        March. The counter is built around the version that survives.
      </Callout>

      <H2 id="restart">There is nothing to fall behind</H2>
      <P>
        Because the next session is built from your log rather than from a
        calendar, there is no position in a schedule to lose. Two weeks away
        is not a setback the system has an opinion about — you come back, you
        log a session, and the one after it is built from that.
      </P>
      <P>
        The practical effect is that returning costs nothing emotionally,
        which is the entire reason people do return.
      </P>

      <H2 id="logging">Three taps, between sets</H2>
      <P>
        Logging has to be fast or it does not happen, and if it does not
        happen the coach has nothing to work from. So:
      </P>
      <Bullets
        items={[
          <>
            <Strong>Activity, duration, done.</Strong> Everything else —
            exercises, loads, notes — is optional.
          </>,
          <>
            <Strong>Repeat last session</Strong> is one tap, which covers most
            days.
          </>,
          <>
            It works on a phone in a gym, which is where it will be used.
          </>,
        ]}
      />
      <P>
        Log it between sets rather than promising yourself you will write it
        up later. You will not write it up later.
      </P>
    </ArticleLayout>
  );
}
