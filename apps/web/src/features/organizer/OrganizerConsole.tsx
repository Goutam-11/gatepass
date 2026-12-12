import type { ReactNode } from "react";
import { PlusIcon } from "../../components/icons";
import { CreateEventForm } from "./CreateEventForm";
import { OrganizerEventList } from "./OrganizerEventList";

/**
 * The organizer console (PLAN §7.4): a header action that jumps to the create
 * form, the form itself, and the caller's events as the console table. The
 * table's edit/add-seats/delete dialogs sit inside the list.
 */
export function OrganizerConsole() {
  return (
    <section>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Manage</p>
          <h1 className="display-lg mt-2">Organizer console</h1>
        </div>

        <a href="#new-event" className="btn btn-primary">
          <PlusIcon className="size-4" />
          New event
        </a>
      </header>

      <div className="mt-7">
        <ConsoleSection id="new-event" title="New event">
          <CreateEventForm />
        </ConsoleSection>
      </div>

      <div className="mt-9">
        <ConsoleSection title="Your events">
          <OrganizerEventList />
        </ConsoleSection>
      </div>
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
    <section id={id} className="scroll-mt-6">
      <h2 className="font-display text-[1.125rem] font-semibold tracking-[-0.02em] text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}
