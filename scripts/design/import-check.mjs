// scripts/design/import-check.mjs
/**
 * ── DOES EVERY NAMED IMPORT ACTUALLY EXIST? ─────────────────────────
 * Walks every `@/`-prefixed named import in src/ and checks the target
 * module exports that name. It is not a type checker and makes no
 * claim to be — it catches exactly one class of mistake, and that
 * class has cost this repository four separate build failures:
 * importing something that was renamed, moved, or never existed.
 *
 * WHY IT EXISTS AT ALL. `tsc --noEmit` and `next build` are both too
 * slow to run on the development machine's network mount, so the
 * feedback loop is a deploy away. This runs in under a second and
 * finds the commonest half of what tsc would have found.
 *
 *   node scripts/design/import-check.mjs
 *
 * Exits non-zero on the first unresolved name, so it can gate a
 * commit.
 */

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const ROOT = "src";
const EXTS = [".ts", ".tsx"];

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (EXTS.some((ext) => path.endsWith(ext))) out.push(path);
  }
  return out;
}

/** `@/lib/foo` → the file on disk, trying index files too. */
function resolve(spec) {
  const base = join(ROOT, spec.slice(2));
  for (const candidate of [
    ...EXTS.map((ext) => base + ext),
    ...EXTS.map((ext) => join(base, "index" + ext)),
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Every name a module exports.
 *
 * Deliberately generous: `export *` and any re-export make the module
 * answer "yes" to everything, because following them properly means
 * building a module graph and the point of this script is that it is
 * cheap. A false negative here just means tsc finds it instead.
 */
function exportsOf(file) {
  const source = readFileSync(file, "utf8");
  const names = new Set();
  let permissive = false;

  // export * from "..."
  if (/export\s+\*\s+from/.test(source)) permissive = true;

  // export { a, b as c } from "..."  /  export { a, b }  /  export type { a }
  //
  // The `type` keyword is optional and was missed by the first
  // version of this regex, which reported every re-exported type in
  // the repository as unresolved — nine false failures, which is how
  // a checker teaches people to ignore it.
  for (const match of source.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const part of match[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name.replace(/^type\s+/, ""));
    }
  }

  // export const/let/function/class/async function/interface/type/enum
  for (const match of source.matchAll(
    /export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|interface|type|enum)\s+([A-Za-z0-9_$]+)/g,
  )) {
    names.add(match[1]);
  }

  return { names, permissive };
}

const cache = new Map();
function exportsCached(file) {
  if (!cache.has(file)) cache.set(file, exportsOf(file));
  return cache.get(file);
}

let failures = 0;

for (const file of walk(ROOT)) {
  const source = readFileSync(file, "utf8");

  for (const match of source.matchAll(
    /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["'](@\/[^"']+)["']/g,
  )) {
    const target = resolve(match[2]);
    if (!target) {
      console.error(`${file}: cannot resolve module ${match[2]}`);
      failures += 1;
      continue;
    }

    const { names, permissive } = exportsCached(target);
    if (permissive) continue;

    for (const part of match[1].split(",")) {
      const name = part
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)[0]
        .trim();
      if (!name) continue;
      if (!names.has(name)) {
        console.error(`${file}: "${name}" is not exported by ${match[2]}`);
        failures += 1;
      }
    }
  }
}

if (failures > 0) {
  console.error(`\nimport-check: ${failures} unresolved import(s)`);
  process.exit(1);
}
console.log("import-check: OK");
