import type { Role } from "../../api/types";

/**
 * D9's two publishing roles in one named predicate, so the gate reads as the
 * rule rather than a pair of string comparisons and Phase 8's ownership checks
 * have one place to defer to.
 */
export function canPublish(role: Role): boolean {
  return role === "ORGANIZER" || role === "ADMIN";
}
