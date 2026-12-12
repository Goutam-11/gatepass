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
    <section className="mx-auto max-w-lg">
      <div className="card overflow-hidden">
        <div aria-hidden="true" className="quilt-strip" />

        <div className="flex flex-col items-center gap-3 px-7 py-12 text-center">
          <p className="eyebrow">One-way switch</p>
          <h1 className="display-lg">Become an organizer</h1>
          <p className="max-w-sm text-[0.875rem] leading-relaxed text-muted">
            Publish your own events on Gatepass.
          </p>

          {error !== null && (
            <p
              role="alert"
              className="mt-1 w-full rounded-[var(--radius-control)] bg-danger-soft px-3 py-2 text-[0.8125rem] text-danger"
            >
              {error}
            </p>
          )}

          <button
            type="button"
            className="btn btn-primary mt-3 min-h-[2.75rem] px-6"
            disabled={pending}
            onClick={() => void promote()}
          >
            {pending ? "Becoming an organizer…" : "Become an organizer"}
          </button>

          <p className="mt-1 max-w-xs text-[0.75rem] leading-relaxed text-muted">
            Your account keeps its bookings. The role cannot be switched back.
          </p>
        </div>
      </div>
    </section>
  );
}
