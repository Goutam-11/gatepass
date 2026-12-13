import { describe, expect, it } from "vitest";
import type { PrismaHandle } from "../../src/db/client.js";
import { pruneRateLimitWindows } from "../../src/lib/rateLimitPrune.js";

const CUTOFF = new Date("2026-12-12T03:17:00.000Z");

type Call = { sql: string; params: unknown[] };

/** Captures the statement text and its bound parameters, as the SQL is the contract. */
function prismaDeleting(rows: number): { prisma: PrismaHandle; calls: Call[] } {
  const calls: Call[] = [];

  const prisma = {
    $executeRaw: (strings: TemplateStringsArray, ...params: unknown[]) => {
      calls.push({ sql: strings.join("$?"), params });
      return Promise.resolve(rows);
    },
    // The HTTP adapter cannot open an interactive transaction: reaching for one
    // would be a design failure, so it throws here.
    $transaction: () => {
      throw new Error("the HTTP adapter cannot open an interactive transaction");
    },
  } as unknown as PrismaHandle;

  return { prisma, calls };
}

describe("pruneRateLimitWindows", () => {
  it("deletes from one table in exactly one statement", async () => {
    const { prisma, calls } = prismaDeleting(0);

    await pruneRateLimitWindows(prisma, CUTOFF);

    expect(calls).toHaveLength(1);
    // Every table the statement names. A prune that touched `users` or `events`
    // as well would be a different, far more dangerous job.
    expect(calls[0]?.sql.match(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_"]+)/gi)).toEqual([
      "FROM rate_limit_windows",
    ]);
  });

  it("prunes on window_start, with the cutoff bound as a parameter", async () => {
    const { prisma, calls } = prismaDeleting(3);

    await pruneRateLimitWindows(prisma, CUTOFF);

    const sql = calls[0]?.sql ?? "";
    expect(sql).toMatch(/DELETE\s+FROM\s+rate_limit_windows/i);
    expect(sql).toMatch(/window_start\s*<\s*\$\?/i);
    // Bound, not interpolated: a date pasted into the statement text is how a
    // cutoff becomes an injection point or a formatting bug.
    expect(sql).not.toContain(CUTOFF.toISOString());
    expect(calls[0]?.params).toEqual([CUTOFF]);
  });

  it("returns the number of rows the statement deleted", async () => {
    const { prisma } = prismaDeleting(42);

    await expect(pruneRateLimitWindows(prisma, CUTOFF)).resolves.toBe(42);
  });
});
