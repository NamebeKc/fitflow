// src/lib/share-card.ts
import { activityLabel } from "@/lib/profile";
import {
  formatStrengthSet,
  intensityLabel,
  type WorkoutEntry,
} from "@/lib/workouts";
import { lineForCard } from "@/lib/share-lines";
import type { SharePhoto } from "@/lib/share-photo";

/**
 * ── SHAREABLE WORKOUT CARD ──────────────────────────────────────────
 * Renders a logged session as a PNG or JPEG, entirely in the browser.
 *
 * Client-side canvas rather than server-rendered images: a share costs
 * nothing, needs no Cloud Run compute, and appears instantly. Since
 * every share is potential acquisition, the marginal cost of the
 * channel being zero matters.
 *
 * ── TWO FORMATS, AND WHY THE SQUARE-ONLY ARGUMENT WAS WRONG ─────────
 * This file used to carry a confident note saying square was
 * deliberate, because 1080² "posts natively to Instagram feed, X,
 * LinkedIn, WhatsApp status, and Facebook without cropping", and that
 * "a portrait card looks better in one place and gets cut in five".
 *
 * The WhatsApp Status claim in that list is false. Status is a 9:16
 * surface. A square posted there is not shown uncropped — it is
 * letterboxed into a band with the platform's own fill above and
 * below, and the card ends up occupying just over half the screen in
 * the one channel that matters most to a Nigerian audience. The same
 * is true of Instagram Stories and Reels covers.
 *
 * So there are two formats now, and they are not the same card at two
 * sizes:
 *
 *   square (1080×1080)  — Instagram feed, X, LinkedIn, Facebook.
 *   story  (1080×1920)  — WhatsApp Status, Instagram Stories, Reels.
 *
 * The story format is NOT a stretched square. Its composition keeps
 * every type size and every horizontal measure identical (type that
 * grows with the canvas stops matching the app it came from), and
 * spends the extra 840px on vertical placement instead:
 *
 *   - Without a photo the square composition is kept intact and
 *     centred, so the text card sits in the middle 1080 of the frame.
 *     The top and bottom thirds are flat brand obsidian, which is also
 *     exactly where WhatsApp paints the sender header and the reply
 *     bar, and where Instagram reserves its ~250px safe insets. The
 *     card lands untouched by both.
 *   - With a photo the extra height goes to the photo. The band grows
 *     from 600 to 1300 and the text block is pushed down to sit on it,
 *     which is the shape a Status post actually wants: a big picture
 *     with the numbers under it.
 *
 * WHAT IS NEVER ON THE CARD: weight, BMI, height, or any body metric.
 * People share these publicly and permanently. The card celebrates
 * what someone DID, which is the part they actually earned.
 * ─────────────────────────────────────────────────────────────────────
 */

/**
 * The card is an advertisement, so the destination has to be legible
 * and memorable at a glance in a feed. This is the one place a URL
 * earns more space than a tagline.
 */
const SHARE_DOMAIN = "adimfit.com";

export type ShareFormat = "square" | "story";

export const SHARE_FORMATS: ReadonlyArray<{
  id: ShareFormat;
  /** Button label. Short enough for a two-up segmented control. */
  label: string;
  /** Where it goes, in the user's words rather than ours. */
  hint: string;
  width: number;
  height: number;
}> = [
  {
    id: "story",
    label: "Status",
    hint: "WhatsApp Status, Stories, Reels",
    width: 1080,
    height: 1920,
  },
  {
    id: "square",
    label: "Post",
    hint: "Instagram, X, LinkedIn, Facebook",
    width: 1080,
    height: 1080,
  },
];

export const DEFAULT_SHARE_FORMAT: ShareFormat = "story";

/**
 * Every measurement the two layouts differ by.
 *
 * WHY A TABLE AND NOT ARITHMETIC. The obvious refactor was to replace
 * the old `const SIZE = 1080` with a width and a height and let every
 * offset derive from them. That fails immediately: the offsets in this
 * file are not fractions of the canvas, they are absolute distances
 * tuned against absolute font sizes. Multiplying y=836 by 1920/1080
 * moves a 100px numeral 650px down the frame while leaving it 100px
 * tall, and the spacing it was tuned for is gone.
 *
 * So the horizontal measures and all type sizes are shared and fixed,
 * and this table carries only the vertical anchors — which is the only
 * axis that actually changed.
 *
 * `bodyTop` is a translation applied to the body composition, so every
 * y-coordinate in `drawContent` and `drawPhotoContent` stays written in
 * the square card's own numbers. That keeps the square render
 * byte-for-byte what it was and makes the story render reviewable as a
 * single offset rather than ~30 edited constants.
 */
interface Layout {
  width: number;
  height: number;
  /** The inner card edge. */
  frame: { x: number; y: number; w: number; h: number; r: number };
  /** Top edge of the logo lockup. */
  logoTop: number;
  /** Added to every y in the body composition. */
  bodyTop: number;
  /** Footer anchor, absolute. */
  footerY: number;
  /** Photo band height. Photo layout only. */
  photoBand: number;
  /** Height of the top scrim gradient, which protects the logo. */
  topScrim: number;
  /** Where the bottom scrim starts its ramp. */
  bottomScrimStart: number;
}

function layoutFor(format: ShareFormat, hasPhoto: boolean): Layout {
  if (format === "square") {
    return {
      width: 1080,
      height: 1080,
      frame: { x: 48, y: 48, w: 984, h: 984, r: 48 },
      logoTop: 96,
      bodyTop: 0,
      footerY: 940,
      photoBand: 600,
      topScrim: 200,
      bottomScrimStart: 300,
    };
  }

  // ── story, with a photo ───────────────────────────────────────────
  // Poster shape: the band takes the top 68% of the frame and the text
  // block rides its foot. bodyTop is set so the detail row lands 16px
  // above the footer rule, the same relationship the square card has.
  if (hasPhoto) {
    return {
      width: 1080,
      height: 1920,
      frame: { x: 48, y: 48, w: 984, h: 1824, r: 48 },
      // 260, not 180. Instagram Stories reserves the top and bottom
      // 250px of a 1920 frame for its own controls, and a wordmark at
      // 180 lands under the close button. 260 also clears WhatsApp's
      // sender header, which only occupies the top ~140px.
      logoTop: 260,
      bodyTop: 700,
      // 280px of bottom margin: inside Instagram's ~250px bottom safe
      // inset and clear of WhatsApp's reply bar.
      footerY: 1640,
      photoBand: 1300,
      // Deep enough that the foot of the logo sits on the same ~0.12
      // scrim alpha the square card gives it, rather than on a fade
      // that has already run out.
      topScrim: 420,
      bottomScrimStart: 650,
    };
  }

  // ── story, no photo ───────────────────────────────────────────────
  // The square composition, unchanged, centred. 420px of flat obsidian
  // above and below, which is both the safe inset and the reason the
  // platform never gets to pick a letterbox colour for us.
  return {
    width: 1080,
    height: 1920,
    frame: { x: 48, y: 468, w: 984, h: 984, r: 48 },
    logoTop: 516,
    bodyTop: 420,
    footerY: 1360,
    photoBand: 600,
    topScrim: 200,
    bottomScrimStart: 300,
  };
}

/**
 * The card carries LITERAL colours because canvas cannot read CSS
 * custom properties. These are the dark ("press") theme values from
 * globals.css, copied by hand — a shared card lands in a feed, not
 * in the app, and dark is the right ground there.
 *
 * KEEP IN SYNC WITH globals.css .dark BY HAND. There is no import
 * that can do it for you, and a drift here shows up as a card that
 * is subtly the wrong brand.
 *
 * THAT DRIFT HAPPENED. The warning above was written before the brand
 * moved from indigo to lime, and then the move happened without
 * anyone reading it: the Phase 1 codemod rewrote Tailwind class
 * names, and these are canvas `fillStyle` strings in TypeScript, so
 * nothing touched them. For three weeks every shared card carried a
 * lime logo above indigo numerals — the one artefact of this product
 * that strangers see, and the only one wearing the old brand. Caught
 * on 14 October by looking at a screenshot, which is the only way it
 * could have been caught.
 *
 * The lesson is not "remember harder". It is that a codemod over
 * class names cannot see colour that is spelled as a string, so any
 * renaming sweep has to grep for hex literals separately.
 *
 * ACCENT is `--lime` itself rather than `--moss`, because the theme
 * inverts here: on paper, lime fills and moss marks; on near-black,
 * lime IS the mark at 16.14:1 and needs no help. Dark-theme moss
 * (#ABCE4C) would also pass at 10.52:1 but reads as a muted olive
 * next to the logo, which is pure lime.
 */
const PRESS = "#13100C";
const ACCENT = "#CCFF00";
const INK = "#EEEBE5";

export interface ShareCardData {
  workout: WorkoutEntry;
  /** Consecutive weeks with 2+ sessions. Omitted when below 2. */
  streakWeeks?: number;
  /** First name, if the user wants it on the card. */
  name?: string;
  /**
   * Which surface this card is being made for. Defaults to `story`,
   * because WhatsApp Status is where these actually get posted.
   */
  format?: ShareFormat;
  /**
   * An optional photo the user attached at share time, decoded by
   * `share-photo.ts`.
   *
   * Drawn here and dropped when the dialog closes. Nothing in this
   * module or that one uploads or persists it — the only artefact that
   * outlives the share is the composited image the user chose to post.
   */
  photo?: SharePhoto | null;
}

/** Draws the card and returns it as an image blob. */
export async function renderShareCard(
  data: ShareCardData,
): Promise<Blob | null> {
  const photo = data.photo ?? null;
  const L = layoutFor(data.format ?? DEFAULT_SHARE_FORMAT, photo !== null);

  const canvas = document.createElement("canvas");
  canvas.width = L.width;
  canvas.height = L.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // The @font-face faces in globals.css load asynchronously. Drawing
  // before they are ready silently falls back to a system font, so
  // wait. (This used to say next/font and Geist; the mechanism changed
  // with the redesign, the hazard did not.)
  try {
    await document.fonts.ready;
  } catch {
    // Non-fatal — system fallback still renders.
  }

  drawBackground(ctx, L, photo);
  await drawLogo(ctx, L);

  // Two templates, not one template with a photo switch. The card
  // without a photo is a dense text card and every measurement in
  // `drawContent` is tuned for that; the card with one is a poster and
  // wants different type sizes, a different order, and less of the
  // session detail. Branching here keeps the original card byte-for-
  // byte identical rather than slowly compromising both.
  if (photo) {
    drawPhotoContent(ctx, L, data);
  } else {
    drawContent(ctx, L, data);
  }

  drawFooter(ctx, L);

  // FORMAT FOLLOWS CONTENT, and it matters more than it looks.
  //
  // Measured on a 1080² render of this card:
  //
  //   no photo, PNG    ~630KB   (flat fields, crisp type — PNG's job)
  //   photo,    PNG    ~730KB
  //   photo,    JPEG    ~95KB   ← 7-8× smaller
  //
  // A photograph is close to the worst case for PNG, and the gap widens
  // with real sensor noise — a large file is slow to hand to a share
  // sheet and gets recompressed by some targets anyway. At q=0.9 the
  // JPEG is indistinguishable here: the top band is a photo already,
  // and everything below it is flat obsidian, which JPEG encodes almost
  // perfectly.
  //
  // The story format is 1.78× the pixels, so the no-photo PNG lands
  // near 1.1MB. Still well inside what a share sheet will take, and
  // PNG stays correct for it: that card is flat fields and type, which
  // is where JPEG's ringing around 100px numerals would show.
  const type = photo ? "image/jpeg" : "image/png";

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, 0.9);
  });
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  photo: SharePhoto | null,
) {
  ctx.fillStyle = PRESS;
  ctx.fillRect(0, 0, L.width, L.height);

  if (photo) drawPhoto(ctx, L, photo);

  // NO BLOOM. The lime radial glow that used to sit top-left is gone
  // with the rest of the glows (design.md section 4.4). It was already
  // suppressed on the photo layout for reading as an olive stain; the
  // honest conclusion was that a low-alpha accent wash over near-black
  // reads as dirt in every layout, not just that one.

  // Inner card edge
  ctx.strokeStyle = photo
    ? "rgba(255, 255, 255, 0.14)"
    : "rgba(255, 255, 255, 0.07)";
  ctx.lineWidth = 2;
  roundedRect(ctx, L.frame.x, L.frame.y, L.frame.w, L.frame.h, L.frame.r);
  ctx.stroke();
}

/**
 * The user's photo, as the top band of the card.
 *
 * WHY A BAND AND NOT A FULL-BLEED BACKGROUND. Full-bleed was the first
 * version and it worked, but it cost the photo everything: keeping text
 * legible across a whole frame means ~0.6–0.8 darkening everywhere, and
 * a face under 0.7 darkening is no longer a face. The point of
 * attaching a photo is that the person is in it.
 *
 * Confining the image to the top band means only the logo and the
 * caption sit on it. Everything with real contrast demands — the
 * activity, the duration, the footer — sits on solid obsidian below,
 * where legibility is guaranteed by construction instead of by scrim
 * arithmetic.
 *
 * THE BAND HAS NO EDGE. The bottom gradient resolves to the same
 * obsidian the card is filled with, so the photo dissolves rather than
 * stopping at a visible seam. A hard line there reads as two images
 * stuck together.
 *
 * THE CROP IS ANCHORED ON THE FACE, NOT THE CENTRE. Cover-fit centres
 * by default, which on a portrait phone photo frames the chest. A fixed
 * upward bias was tried and fails in the other direction: the same
 * offset that frames a full-body shot beheads a square selfie, because
 * the two overflow the band by wildly different amounts. Anchoring on a
 * fraction of the SOURCE image is stable across both.
 *
 * THE STORY BAND IS A BETTER DEAL THAN THE SQUARE ONE. At 1080×1300 it
 * is close to the 3:4 or 9:16 a phone camera actually produces, so a
 * portrait photo is barely cropped at all — where the square card's
 * 1080×600 band throws away most of its height.
 */
function drawPhoto(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  photo: SharePhoto,
) {
  const band = L.photoBand;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, L.width, band);
  ctx.clip();

  const scale = Math.max(L.width / photo.width, band / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;

  // Faces sit around a third of the way down a portrait. Put that point
  // at the centre of the band, then clamp so the image can never be
  // pulled far enough to expose background at either edge.
  const FOCUS = 0.32;
  const offsetY = Math.min(0, Math.max(band - height, band / 2 - height * FOCUS));

  ctx.drawImage(photo.source, (L.width - width) / 2, offsetY, width, height);

  // Flat knock-back. Enough to stop a blown-out highlight glaring in a
  // feed, light enough that the photo still reads as a photograph.
  // Indigo-deep, not neutral black: a cool scrim keeps skin tones warm
  // by contrast instead of greying them. design.md section 6.9.
  ctx.fillStyle = "rgba(28, 43, 83, 0.22)";
  ctx.fillRect(0, 0, L.width, band);

  // Top scrim: the logo has to survive a white sky or a bright wall.
  const top = ctx.createLinearGradient(0, 0, 0, L.topScrim);
  top.addColorStop(0, "rgba(9, 10, 12, 0.60)");
  top.addColorStop(1, "rgba(9, 10, 12, 0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, L.width, L.topScrim);

  // Bottom scrim: holds nothing for the first half of the band, then
  // ramps hard so the caption sits on near-solid ground and the band
  // ends flush with the card's own background.
  const bottom = ctx.createLinearGradient(0, L.bottomScrimStart, 0, band);
  bottom.addColorStop(0, "rgba(9, 10, 12, 0)");
  bottom.addColorStop(0.55, "rgba(9, 10, 12, 0.66)");
  bottom.addColorStop(1, "rgba(9, 10, 12, 1)");
  ctx.fillStyle = bottom;
  ctx.fillRect(0, L.bottomScrimStart, L.width, band - L.bottomScrimStart);

  ctx.restore();
}

/**
 * The photo-forward card body.
 *
 * WHAT THIS LAYOUT DROPS, AND WHY. No exercise list. There is room for
 * the photo or for the set-by-set breakdown, not both, and the photo is
 * the version someone posts. The list was always the lossiest element
 * on the card anyway — four rows and a "+8 more" is a summary of a
 * summary. The plain card still carries it in full.
 *
 * ORDER IS INVERTED RELATIVE TO `drawContent`. There, the quote sits
 * last because everything above it is the proof that earns it. Here the
 * photo is the proof, so the quote becomes its caption and the numbers
 * follow on solid ground.
 *
 * POSITIONS ARE FIXED, NOT FLOWED. This layout has no variable-height
 * block left in it, so a running Y cursor would buy nothing and would
 * reintroduce the overlap class of bug documented on `drawContent`.
 *
 * Coordinates below are the square card's. `L.bodyTop` translates the
 * whole block for the story format; see `layoutFor`.
 */
function drawPhotoContent(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  data: ShareCardData,
) {
  const { workout, streakWeeks } = data;
  const LEFT = 96;
  const RIGHT = L.width - 96;
  const WIDTH = RIGHT - LEFT;
  const TOP = L.bodyTop;

  // ── Caption, over the foot of the photo ───────────────────────────
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(LEFT, TOP + 470);
  ctx.lineTo(LEFT + 52, TOP + 470);
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.font = `500 32px ${sansStack()}`;
  wrapText(ctx, quote(workout), LEFT, TOP + 512, WIDTH - 40, 42);

  // ── Eyebrow ───────────────────────────────────────────────────────
  ctx.fillStyle = ACCENT;
  ctx.font = `500 26px ${monoStack()}`;
  ctx.letterSpacing = "5px";
  ctx.fillText("SESSION COMPLETE", LEFT, TOP + 650);
  ctx.letterSpacing = "0px";

  // ── Activity ──────────────────────────────────────────────────────
  // Shrunk to fit rather than wrapped: a second line here would push
  // into the duration, and there is no slack below to absorb it.
  const label = activityLabel(workout.activity);
  ctx.fillStyle = INK;
  fitFont(ctx, label, WIDTH, 72, 40, 600, sansStack());
  ctx.fillText(label, LEFT, TOP + 728);

  // ── Duration ──────────────────────────────────────────────────────
  ctx.fillStyle = ACCENT;
  ctx.font = `500 100px ${monoStack()}`;
  const minutes = String(workout.durationMin);
  ctx.fillText(minutes, LEFT, TOP + 836);

  const minutesWidth = ctx.measureText(minutes).width;
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.font = `400 32px ${sansStack()}`;
  ctx.fillText("min", LEFT + minutesWidth + 16, TOP + 836);

  // ── Detail row ────────────────────────────────────────────────────
  const details: string[] = [
    intensityLabel(workout.intensity),
    formatDate(workout.date),
  ];
  if (streakWeeks && streakWeeks >= 2) {
    details.push(`${streakWeeks}-WEEK STREAK`);
  }

  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.font = `400 24px ${monoStack()}`;
  ctx.letterSpacing = "2px";
  ctx.fillText(details.join("   ·   ").toUpperCase(), LEFT, TOP + 872);
  ctx.letterSpacing = "0px";
}

/**
 * Sets the largest font size at or below `start` that fits `text` into
 * `maxWidth`, and returns it.
 */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  start: number,
  min: number,
  weight: number,
  stack: string,
): number {
  let size = start;
  ctx.font = `${weight} ${size}px ${stack}`;
  while (size > min && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${stack}`;
  }
  return size;
}

async function drawLogo(ctx: CanvasRenderingContext2D, L: Layout) {
  try {
    // Horizontal lockup: on a shared image the wordmark is doing the
    // work, since a stranger seeing the mark alone learns nothing.
    // The lime wordmark, unchanged. On this card's near-black ground
    // it measures 16.16:1 — the one place lime has always worked
    // without help.
    const logo = await loadImage("/logo-horizontal.png");
    const height = 64;
    const width = (logo.width / logo.height) * height;
    ctx.drawImage(logo, 96, L.logoTop, width, height);
  } catch {
    // If the logo fails to load, the card still works — draw a dot.
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(120, L.logoTop + 36, 12, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * The card body.
 *
 * Laid out from a running Y cursor rather than fixed coordinates,
 * because the content genuinely varies: a strength session lists
 * exercises, a walk doesn't. Fixed positions would leave a hole in one
 * case and overlap in the other.
 *
 * Order is deliberate — what you did, then how much, then the specific
 * work, then the line. The quote sits last because it's the part
 * someone else reads; everything above it is the proof that earns it.
 *
 * TWO RULES LEARNED THE HARD WAY:
 *
 * 1. Vertical advances must exceed the font size that FOLLOWS. Canvas
 *    draws from the baseline, so a 128px number placed 100px below the
 *    previous baseline overlaps it by roughly its cap height.
 *
 * 2. The quote is bottom-anchored and the exercise list is bounded to
 *    fit above it — not the reverse. An earlier version clamped the
 *    quote upward when the list was long, which pushed it straight
 *    through the exercises.
 *
 * Coordinates below are the square card's. `L.bodyTop` translates the
 * whole block for the story format; see `layoutFor`.
 */
function drawContent(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  data: ShareCardData,
) {
  const { workout, streakWeeks } = data;
  const LEFT = 96;
  const RIGHT = L.width - 96;
  const WIDTH = RIGHT - LEFT;
  const TOP = L.bodyTop;

  let y = TOP + 240;

  // Eyebrow
  ctx.fillStyle = ACCENT;
  ctx.font = `500 26px ${monoStack()}`;
  ctx.letterSpacing = "5px";
  ctx.fillText("SESSION COMPLETE", LEFT, y);
  ctx.letterSpacing = "0px";

  // Activity
  y += 84;
  ctx.fillStyle = INK;
  ctx.font = `600 72px ${sansStack()}`;
  y = wrapText(ctx, activityLabel(workout.activity), LEFT, y, WIDTH, 80);

  // Duration
  y += 140;
  ctx.fillStyle = ACCENT;
  ctx.font = `500 128px ${monoStack()}`;
  const minutes = String(workout.durationMin);
  ctx.fillText(minutes, LEFT, y);

  const minutesWidth = ctx.measureText(minutes).width;
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.font = `400 36px ${sansStack()}`;
  ctx.fillText("min", LEFT + minutesWidth + 18, y);

  // Detail row
  y += 48;
  const details: string[] = [
    intensityLabel(workout.intensity),
    formatDate(workout.date),
  ];
  if (streakWeeks && streakWeeks >= 2) {
    details.push(`${streakWeeks}-WEEK STREAK`);
  }

  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.font = `400 28px ${monoStack()}`;
  ctx.letterSpacing = "2px";
  ctx.fillText(details.join("   ·   ").toUpperCase(), LEFT, y);
  ctx.letterSpacing = "0px";

  // ── The work itself ───────────────────────────────────────────────
  const all = exerciseLines(workout);

  // Four rows maximum, always. When there are more, the fourth row
  // becomes the overflow note rather than being added below it — so
  // the block height is fixed and the quote below it can be too.
  const MAX_ROWS = 4;
  let rows = all.slice(0, MAX_ROWS);
  if (all.length > MAX_ROWS) {
    rows = [...all.slice(0, MAX_ROWS - 1), `+ ${all.length - (MAX_ROWS - 1)} more`];
  }

  if (rows.length > 0) {
    y += 46;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.10)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(LEFT, y);
    ctx.lineTo(RIGHT, y);
    ctx.stroke();

    y += 42;
    rows.forEach((line, index) => {
      const overflow = all.length > MAX_ROWS && index === MAX_ROWS - 1;

      if (!overflow) {
        ctx.fillStyle = ACCENT;
        ctx.font = `400 24px ${monoStack()}`;
        ctx.fillText("—", LEFT, y);
      }

      ctx.fillStyle = overflow
        ? "rgba(255, 255, 255, 0.45)"
        : "rgba(255, 255, 255, 0.82)";
      ctx.font = `400 ${overflow ? 24 : 28}px ${sansStack()}`;
      ctx.fillText(truncate(ctx, line, WIDTH - 48), LEFT + 40, y);
      y += 40;
    });
  }

  // ── The line ──────────────────────────────────────────────────────
  // Fixed position, chosen so the bounded list above always clears it.
  const quoteTop = TOP + (rows.length > 0 ? 806 : 748);

  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(LEFT, quoteTop - 46);
  ctx.lineTo(LEFT + 52, quoteTop - 46);
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.font = `500 32px ${sansStack()}`;
  wrapText(ctx, quote(workout), LEFT, quoteTop, WIDTH - 40, 42);
}

/** The rotating line for this specific card. */
function quote(workout: WorkoutEntry): string {
  return lineForCard(workout.date, workout.id);
}

/**
 * The exercises to print.
 *
 * Structured sets carry exact loads and are preferred. Failing that,
 * the notes field holds the bullet list written by a one-tap plan log,
 * which is the next best thing.
 */
function exerciseLines(workout: WorkoutEntry): string[] {
  if (workout.strength && workout.strength.length > 0) {
    return workout.strength.map(formatStrengthSet);
  }

  if (workout.notes) {
    return workout.notes
      .split("\n")
      .map((line) => line.replace(/^[•\-\s]+/, "").trim())
      .filter((line) => line.length > 0 && line.length < 60);
  }

  return [];
}

/** Clips a string to a pixel width, with an ellipsis. */
function truncate(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trim()}…`;
}

function drawFooter(ctx: CanvasRenderingContext2D, L: Layout) {
  const y = L.footerY;

  ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(96, y - 52);
  ctx.lineTo(L.width - 96, y - 52);
  ctx.stroke();

  // The lockup at the top already carries the name, so the footer
  // gives the pitch rather than repeating the brand.
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.font = `400 28px ${sansStack()}`;
  ctx.fillText("AI coaching that remembers every session", 96, y + 6);

  // Right: where to get it. Lime, because it's the call to action and
  // the eye should land here last.
  ctx.fillStyle = ACCENT;
  ctx.font = `500 34px ${monoStack()}`;
  const width = ctx.measureText(SHARE_DOMAIN).width;
  ctx.fillText(SHARE_DOMAIN, L.width - 96 - width, y + 14);
}

/**
 * Shares the card, or downloads it where sharing isn't available.
 *
 * `navigator.share` with files works on iOS Safari and Android
 * Chrome — the platforms where people actually post to social. Desktop
 * support is patchy, so the fallback saves the image and the user posts
 * it themselves.
 *
 * ── THE TEXT MAY NOT TRAVEL ─────────────────────────────────────────
 * `shareData.text` carries the URL. Several targets — WhatsApp among
 * them — drop `text` when `files` is present, and the spec permits it:
 * a target is free to use any subset of the share data. So the URL on
 * the card itself is the only delivery mechanism we control, which is
 * why the footer gives it a full line of lime type rather than a
 * tagline. The `text` is a bonus where it survives, never the plan.
 */
export async function shareCard(
  blob: Blob,
  workout: WorkoutEntry,
  format: ShareFormat = DEFAULT_SHARE_FORMAT,
): Promise<"shared" | "downloaded" | "cancelled"> {
  // Derived from the blob rather than assumed: `renderShareCard`
  // switches to JPEG when a photo is attached, and a .png named file
  // carrying JPEG bytes confuses enough share targets to matter.
  const extension = blob.type === "image/jpeg" ? "jpg" : "png";
  // The format is in the name so a user who downloads both on desktop
  // gets two files rather than one overwriting the other.
  const filename = `adimfit-${workout.date}-${format}.${extension}`;
  const file = new File([blob], filename, {
    type: blob.type || "image/png",
  });

  const shareData: ShareData = {
    files: [file],
    title: "AdimFit",
    // Some targets (X, Telegram) show this text alongside the image, so
    // the URL travels even when the picture is all people look at.
    // Others discard it — see the note above.
    text: `${workout.durationMin} minutes of ${activityLabel(
      workout.activity,
    ).toLowerCase()}. Logged with AdimFit — https://${SHARE_DOMAIN}`,
  };

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare(shareData)
  ) {
    try {
      await navigator.share(shareData);
      return "shared";
    } catch (error) {
      // AbortError means the user dismissed the sheet — not a failure.
      if (error instanceof Error && error.name === "AbortError") {
        return "cancelled";
      }
      // Anything else: fall through to download.
    }
  }

  downloadBlob(blob, filename);
  return "downloaded";
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoke on the next tick so the download has started.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ══ Drawing helpers ══════════════════════════════════════════════ */

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

/** Wraps long activity names rather than letting them overflow. */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(" ");
  let line = "";
  let offsetY = y;

  for (const word of words) {
    const attempt = line ? `${line} ${word}` : word;
    if (ctx.measureText(attempt).width > maxWidth && line) {
      ctx.fillText(line, x, offsetY);
      line = word;
      offsetY += lineHeight;
    } else {
      line = attempt;
    }
  }
  if (line) ctx.fillText(line, x, offsetY);

  // Returned so callers can flow content beneath a block whose height
  // depends on how many lines it wrapped to.
  return offsetY;
}

function sansStack(): string {
  return `"Archivo", ui-sans-serif, system-ui, -apple-system, sans-serif`;
}

function monoStack(): string {
  // Archivo, not a monospace. Canvas2D exposes no font-feature-settings,
  // so tabular figures cannot be requested here anyway, and nothing on
  // a share card is in a column that needs aligning.
  return `"Archivo", ui-sans-serif, system-ui, sans-serif`;
}

function formatDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}
