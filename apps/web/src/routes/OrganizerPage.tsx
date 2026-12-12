import { useAuth } from "../auth/AuthContext";
import { BecomeOrganizer } from "../features/organizer/BecomeOrganizer";
import { OrganizerConsole } from "../features/organizer/OrganizerConsole";

/**
 * `/organizer` (PLAN §7.4). `RequireAuth` has already sent anonymous visitors
 * to the login page, so the only decision left is whether this account may
 * publish: USER sees the D10 promotion, ORGANIZER and ADMIN see the console.
 */
export function OrganizerPage() {
  const { session } = useAuth();

  if (session === null) {
    return null;
  }

  const canPublish =
    session.user.role === "ORGANIZER" || session.user.role === "ADMIN";

  return canPublish ? <OrganizerConsole /> : <BecomeOrganizer />;
}
