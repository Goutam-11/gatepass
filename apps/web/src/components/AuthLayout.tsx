import { Link, Outlet } from "react-router";

/** A quiet centred card for login and register, outside the app shell. */
export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4">
        <Link to="/" className="text-lg font-semibold tracking-tight text-ink">
          gatepass<span className="text-accent">.</span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
