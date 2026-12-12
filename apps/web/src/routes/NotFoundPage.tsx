import { Link } from "react-router";

/**
 * A 404 is a torn pass: the same ticket silhouette as the event cards, cut at
 * its tear line, with the code stamped in display type and one way back. It
 * lives outside the shell, so it carries its own wordmark and bottom band.
 */
export function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="mx-auto flex w-full max-w-[1180px] items-center justify-between px-4 py-5 sm:px-6 lg:px-10">
        <Link to="/" aria-label="Gatepass home" className="brand">
          <TicketMark />
          <span className="wordmark">gatepass</span>
        </Link>
        <Link to="/" className="btn btn-ghost btn-sm">
          Browse events
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <div className="ticket ticket-static not-found-ticket">
          <p className="eyebrow">Error 404</p>
          <p className="not-found-code" aria-hidden="true">
            404
          </p>
          <h1 className="display-lg mt-1">This page does not exist.</h1>
          <p className="mt-2 text-sm text-muted">
            The pass you followed has been torn. The events are still where you left them.
          </p>
          <Link to="/" className="btn btn-primary mt-6">
            Back to events
          </Link>
          <div className="perf-line" aria-hidden="true" />
        </div>
      </main>

      <div aria-hidden="true" className="quilt-strip" />

      <div className="foot-band">
        <div className="foot-inner foot-band-row">
          <span>Gatepass · Jaipur</span>
          <span>₹ INR · prices include all fees</span>
          <span>All times IST (UTC+5:30)</span>
        </div>
      </div>
    </div>
  );
}

function TicketMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h17A2.5 2.5 0 0 1 25 8.5v2a2 2 0 0 0 0 7v2a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 3 19.5v-2a2 2 0 0 0 0-7Z" />
      <path className="mark-perf" d="M18 6v3M18 13v2M18 19v3" />
    </svg>
  );
}
