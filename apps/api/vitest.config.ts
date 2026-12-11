import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Integration specs share one Neon branch, so they must not interleave.
    fileParallelism: false,
  },
});
