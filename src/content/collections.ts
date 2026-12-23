// src/content/collections.ts
import { GUIDES } from "@/content/guides";
import { USE_CASES } from "@/content/use-cases";

/**
 * ── TWO CONTENT CLUSTERS, ONE LAYOUT ────────────────────────────────
 * `/guides` answers questions people are already asking. `/for`
 * answers "does this work for someone like me", which is a different
 * search and a different page — but identical machinery: metadata,
 * Article + FAQPage + BreadcrumbList schema, an index, and the
 * sitemap, all of which must agree.
 *
 * ADDITIVE ON PURPOSE. `ContentEntry` is the shape `ArticleLayout`
 * actually consumes, and `Guide` already satisfies it structurally —
 * it just carries an extra `topic` field. So `guides.ts` is not
 * edited, the six live guides are not touched, and nothing that works
 * today can regress. The alternative, rewriting `Guide` to extend a
 * new base, would have been tidier and would have put six working
 * pages at risk for no reader-visible gain.
 *
 * THE CLAIM BOUNDARY CROSSES BOTH CLUSTERS. No page in either may
 * assert form correction, photo calorie tracking, voice input or
 * wearable sync. AdimFit does none of them, and a use-case page is
 * where that rule is hardest to keep — "for runners" practically
 * writes itself as a wearable-sync pitch, which is why there is no
 * page for runners.
 * ─────────────────────────────────────────────────────────────────────
 */

export interface ContentFaq {
  question: string;
  answer: string;
}

/** What `ArticleLayout` needs. Both registries satisfy it. */
export interface ContentEntry {
  slug: string;
  title: string;
  h1: string;
  description: string;
  summary: string;
  published: string;
  modified: string;
  readingMinutes: number;
  faqs: ContentFaq[];
  /** Slugs within the SAME collection. */
  related: string[];
}

export type CollectionId = "guides" | "for";

interface Collection {
  basePath: string;
  /** Breadcrumb and index-page label. */
  label: string;
  entries: ContentEntry[];
}

export const COLLECTIONS: Record<CollectionId, Collection> = {
  guides: { basePath: "/guides", label: "Guides", entries: GUIDES },
  for: { basePath: "/for", label: "Use cases", entries: USE_CASES },
};

/** Throws rather than renders an empty page — a missing slug is a build error. */
export function entryFor(collection: CollectionId, slug: string): ContentEntry {
  const found = COLLECTIONS[collection].entries.find((e) => e.slug === slug);
  if (!found) throw new Error(`[content] unknown ${collection} slug: ${slug}`);
  return found;
}

export function pathFor(collection: CollectionId, slug: string): string {
  return `${COLLECTIONS[collection].basePath}/${slug}`;
}
