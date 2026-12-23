// src/components/marketing/ListingLinks.tsx
import { PRODUCT_LISTINGS, type ProductListing } from "@/lib/social";
import { cn } from "@/lib/utils";

interface ListingLinksProps {
  className?: string;
}

/**
 * ── THIRD-PARTY LISTING PILLS ───────────────────────────────────────
 * Labelled, not iconic. Four recognisable social marks work as bare
 * icons; a ring with a P in it does not, so the pill carries the words
 * "Product Hunt" and the mark rides beside them.
 *
 * MONOCHROME, AND NOT ONLY ON TASTE. This page renders in the LIGHT
 * theme — `--paper` is oklch(97.8%), near-white; nothing applies
 * `.dark` at the html or body level. Product Hunt's coral (#FF6154)
 * measures **2.59:1 on `--paper-sunken` and 2.78:1 on `--paper`**,
 * both under WCAG 1.4.11's 3:1 floor for a graphical object. Pasting
 * Product Hunt's own coral badge onto this footer would fail contrast
 * outright, so the choice is not between coherence and brand
 * recognition — the coloured version is not available.
 *
 * The monochrome pill inherits the footer's own ink-muted (5.98:1 on
 * paper-sunken) and goes to ink on hover, with a `--moss` border at
 * 6.61:1 marking the hover state. The resting `--rule` border is a
 * 1.22:1 hairline and does NOT identify the control — the 5.98:1
 * label does, which is what keeps 1.4.11 satisfied.
 *
 * WHY THE FOOTER AND NOT THE HERO. A listing badge beside the sign-up
 * card is an outbound link at the decision point — it spends attention
 * the conversion card was built to capture. It earns a place above the
 * fold on exactly one day, launch day, and only carrying a rank or an
 * upvote count, which is a different asset: Product Hunt's own
 * `embed-image/v1/featured.svg`, which needs a numeric post id this
 * page does not have.
 *
 * THE MARK IS DRAWN, NOT PASTED. Product Hunt's logo is a stroked ring
 * containing a stroked P, so it is reproducible as two shapes whose
 * rendering can be reasoned about from the source. A copied path with
 * one subpath wound the wrong way renders as a filled disc, and
 * nothing in review catches that.
 */
export function ListingLinks({ className }: ListingLinksProps) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-2", className)}>
      {PRODUCT_LISTINGS.map((listing) => (
        <li key={listing.id}>
          <a
            href={listing.href}
            target="_blank"
            // No `rel="me"` — see the note in `social.ts`. This is a
            // page about AdimFit, not one AdimFit speaks from.
            rel="noopener noreferrer"
            aria-label={listing.label}
            // `whitespace-nowrap` is not cosmetic: rendered, "Product
            // Hunt" breaks after "Product" at any container width that
            // squeezes it, and a two-line pill with a mark floating
            // beside the first line looks broken rather than tight.
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-rule bg-paper-sunken px-3.5 py-2 text-[12px] font-medium text-ink-muted outline-none transition-colors hover:border-moss hover:text-ink focus-visible:ring-2 focus-visible:ring-moss"
          >
            <ListingMark id={listing.id} />
            {listing.name}
          </a>
        </li>
      ))}
    </ul>
  );
}

function ListingMark({ id }: { id: ProductListing["id"] }) {
  switch (id) {
    case "producthunt":
      return (
        <svg
          viewBox="0 0 24 24"
          className="size-[15px] shrink-0"
          fill="none"
          stroke="currentColor"
          // 2 at a 24-unit viewBox rendered at 15px is a 1.25px stroke
          // — heavy enough to survive the downscale without the ring
          // going grey, which is what a 1-unit stroke does here.
          strokeWidth={2}
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="12" cy="12" r="10" />
          {/* The P: a stem up the left, and a bowl closing back onto
              it. Stroked rather than filled so it keeps the ring's
              weight at any size. */}
          <path d="M10 17.5V6.5h3.25a2.75 2.75 0 0 1 0 5.5H10" />
        </svg>
      );
  }
}
