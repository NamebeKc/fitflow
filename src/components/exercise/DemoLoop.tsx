// src/components/exercise/DemoLoop.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Pause, Play } from "lucide-react";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExerciseMedia } from "@/lib/exercise-library";

interface DemoLoopProps {
  media: ExerciseMedia;
  className?: string;
  /**
   * Start playing as soon as the clip can. Off for lists, where a
   * dozen simultaneous decodes would stutter a low-end Android phone
   * and spend data on movements nobody is looking at.
   */
  autoPlay?: boolean;
}

/**
 * A looping exercise animation.
 *
 * A muted, inline <video> rather than the source GIF: same frames at
 * roughly a tenth of the bytes, hardware-decoded, and pausable. The
 * WebP poster paints first so there is never an empty box.
 *
 * Reduced motion is honoured by NOT autoplaying — the poster shows the
 * start position and a play control is offered. Motion the user asked
 * for is fine; motion forced on them is the problem.
 */
export function DemoLoop({ media, className, autoPlay = true }: DemoLoopProps) {
  const prefersReducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);

  const shouldAutoPlay = autoPlay && !prefersReducedMotion;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldAutoPlay) return;
    // play() rejects when the browser blocks it (data saver, low-power
    // mode). The poster stays and the control takes over — not an error.
    video.play().catch(() => setPlaying(false));
  }, [shouldAutoPlay, media.slug]);

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setPlaying(false));
    else video.pause();
  }

  return (
    <div
      className={cn(
        "relative aspect-square w-full overflow-hidden rounded-md bg-white",
        className,
      )}
    >
      {!ready && (
        <Skeleton className="absolute inset-0 rounded-none bg-paper-sunken" />
      )}

      <video
        ref={videoRef}
        key={media.slug}
        src={media.video}
        poster={media.poster}
        muted
        loop
        playsInline
        preload={shouldAutoPlay ? "auto" : "none"}
        aria-label={`${media.name} demonstration`}
        onLoadedData={() => setReady(true)}
        // The poster counts as ready: with preload="none" no data loads
        // until play, and the skeleton must not sit over a good image.
        onCanPlay={() => setReady(true)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="absolute inset-0 size-full object-contain"
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- warms the poster so the skeleton can clear before any video byte arrives */}
      <img
        src={media.poster}
        alt=""
        aria-hidden
        className="hidden"
        onLoad={() => setReady(true)}
      />

      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause demonstration" : "Play demonstration"}
        className="absolute bottom-3 right-3 flex size-9 items-center justify-center rounded-full border border-rule bg-paper-raised/90 text-ink outline-none backdrop-blur-sm transition-colors hover:bg-paper-raised focus-visible:ring-2 focus-visible:ring-moss"
      >
        {playing ? (
          <Pause className="size-4" strokeWidth={2.25} />
        ) : (
          <Play className="size-4 fill-current" strokeWidth={0} />
        )}
      </button>
    </div>
  );
}
