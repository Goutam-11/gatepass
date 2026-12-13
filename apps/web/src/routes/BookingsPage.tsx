import { BookingsPage as BookingsScreen } from "../features/bookings/BookingsPage";
import { useDocumentMeta } from "../lib/useDocumentMeta";

/**
 * The route entry point. The page lives with its slice so the tests can render
 * it without a router shell; the router keeps this stable export.
 *
 * The screen needs a session, so it is the one kind of page that should not be
 * indexed: an anonymous crawler would only see the login redirect. The static
 * `index, follow` returns as soon as this route unmounts.
 */
export function BookingsPage() {
  useDocumentMeta({
    title: "My bookings · Gatepass",
    description:
      "Your Gatepass bookings and tickets. Cancel any booking before its event starts.",
    path: "/bookings",
    noindex: true,
  });

  return <BookingsScreen />;
}
