#!/usr/bin/env bash
# scripts/exercise-media/encode.sh
#
# Transcodes single-exercise GIFs into the app's demo format:
#   public/exercises/<slug>.mp4   looping H.264, 360x360, ~20-30 KB
#   public/exercises/<slug>.webp  poster at the movement's midpoint, ~9 KB
#
# Usage:
#   scripts/exercise-media/encode.sh <catalogue.tsv> <gif-dir> [out-dir]
#
# <catalogue.tsv> has a header row and at least the columns
#   slug  drive_id  ...
# and <gif-dir> holds <drive_id>.gif for each row. Download with:
#   curl -L -o "<gif-dir>/<id>.gif" \
#     "https://drive.usercontent.google.com/download?id=<id>&export=download&confirm=t"
#
# Why MP4 and not the GIF: the same frames at roughly a tenth of the
# bytes, hardware-decoded and pausable. The 46 shoulder GIFs were 12 MB;
# the 37 encoded demos are 1.2 MB including posters.
set -euo pipefail

catalogue="${1:?catalogue.tsv required}"
gifs="${2:?gif directory required}"
out="${3:-public/exercises}"
mkdir -p "$out"

tail -n +2 "$catalogue" | while IFS=$'\t' read -r slug drive_id _rest; do
  src="$gifs/$drive_id.gif"
  if [[ ! -f "$src" ]]; then
    echo "missing: $src ($slug)" >&2
    continue
  fi

  ffmpeg -nostdin -loglevel error -y -i "$src" \
    -vf "scale=360:360:force_original_aspect_ratio=decrease:flags=lanczos,pad=360:360:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p" \
    -c:v libx264 -preset veryfast -crf 27 -movflags +faststart -an \
    "$out/$slug.mp4"

  frames=$(ffprobe -v error -count_frames -select_streams v:0 \
    -show_entries stream=nb_read_frames -of csv=p=0 "$src")
  ffmpeg -nostdin -loglevel error -y -i "$src" \
    -vf "select=eq(n\,$((frames / 2))),scale=360:360:force_original_aspect_ratio=decrease,pad=360:360:(ow-iw)/2:(oh-ih)/2:white" \
    -frames:v 1 -c:v libwebp -quality 72 "$out/$slug.webp"

  echo "encoded $slug"
done
