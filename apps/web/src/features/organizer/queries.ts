import type { QueryClient } from "@tanstack/react-query";

/**
 * The two caches a create touches. They are named once so the form that
 * invalidates and the list that reads cannot drift apart — a typo in either
 * would leave a stale list that looks like a failed write.
 */
export const EVENTS_QUERY_KEY = ["events"] as const;
export const MY_EVENTS_QUERY_KEY = ["my-events"] as const;

/**
 * Every write that changes a row's public face — create, edit, add seats,
 * delete — refreshes both lists through this one call, so no screen can forget
 * one of them and keep serving a stale answer.
 */
export async function invalidateEventLists(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: MY_EVENTS_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: EVENTS_QUERY_KEY }),
  ]);
}
