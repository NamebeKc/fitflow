// scripts/exercise-media/check-library.mjs
//
// Asserts the invariants exercise-library.ts relies on:
//   1. Every entry's own name resolves to that entry (ordering is right:
//      no shorter, earlier pattern swallows a more specific variant).
//   2. Every entry has both assets in public/exercises.
//
// Run after adding rows:  node scripts/exercise-media/check-library.mjs
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "src/lib/exercise-library.ts"), "utf8");
const row = /\{ slug: "([^"]+)", name: "([^"]+)".*pattern: (\/.*\/i) \}/g;
const entries = [...src.matchAll(row)].map((m) => ({
  slug: m[1],
  name: m[2],
  // Patterns are regex literals copied out of a file we own.
  pattern: new Function(`return ${m[3]}`)(),
}));

let problems = 0;
for (const entry of entries) {
  const hit = entries.find((candidate) => candidate.pattern.test(entry.name));
  if (!hit || hit.slug !== entry.slug) {
    problems += 1;
    console.error(`MISROUTE  "${entry.name}" resolves to ${hit ? hit.slug : "nothing"}`);
  }
  for (const ext of ["mp4", "webp"]) {
    if (!fs.existsSync(path.join(root, "public/exercises", `${entry.slug}.${ext}`))) {
      problems += 1;
      console.error(`MISSING   public/exercises/${entry.slug}.${ext}`);
    }
  }
}

console.log(`${entries.length} entries, ${problems} problem(s)`);
process.exit(problems === 0 ? 0 : 1);
