import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { eventsApi } from "../../api/gateway";
import { catalogueCities } from "./cities";

/** The catalogue is small; one wide page is enough to know its cities. */
export const CITY_PAGE_SIZE = 48;

/**
 * The city filter's options and the hero's rotation are both the set of cities
 * that actually have events — never a guess, never a gazetteer. A failed read
 * is an empty list, which the hero reads as "no place to name".
 */
export function useEventCities(): string[] {
  const query = useQuery({
    queryKey: ["event-cities"],
    queryFn: () => eventsApi.list({ pageSize: CITY_PAGE_SIZE }),
    staleTime: 5 * 60_000,
  });

  return useMemo(() => catalogueCities(query.data?.data ?? []), [query.data]);
}
