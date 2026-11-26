// src/app/sitemap.ts
import type { MetadataRoute } from "next";

import { GUIDES } from "@/content/guides";
import { ARTICLE as NIGERIA_HMO_ARTICLE } from "@/content/research/nigerian-hmos-and-activity";
import { USE_CASES } from "@/content/use-cases";
import { absoluteUrl } from "@/lib/site";

/**
 * Only pages a stranger can actually read are listed.
 *
 * A sitemap is a set of claims that these URLs are worth fetching. An
 * app route behind auth is not, and listing one trains a crawler to
 * discount the file.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return [
    {
      url: absoluteUrl("/"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      // Above the guides: highest commercial intent on the site.
      url: absoluteUrl("/pricing"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/guides"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    // Generated from the registry, so a new guide appears in the sitemap
    // the moment it is added and cannot be forgotten here.
    ...GUIDES.map((entry) => ({
      url: absoluteUrl(`/guides/${entry.slug}`),
      lastModified: new Date(`${entry.modified}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    {
      // The partner front door. /partners is the dashboard and stays
      // disallowed in robots; this is the page that has to be found.
      url: absoluteUrl("/trainers"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/for"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    // Generated from the registry for the same reason the guides are:
    // a use-case page cannot ship and be forgotten here.
    ...USE_CASES.map((entry) => ({
      url: absoluteUrl(`/for/${entry.slug}`),
      lastModified: new Date(`${entry.modified}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    {
      // The health-plan front door. Same priority as /trainers: a
      // second B2B audience arriving from email and search, and the
      // destination every research page points at.
      url: absoluteUrl("/hmos"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/research/does-exercise-reduce-health-insurance-claims"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: absoluteUrl(`/research/${NIGERIA_HMO_ARTICLE.slug}`),
      lastModified: new Date(`${NIGERIA_HMO_ARTICLE.modified}T00:00:00Z`),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/research"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      // The page a person or an assistant reads to decide whether to
      // believe the rest of the site. Weighted above the legal pages
      // and below the commercial ones.
      url: absoluteUrl("/about"),
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    },
    {
      url: absoluteUrl("/privacy"),
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: absoluteUrl("/terms"),
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
  ];
}
