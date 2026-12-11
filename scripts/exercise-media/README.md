# Exercise demo media

Animated exercise demos are served from `public/exercises/<slug>.mp4` and `<slug>.webp`. `src/lib/exercise-library.ts` registers them. The source is the licensed workout-animation pack in Google Drive.

## What is in the Drive folders

| Folder | Contents | Usable as-is? |
|---|---|---|
| `SHOULDERS / Shoulder (47)` | 46 single-exercise GIFs, 360×360, about 250 KB each. Anatomical illustrations on white. Names are rough translations from Portuguese. | **Shipped.** There are 37 demos after removing 6 byte-identical duplicates, 2 near-duplicates and 1 in a different art style. |
| `+400 Workout Animations` | `workouts (N).gif`. These are 9:16 reels (480×853, about 50 s, 10–35 MB). Each one shows a dark 3D mannequin doing **four to six exercises** with captions. | No. They have to be split per exercise first (see below). |
| `VÍDEOS` | `entrenamientos (N).mp4`. These are numbered clips, 1–4 MB each, and are not yet inspected. | Not yet. |

`catalogue-shoulders.tsv` records which Drive file each shipped demo came from and what it was renamed to. The display names were checked by eye against the animations, not taken from the file names. For example, "row high in the cross" is a cable upright row.

## Adding single-exercise GIFs (like the shoulder set)

1. Download each file into an empty directory, using the file ID as its name:
   ```sh
   curl -L -o "gifs/<id>.gif" "https://drive.usercontent.google.com/download?id=<id>&export=download&confirm=t"
   ```
2. Write a TSV with the columns `slug, drive_id, name, equipment, movement`. Look at every animation before you name it.
3. `scripts/exercise-media/encode.sh catalogue.tsv gifs/`
4. Add a row to `EXERCISE_LIBRARY` for each demo, keeping the list sorted longest name first. If an entry introduces a new movement family, add it to `MOVEMENT_DEFAULTS`.
5. `node scripts/exercise-media/check-library.mjs`. It must report 0 problems.

## Splitting the numbered reels

```sh
python3 -I scripts/exercise-media/split_reels.py <reel-dir> <out-dir>
```

The script reads the burned-in caption once a second with OCR. It cuts one segment per exercise, crops to the figures (leaving out the caption), and encodes the same MP4 and WebP pair the app serves. Its outputs are:

- `_segments.tsv`, with one row per segment: the OCR name, a suggested slug, the muscle header, and the source reel and time range.
- `_contact_sheet.png`, the posters in a grid for review.

Tested on `workouts (585).gif`. It produced 6 clean segments (seated crunches, straight-leg sit-up, leg raises, flutter kicks, bear hold kickback, climbers) at about 65 KB each, down from 26 MB.

**Review before registering anything.** Exercise names OCR reliably, but muscle headers do not ("Total Ars"). The pack also repeats movements across reels, so remove duplicates by name. Then copy the outputs you keep into `public/exercises/` and follow steps 4–5 above.

**Art style.** The reels are dark 3D renders and the shoulder set is light anatomical illustration. Mixing the two inside one plan is a visual decision to make before shipping the reels, not something to discover after.
