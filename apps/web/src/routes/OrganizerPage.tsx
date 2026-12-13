import { useAuth } from "../auth/AuthContext";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import { BecomeOrganizer } from "../features/organizer/BecomeOrganizer";
import { OrganizerConsole } from "../features/organizer/OrganizerConsole";
import { canPublish } from "../features/organizer/roles";

/**
 * `/organizer` (PLAN §7.4). `RequireAuth` has already sent anonymous visitors
 * to the login page, so the only decision left is whether this account may
 * publish: USER sees the D10 promotion, ORGANIZER and ADMIN see the console.
 */
export function OrganizerPage() {
  const { session } = useAuth();

  // Session-only screen: never indexed, and never left noindex behind.
  useDocumentMeta({
    title: "Organizer console · Gatepass",
    description:
      "Publish events, edit details, add seats and see what is on sale.",
    path: "/organizer",
    noindex: true,
  });

  if (session === null) {
    return null;
  }

  return canPublish(session.user.role) ? <OrganizerConsole /> : <BecomeOrganizer />;
}
