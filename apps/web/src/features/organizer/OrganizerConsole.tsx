import { PlusIcon } from "../../components/icons";
import { CreateEventForm } from "./CreateEventForm";
import { OrganizerEventList } from "./OrganizerEventList";
import { OrganizerSummary } from "./OrganizerSummary";

/**
 * The organizer console (PLAN §7.4, frame 04): what the caller's events add up
 * to, the events themselves as a filterable table, and the create form the
 * header's jump link lands on. The table's edit/add-seats/delete dialogs sit
 * inside the list.
 */
export function OrganizerConsole() {
  return (
    <section className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Manage</p>
          <h1 className="page-title">Organizer console</h1>
        </div>

        <a href="#new-event" className="btn btn-primary">
          <PlusIcon className="size-4" />
          New event
        </a>
      </header>

      <OrganizerSummary />

      <OrganizerEventList />

      <CreateEventForm />
    </section>
  );
}
