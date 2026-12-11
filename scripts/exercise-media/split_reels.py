# scripts/exercise-media/split_reels.py
"""
Split the "+400 Workout Animations" reels into one demo per exercise.

WHAT THOSE FILES ACTUALLY ARE. Despite the folder name, `workouts (N).gif`
is not one animation per exercise. Each is a 9:16 reel, ~50 s, 10-35 MB,
of a dark 3D mannequin running through four to six exercises, with the
exercise name burned in as a caption ("SEATED CRUNCHES / SETS:3 / REPS:20")
and a muscle-group header ("TOTAL ABS"). Used directly they would cost a
mobile user 25 MB to see one movement, and show the wrong movement most
of the time.

WHAT THIS DOES, per reel:
  1. Samples the caption band once a second and OCRs it (tesseract).
  2. Groups consecutive seconds with the same exercise name into a
     segment; seconds with no readable caption bridge, they do not split.
  3. Cuts each segment, crops the square around the figures (dropping the
     caption so the name never disagrees with the app's), and encodes the
     same MP4 + WebP poster pair the app already serves.
  4. Writes one TSV row per segment for a human to review: OCR'd name,
     suggested slug and muscle header, source reel and time range.

Nothing goes into exercise-library.ts automatically. A person reviews the
TSV and the contact sheet, fixes names, deletes duplicates (the pack
repeats movements across reels), and only then adds rows to the library.
OCR is good on these captions, not perfect, and a wrong name on a demo is
worse than no demo.

Usage:
  python3 -I scripts/exercise-media/split_reels.py <reel-dir> <out-dir>

Requires: ffmpeg, ffprobe, tesseract on PATH; Pillow.
"""

from __future__ import annotations

import csv
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw

# Geometry measured on the 480x853 reels. Expressed as fractions so a
# re-exported pack at another resolution still lines up.
CAPTION_BAND = (0.774, 0.879)   # y-range of the exercise caption
HEADER_BAND = (0.040, 0.085)    # y-range of the muscle-group header
FIGURE_TOP = 0.264              # top of the square crop around the figures

MIN_SEGMENT_SECONDS = 3
OUTPUT_SIZE = 360

NAME_LINE = re.compile(r"^[A-Z][A-Z0-9 '\-/&]{2,}$")


@dataclass
class Segment:
    name: str
    start: int
    end: int  # exclusive, seconds


def run(args: list[str]) -> str:
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def probe(path: Path) -> tuple[int, int, float]:
    out = run([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height:format=duration",
        "-of", "default=nw=1:nk=1", str(path),
    ]).split()
    width, height, duration = int(out[0]), int(out[1]), float(out[2])
    return width, height, duration


def ocr_band(src: Path, width: int, height: int, band: tuple[float, float], workdir: Path, tag: str) -> list[str]:
    """One OCR string per second of the reel for the given horizontal band."""
    y0, y1 = int(band[0] * height), int(band[1] * height)
    pattern = workdir / f"{tag}_%04d.png"
    subprocess.run([
        "ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(src),
        "-vf", f"fps=1,crop={width}:{y1 - y0}:0:{y0},scale={width * 2}:-1",
        str(pattern),
    ], check=True)
    results = []
    for frame in sorted(workdir.glob(f"{tag}_*.png")):
        text = run(["tesseract", str(frame), "-", "--psm", "6"]).strip()
        results.append(text)
        frame.unlink()
    return results


def clean_name(raw: str) -> str:
    """First caption line that looks like a name; drops the SETS/REPS line."""
    for line in raw.upper().splitlines():
        line = line.strip(" .,:;|")
        if not line or "SETS" in line or "REPS" in line:
            continue
        if NAME_LINE.match(line):
            return re.sub(r"\s+", " ", line)
    return ""


def segments_from(names: list[str]) -> list[Segment]:
    segments: list[Segment] = []
    current: Segment | None = None
    for second, name in enumerate(names):
        if not name:
            # Unreadable second: extends whatever is running.
            if current:
                current.end = second + 1
            continue
        if current and current.name == name:
            current.end = second + 1
            continue
        if current:
            segments.append(current)
        current = Segment(name=name, start=second, end=second + 1)
    if current:
        segments.append(current)
    return [s for s in segments if s.end - s.start >= MIN_SEGMENT_SECONDS]


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def encode(src: Path, seg: Segment, width: int, height: int, out_dir: Path, slug: str) -> None:
    side = min(width, int((CAPTION_BAND[0] - FIGURE_TOP) * height))
    x = (width - side) // 2
    y = int(FIGURE_TOP * height)
    # Half a second trimmed from each end skips the caption cross-fade.
    start = seg.start + 0.5
    length = max(1.0, seg.end - seg.start - 1.0)
    crop = f"crop={side}:{side}:{x}:{y},scale={OUTPUT_SIZE}:{OUTPUT_SIZE}:flags=lanczos"
    subprocess.run([
        "ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-ss", f"{start}", "-t", f"{length}",
        "-i", str(src), "-vf", f"{crop},format=yuv420p",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-movflags", "+faststart", "-an",
        str(out_dir / f"{slug}.mp4"),
    ], check=True)
    subprocess.run([
        "ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-ss", f"{start + length / 2}",
        "-i", str(src), "-frames:v", "1", "-vf", crop, "-c:v", "libwebp", "-quality", "72",
        str(out_dir / f"{slug}.webp"),
    ], check=True)


def contact_sheet(rows: list[dict], out_dir: Path) -> None:
    """Posters in a labelled grid — the review artefact for naming."""
    tile, label_h, cols = 180, 34, 6
    sheet_rows = (len(rows) + cols - 1) // cols or 1
    sheet = Image.new("RGB", (cols * tile, sheet_rows * (tile + label_h)), "white")
    draw = ImageDraw.Draw(sheet)
    for index, row in enumerate(rows):
        poster = out_dir / f"{row['suggested_slug']}.webp"
        x, y = (index % cols) * tile, (index // cols) * (tile + label_h)
        if poster.exists():
            sheet.paste(Image.open(poster).convert("RGB").resize((tile, tile)), (x, y))
        draw.text((x + 4, y + tile + 2), f"{index}: {row['ocr_name'][:26]}", fill="black")
        draw.text((x + 4, y + tile + 16), f"{row['source']} {row['start_s']}-{row['end_s']}s", fill="gray")
    sheet.save(out_dir / "_contact_sheet.png")


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    reel_dir, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)

    rows: list[dict] = []
    used: set[str] = set()

    with tempfile.TemporaryDirectory() as tmp:
        workdir = Path(tmp)
        for reel in sorted(reel_dir.glob("*.gif")):
            width, height, _ = probe(reel)
            names = [clean_name(text) for text in ocr_band(reel, width, height, CAPTION_BAND, workdir, "cap")]
            headers = [clean_name(text) for text in ocr_band(reel, width, height, HEADER_BAND, workdir, "hdr")]

            for seg in segments_from(names):
                base = slugify(seg.name) or "unnamed"
                slug, n = base, 2
                while slug in used:
                    slug, n = f"{base}-{n}", n + 1
                used.add(slug)

                header = next((h for h in headers[seg.start:seg.end] if h), "")
                encode(reel, seg, width, height, out_dir, slug)
                rows.append({
                    "suggested_slug": slug,
                    "ocr_name": seg.name.title(),
                    "muscle_header": header.title(),
                    "source": reel.name,
                    "start_s": seg.start,
                    "end_s": seg.end,
                    "review": "check" if len(seg.name) < 5 else "",
                })
                print(f"{reel.name}: {seg.start:>3}-{seg.end:<3}s  {seg.name}")

    with open(out_dir / "_segments.tsv", "w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()) if rows else ["suggested_slug"], delimiter="\t")
        writer.writeheader()
        writer.writerows(rows)

    contact_sheet(rows, out_dir)
    print(f"\n{len(rows)} segments → {out_dir}/_segments.tsv and _contact_sheet.png")


if __name__ == "__main__":
    main()
