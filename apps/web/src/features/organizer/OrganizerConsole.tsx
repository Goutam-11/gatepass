import { CreateEventForm } from "./CreateEventForm";
import { OrganizerEventList } from "./OrganizerEventList";

/**
 * The organizer console. Phase 7 ships the read-only slice — the create form
 * and the caller's events — while edit, add seats and delete stay in Phase 8
 * (D11 scoping lands with them). ADMIN keeps the same view: it may mutate any
 * event, but this slice needs no distinction.
 */
export function OrganizerConsole() {
  return (
    <section className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Organizer</h1>
      </header>

      <section>
        <h2 className="text-lg font-semibold tracking-tight">New event</h2>
        <CreateEventForm />
      </section>

      <section>
        <h2 className="text-lg font-semibold tracking-tight">Your events</h2>
        <OrganizerEventList />
      </section>
    </section>
  );
}
