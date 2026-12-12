import { useAuth } from "../../auth/AuthContext";
import { PlusIcon } from "../../components/icons";
import { CreateEventForm } from "./CreateEventForm";
import { OrganizerEventList } from "./OrganizerEventList";
import { OrganizerSummary } from "./OrganizerSummary";

/**
 * The organizer console (PLAN §7.4, frame 04): what the caller's events add up
 * to, the events themselves as a filterable table, and the create form the
 * header's jump link lands on. The table's edit/add-seats/delete dialogs sit
 * inside the list.
 *
 * An ADMIN's `/mine` is the whole platform, not their own list, so the page
 * says so — the badge and the captions differ; the rows, dialogs and the
 * permission to write are the server's, unchanged.
 */
export function OrganizerConsole() {
  const { session } = useAuth();
  const admin = session?.user.role === "ADMIN";

  return (
    <section className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Manage</p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title">Organizer console</h1>
            {admin && <span className="pill pill-muted">Admin · all events</span>}
          </div>
        </div>

        <a href="#new-event" className="btn btn-primary">
          <PlusIcon className="size-4" />
          New event
        </a>
      </header>

      <OrganizerSummary admin={admin} />

      <OrganizerEventList admin={admin} />

      <CreateEventForm />
    </section>
  );
}
