import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <div className="flex flex-1 items-center justify-center px-5 py-16">
        <div className="w-full max-w-md text-center">
          <p className="font-display text-[5rem] leading-none font-semibold tracking-[-0.05em] text-teal/15">
            404
          </p>
          <h1 className="display-lg mt-1">This page does not exist.</h1>
          <p className="mt-2 text-sm text-muted">
            The pass you followed has been torn. The events are still where you left them.
          </p>
          <Link to="/" className="btn btn-primary mt-6">
            Back to events
          </Link>
        </div>
      </div>
      <div aria-hidden="true" className="quilt-strip" />
    </div>
  );
}
