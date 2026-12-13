import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { webFile } from "./webFile";

/**
 * A PNG is bytes, so this spec reads the bytes: the signature, the IHDR
 * width/height (big-endian at offsets 16 and 20) and the committed size. The
 * card is rendered from `opendesign/og-card/index.html`, which stays in the
 * repository as the source and is re-rendered by the command in docs/SEO.md.
 */
const png = readFileSync(webFile("public/og-image.png"));
const generator = readFileSync(
  resolve(webFile("index.html"), "../../opendesign/og-card/index.html"),
  "utf8",
);

describe("og-image.png — the card every social crawler will show", () => {
  it("is a real PNG, exactly 1200 by 630", () => {
    expect(png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it("stays under the 400 kB budget the head promises", () => {
    expect(statSync(webFile("public/og-image.png")).size).toBeLessThan(400 * 1024);
  });

  it("keeps its generator with the copy in it, so the image has a maintainer", () => {
    expect(generator).toContain("width: 1200px");
    expect(generator).toContain("height: 630px");
    expect(generator).toContain("Nine events");
    expect(generator).toContain("pink city");
  });
});
