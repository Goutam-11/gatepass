import type { PrismaHandle } from "../db/client.js";
import type { EventRepository } from "./types.js";

export function createEventRepository(prisma: PrismaHandle): EventRepository {
  void prisma;
  throw new Error("not implemented");
}
