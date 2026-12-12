import { useState } from "react";
import { useAuth } from "../../auth/AuthContext";

/**
 * D10 made visible: a signed-in USER is offered the one-way promotion instead
 * of the console. The fresh token lands in the session before the context
 * updates, so the page re-renders as an organizer on its own — no reload and,
 * more importantly, no stale USER claim reaching `POST /api/events`.
 */
export function BecomeOrganizer() {
  const { becomeOrganizer } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function promote(): Promise<void> {
    setPending(true);
    setError(null);

    try {
      await becomeOrganizer();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-md rounded-card border border-line bg-surface p-6 text-center shadow-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Become an organizer</h1>
      <p className="mt-2 text-sm text-muted">Publish your own events on Gatepass.</p>

      {error !== null && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}

      <button
        type="button"
        className="btn mt-6 bg-accent px-4 py-2.5 text-surface hover:bg-accent-strong"
        disabled={pending}
        onClick={() => void promote()}
      >
        {pending ? "Becoming an organizer…" : "Become an organizer"}
      </button>
    </section>
  );
}
