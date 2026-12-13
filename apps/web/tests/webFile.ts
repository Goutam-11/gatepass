import { existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The spec runner's working directory is `apps/web` under
 * `npm test -w @gatepass/web`, but a bare `vitest --root apps/web` starts at
 * the repository root. Resolve the web package from either one so a static
 * asset spec reads the committed file and never a Vite transform of it.
 */
const webRoot = existsSync(resolve("index.html")) ? process.cwd() : resolve("apps/web");

export function webFile(relativePath: string): string {
  return resolve(webRoot, relativePath);
}

/** A file from the repository root, for design sources like the OG card. */
export function repoFile(relativePath: string): string {
  return resolve(webRoot, "../..", relativePath);
}
