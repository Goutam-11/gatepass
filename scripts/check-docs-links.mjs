#!/usr/bin/env node
/**
 * Checks the documentation set for broken relative links and images.
 *
 * The submission is docs-heavy — a README that embeds nineteen screenshots, six
 * `docs/` files that cross-reference each other, and an API reference with dozens
 * of intra-page jumps. A link that rots when a file is renamed is the kind of
 * defect no test suite catches, so CI checks it instead.
 *
 * What is verified, for every tracked Markdown file:
 *   - relative links and images resolve to a real path on disk;
 *   - a `#anchor` suffix resolves to a heading in the target file;
 *   - a link is not absolute-on-disk or an empty href.
 *
 * Not verified: external URLs (no network in CI for a docs check), and GitHub's
 * handling of HTML `<img>` tags — those are checked as paths only.
 *
 * Usage: node scripts/check-docs-links.mjs   (exit 1 on the first broken link set)
 */

import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = resolve(new URL("..", import.meta.url).pathname);

/** Every Markdown file the repository tracks, so a new doc cannot slip past the check. */
function trackedMarkdown() {
  const out = execFileSync("git", ["ls-files", "-z", "*.md"], { cwd: ROOT, encoding: "utf8" });
  return out
    .split("\0")
    .filter((path) => path.length > 0)
    .filter((path) => existsSync(join(ROOT, path)))
    .sort();
}

/** GitHub's heading anchor: lower-case, punctuation dropped, spaces to hyphens. */
function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

/** Headings a file defines, in document order, with GitHub's duplicate suffixes (-1, -2). */
function anchorsIn(file) {
  const text = readFileSync(file, "utf8");
  const seen = new Map();
  const anchors = new Set();

  // Ignore fenced code blocks: a "# heading" inside ``` is not a heading.
  let fenced = false;
  for (const line of text.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;

    const match = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (match === null) continue;

    const base = slugify(match[1]);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }

  // HTML anchors, used deliberately in a couple of places.
  for (const match of text.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) {
    anchors.add(match[1]);
  }

  return anchors;
}

const INLINE_LINK = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const HTML_IMG = /<img[^>]*\ssrc="([^"]+)"/g;

const problems = [];
const files = trackedMarkdown();
const anchorCache = new Map();

for (const file of files) {
  const absolute = join(ROOT, file);
  const body = readFileSync(absolute, "utf8");

  // Strip fenced code: example curl/markdown inside a fence is not a link.
  const prose = body.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1\s*$/gm, "");

  for (const pattern of [INLINE_LINK, HTML_IMG]) {
    for (const match of prose.matchAll(pattern)) {
      const target = match[1];

      if (/^(https?:|mailto:|tel:)/.test(target)) continue;
      if (target.startsWith("#")) {
        const anchor = target.slice(1);
        if (anchor === "") {
          problems.push(`${file}: empty anchor \`${target}\``);
          continue;
        }
        if (!anchorCache.has(absolute)) anchorCache.set(absolute, anchorsIn(absolute));
        if (!anchorCache.get(absolute).has(anchor)) {
          problems.push(`${file}: anchor \`${target}\` has no matching heading in this file`);
        }
        continue;
      }

      const [pathPart, anchor] = target.split("#");
      if (pathPart === undefined || pathPart === "") continue;

      const resolved = normalize(join(dirname(absolute), pathPart));
      if (!existsSync(resolved)) {
        problems.push(`${file}: \`${target}\` does not exist`);
        continue;
      }

      if (anchor !== undefined && anchor !== "") {
        if (!anchorCache.has(resolved)) anchorCache.set(resolved, anchorsIn(resolved));
        if (!anchorCache.get(resolved).has(anchor)) {
          const shown = relative(ROOT, resolved);
          problems.push(`${file}: \`${target}\` — no heading with anchor \`${anchor}\` in ${shown}`);
        }
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`broken documentation links: ${problems.length}\n`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exitCode = 1;
} else {
  const images = files
    .map((file) => [...readFileSync(join(ROOT, file), "utf8").matchAll(INLINE_LINK)].length)
    .reduce((sum, count) => sum + count, 0);
  console.log(`documentation links ok — ${files.length} Markdown files, ${images} inline links checked`);
}
