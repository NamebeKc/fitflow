// src/app/for/gym-beginners/page.tsx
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

const ENTRY = useCase("gym-beginners");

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
        The membership is the easy part. The hard part is the first twenty
        minutes of the first visit, standing between a cable machine and a
        rack of plates, deciding whether to look like you know what you are
        doing or to go home.
      </P>
      <P>
        Most people solve this by copying someone. It works until the person
        you were copying is not there, or is doing something your shoulder
        does not enjoy.
      </P>

      <H2 id="today">Something to do today</H2>
      <P>
        You open the app and ask what to do. You get a session: the
        movements, the sets, the reps, in order. If a name means nothing to
        you there is a demonstration video attached to it.
      </P>
      <P>
        That is the whole first interaction. No assessment questionnaire, no
        twelve-week commitment, no body-fat estimate.
      </P>

      <H2 id="vocabulary">You do not need the vocabulary</H2>
      <P>
        The thing nobody tells beginners is that the barrier is mostly
        language. Every plan is written in a dialect — RPE, supersets,
        hypertrophy blocks, the names of twenty machines that look nothing
        like their names.
      </P>
      <P>You can talk to the coach the way you would talk to a person:</P>
      <Bullets
        items={[
          <>
            <Strong>&ldquo;What is the thing where you pull the bar down
            towards your chest?&rdquo;</Strong> — it will tell you, and link a
            video.
          </>,
          <>
            <Strong>&ldquo;My gym does not have that machine.&rdquo;</Strong>{" "}
            — it substitutes, and remembers for next time.
          </>,
          <>
            <Strong>&ldquo;That was far too easy.&rdquo;</Strong> — the next
            session accounts for it.
          </>,
        ]}
      />

      <Callout>
        The correction only has to be made once. That is the difference
        between a coach that reads your history and a plan you have to
        re-edit every week.
      </Callout>

      <H2 id="quitting">The two-month problem</H2>
      <P>
        Most new memberships go quiet within the first couple of months, and
        the reason is rarely that the training was too hard. It is that there
        was no feedback: twelve sessions in, with nothing written down, you
        genuinely cannot tell whether anything is working.
      </P>
      <P>
        Logging takes three taps — activity, duration, done. What it buys you
        is that in week eight you can ask a direct question and get a direct
        answer, because the record exists. The sessions you did are the
        evidence.
      </P>

      <H2 id="safety">Being straight about safety</H2>
      <P>
        This is general fitness guidance. It is not medical advice, it cannot
        see you, and it is not a substitute for a professional who can. If you
        have an injury, a medical condition, or you are returning from either,
        talk to a clinician before you start.
      </P>
      <P>
        There is no camera and no form correction. For a complex barbell lift,
        a few sessions with a competent human in the room is a better use of
        money than any app, and that stays true after you have this one.
      </P>
    </ArticleLayout>
  );
}
