import type { ReactNode } from "react";
import { CreateEventForm } from "./CreateEventForm";
import { OrganizerEventList } from "./OrganizerEventList";

/**
 * The organizer console (PLAN §7.4): a header action that jumps to the create
 * form, the form itself, and the caller's events as the console table. The
 * table's edit/add-seats/delete dialogs sit inside the list.
 */
export function OrganizerConsole() {
  return (
    <section className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Organizer</h1>
        <a
          href="#new-event"
          className="btn border border-line px-3 py-1.5 hover:bg-canvas"
        >
          New event
        </a>
      </header>

      <ConsoleSection id="new-event" title="New event">
        <CreateEventForm />
      </ConsoleSection>

      <ConsoleSection title="Your events">
        <OrganizerEventList />
      </ConsoleSection>
    </section>
  );
}

function ConsoleSection({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id}>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}
