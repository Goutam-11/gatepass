import { PrismaNeonHttp } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client.js";

export type PrismaHandle = PrismaClient;

/**
 * Workers have no TCP sockets, so the Neon HTTP driver is the only transport.
 * Its consequence is architectural, not cosmetic: the HTTP adapter rejects
 * `startTransaction()` ("Transactions are not supported in HTTP mode"), which is
 * why every inventory mutation is a single CTE statement instead of an
 * interactive transaction (see docs/PLAN.md D13).
 *
 * HTTP mode is also stateless, so a module-scope singleton is safe here — there
 * is no WebSocket pool that must be opened and closed inside one request (the
 * failure mode that makes `PrismaNeon` leak in long-lived isolates).
 */
export function createPrisma(connectionString: string): PrismaHandle {
  const adapter = new PrismaNeonHttp(connectionString, {});
  return new PrismaClient({ adapter });
}
