/**
 * The two caches a create touches. They are named once so the form that
 * invalidates and the list that reads cannot drift apart — a typo in either
 * would leave a stale list that looks like a failed write.
 */
export const EVENTS_QUERY_KEY = ["events"] as const;
export const MY_EVENTS_QUERY_KEY = ["my-events"] as const;
