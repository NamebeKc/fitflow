// src/app/for/home-workouts/page.tsx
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

const ENTRY = useCase("home-workouts");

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
        Search for a home workout and you will find thousands. Almost all of
        them were written for a room you do not have. The dumbbell rows assume
        a set that goes up in 2kg steps; the split squats assume a bench; the
        &ldquo;minimal equipment&rdquo; version still wants a pull-up bar. You
        improvise, the session gets vaguer each week, and eventually there is
        no session.
      </P>
      <P>
        The problem is not that home training is harder than gym training. It
        is that a written plan cannot see your flat.
      </P>

      <H2 id="equipment">It starts from what you own</H2>
      <P>
        The first thing AdimFit asks is what you have access to. Not a
        checklist of twenty items — you say it in plain words.{" "}
        <Strong>Two 10kg dumbbells and a yoga mat</Strong> is a complete
        answer. So is <Strong>nothing at all</Strong>.
      </P>
      <P>
        Every session after that is built inside that constraint, and it stays
        inside it until you say otherwise. If you buy a resistance band in
        March, you mention it once and the next session uses it.
      </P>

      <H2 id="progression">Progression without heavier weights</H2>
      <P>
        This is the part most home plans get wrong, because load is the only
        variable they know. If your dumbbells stop at 10kg, a plan that
        progresses by adding weight runs out in a month.
      </P>
      <P>There are five other variables, and a coach that reads your log knows which one it used last:</P>
      <Bullets
        items={[
          <>
            <Strong>Reps</Strong> — the obvious one, and the first to run out.
          </>,
          <>
            <Strong>Sets</Strong> — more total work at the same difficulty.
          </>,
          <>
            <Strong>Tempo</Strong> — a five-second lowering phase makes 10kg
            feel like considerably more.
          </>,
          <>
            <Strong>Rest</Strong> — the same session in less time is a harder
            session.
          </>,
          <>
            <Strong>Leverage</Strong> — a split squat is harder than a squat
            with the same weight, because one leg is doing the work.
          </>,
        ]}
      />
      <P>
        None of this is novel. What is hard is remembering, four weeks in,
        which lever you already pulled — and that is a record-keeping problem,
        not a training problem.
      </P>

      <Callout>
        The coach answers from what you logged. Ask it what to do today and it
        knows you did push-ups at a five-second tempo on Tuesday, so it does
        not prescribe them again at the same tempo and call it progress.
      </Callout>

      <H2 id="gap">What happens when you miss two weeks</H2>
      <P>
        A twelve-week plan has an opinion about where you should be in week
        six, and if you are not there, the plan is wrong about you and you are
        the one who feels wrong. That is the mechanism by which people quit:
        not the missed sessions, the sense of being off-plan.
      </P>
      <P>
        There is no week six here. The next session is built from the last
        session you actually did, whether that was yesterday or in August.
        Coming back is not a restart, because there was nothing to fall
        behind.
      </P>

      <H2 id="honest">What it does not do</H2>
      <P>
        It does not watch you train. There is no camera, no form correction,
        no rep counting. For exercises you have not done before it links a
        demonstration video, and that is the limit of what it can tell you
        about technique — which is worth stating plainly, because several
        products in this category imply otherwise.
      </P>
      <P>
        It also does not sync with a watch or a phone&apos;s step counter.
        What you did is what you logged.
      </P>
    </ArticleLayout>
  );
}
