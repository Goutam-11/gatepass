import { useQuery } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { eventsApi } from "../../api/gateway";

/**
 * The two caches a create touches. They are named once so the form that
 * invalidates and the list that reads cannot drift apart — a typo in either
 * would leave a stale list that looks like a failed write.
 */
export const EVENTS_QUERY_KEY = ["events"] as const;
export const MY_EVENTS_QUERY_KEY = ["my-events"] as const;

/** The API caps `pageSize` at 48, so one request is the whole personal list. */
export const MY_EVENTS_PAGE_SIZE = 48;

/**
 * Both halves of the console — the totals above and the table below — observe
 * this one query. Same key, so React Query fetches once, and every write that
 * invalidates the list refreshes the tiles in the same pass.
 */
export function useMyEvents() {
  return useQuery({
    queryKey: MY_EVENTS_QUERY_KEY,
    queryFn: () => eventsApi.mine({ pageSize: MY_EVENTS_PAGE_SIZE }),
  });
}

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
