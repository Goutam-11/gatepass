import { useEffect } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { setUnauthorizedHandler } from "../api/client";
import { useAuth } from "../auth/AuthContext";

/**
 * The authenticated shell: brand, the two destinations this phase ships, and a
 * session control. It also owns the client's one 401 reaction — clear the
 * session and go to /login?returnTo=<the page that failed> (D7, §7.5).
 */
export function AppLayout() {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOut();
      navigate(`/login?returnTo=${encodeURIComponent(returnTo)}`, { replace: true });
    });

    return () => setUnauthorizedHandler(null);
  }, [navigate, returnTo, signOut]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-6 px-4">
          <Link to="/" className="text-lg font-semibold tracking-tight text-ink">
            gatepass<span className="text-accent">.</span>
          </Link>

          <nav className="ml-auto flex items-center gap-4 text-sm">
            <Link to="/bookings" className="text-muted transition-colors hover:text-ink">
              My bookings
            </Link>
            <Link to="/organizer" className="text-muted transition-colors hover:text-ink">
              Organizer
            </Link>

            {session === null ? (
              <>
                <Link to="/login" className="text-ink">
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="btn bg-ink px-3 py-1.5 text-white hover:bg-ink/85"
                >
                  Create account
                </Link>
              </>
            ) : (
              <>
                <span className="hidden text-muted sm:inline" title={session.user.email}>
                  {session.user.email}
                </span>
                <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
                  {session.user.role.toLowerCase()}
                </span>
                <button
                  type="button"
                  onClick={signOut}
                  className="btn px-2 py-1 text-muted hover:text-ink"
                >
                  Sign out
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 text-xs text-muted">
          Gatepass · Jaipur · all times IST
        </div>
      </footer>
    </div>
  );
}
