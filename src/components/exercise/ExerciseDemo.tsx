// src/components/exercise/ExerciseDemo.tsx
"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Dumbbell, Play } from "lucide-react";

import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics";
import { resolveDemo } from "@/lib/exercise-demo";
import { equipmentLabel, type ExerciseMedia } from "@/lib/exercise-library";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ExerciseVideoLink } from "@/components/coach/ExerciseVideoLink";
import { DemoLoop } from "@/components/exercise/DemoLoop";

interface ExerciseDemoProps {
  /** The exercise name as written — "Seated dumbbell shoulder press". */
  name: string;
  /**
   * `tile`: 40px poster thumbnail for list rows.
   * `chip`: pill with the name, for coach replies.
   */
  variant?: "tile" | "chip";
  /** Overrides the tile size; the default suits a list row. */
  className?: string;
}

/**
 * "Show me how" for any exercise name.
 *
 * Replaces ExerciseVideoLink as the entry point. Animated demos open in
 * a dialog with the loop; movements the pack does not cover yet fall
 * through to the old YouTube control unchanged, so coverage only ever
 * grows.
 */
export function ExerciseDemo({ name, variant = "tile", className }: ExerciseDemoProps) {
  const demo = useMemo(() => resolveDemo(name), [name]);

  if (!demo) return null;

  if (demo.kind === "video") {
    return <ExerciseVideoLink video={demo.video} compact={variant === "tile"} />;
  }

  return <ExerciseDemoDialog media={demo.media} variant={variant} className={className} />;
}

/**
 * The animated demo dialog. Exported for surfaces that want their own
 * trigger — a whole list row on the Workout tab — via `children`.
 */
export function ExerciseDemoDialog({
  media,
  variant = "tile",
  className,
  children,
}: {
  media: ExerciseMedia;
  variant?: "tile" | "chip";
  className?: string;
  /** Custom trigger content; `className` then styles the trigger. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          track("exercise_video_opened", {
            exercise: media.name,
            curated: true,
            source: "animation",
          });
        }
        setOpen(next);
      }}
    >
      <DialogTrigger
        aria-label={`How to do ${media.name}`}
        className={
          children
            ? className
            : variant === "tile"
            ? cn(
                "relative size-10 shrink-0 overflow-hidden rounded-md border border-rule bg-white outline-none transition-all hover:border-moss/40 focus-visible:ring-2 focus-visible:ring-moss active:scale-95",
                className,
              )
            : "inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper px-3 py-1.5 text-[13px] font-medium text-ink-muted outline-none transition-all hover:border-moss/30 hover:text-ink focus-visible:ring-2 focus-visible:ring-moss active:translate-y-px"
        }
      >
        {children ? (
          children
        ) : variant === "tile" ? (
          <ExercisePoster media={media} />
        ) : (
          <>
            <Play className="size-3 fill-moss text-moss" strokeWidth={0} />
            {media.name}
          </>
        )}
      </DialogTrigger>

      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="gap-1.5 px-5 pb-4 pt-5">
          <DialogTitle className="pr-8 text-base font-semibold tracking-[-0.02em] text-ink">
            {media.name}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="gap-1 border-rule text-ink-muted">
              <Dumbbell className="size-3" strokeWidth={2} />
              {equipmentLabel(media.equipment)}
            </Badge>
            {media.muscles.map((muscle) => (
              <Badge
                key={muscle}
                variant="outline"
                className="border-moss/25 bg-lime-wash capitalize text-moss-deep"
              >
                {muscle}
              </Badge>
            ))}
          </DialogDescription>
        </DialogHeader>

        {/* Mounted only while open, so decoding and network stop on close. */}
        {open && (
          <div className="border-t border-rule bg-white p-4">
            <DemoLoop media={media} className="mx-auto max-w-sm" />
          </div>
        )}

        <p className="border-t border-rule px-5 py-3.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
          Highlighted areas show the muscles doing the work
        </p>
      </DialogContent>
    </Dialog>
  );
}

/** The still frame, filling its parent. Shared by every thumbnail. */
export function ExercisePoster({
  media,
  className,
}: {
  media: ExerciseMedia;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static 9 KB WebP from /public; next/image would add a resize round trip for no gain
    <img
      src={media.poster}
      alt=""
      loading="lazy"
      decoding="async"
      width={360}
      height={360}
      className={cn("absolute inset-0 size-full object-contain", className)}
    />
  );
}
