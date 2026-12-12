import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { setUnauthorizedHandler } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { SessionMenu } from "./SessionMenu";
import { BookingsIcon, ConsoleIcon, TicketIcon } from "./icons";

type NavItem = {
  to: string;
  label: string;
  icon: typeof TicketIcon;
  end: boolean;
};

const NAV: NavItem[] = [
  { to: "/", label: "Events", icon: TicketIcon, end: true },
  { to: "/bookings", label: "My bookings", icon: BookingsIcon, end: false },
  { to: "/organizer", label: "Organizer", icon: ConsoleIcon, end: false },
];

/**
 * The authenticated shell: a rail on large screens with the wordmark pinned
 * bottom-left, a top bar and a floating bottom nav on phones, one footer band
 * under both. It also owns the client's one 401 reaction — clear the session
 * and go to /login?returnTo=<the page that failed> (D7, §7.5).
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
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* ---------------------------------------------------------------- rail */}
      <aside className="sticky top-0 hidden h-dvh flex-col justify-between border-r border-line bg-[linear-gradient(180deg,#fbf6ec_0%,#f4ecdd_100%)] px-4 pt-7 pb-5 lg:flex">
        <div>
          <p className="eyebrow px-2.5 pb-5">
            Jaipur <span className="text-accent">·</span> IST
          </p>

          <nav aria-label="Main" className="grid gap-0.5">
            <p className="eyebrow px-2.5 pt-1 pb-2">Discover</p>
            {NAV.slice(0, 2).map((item) => (
              <RailLink key={item.to} item={item} role={session?.user.role} />
            ))}

            <p className="eyebrow px-2.5 pt-4 pb-2">Manage</p>
            <RailLink item={NAV[2] as NavItem} role={session?.user.role} />
          </nav>
        </div>

        <div className="grid gap-3.5">
          {session === null ? (
            <div className="grid gap-2">
              <Link to="/login" className="btn btn-ghost w-full">
                Sign in
              </Link>
              <Link to="/register" className="btn btn-primary w-full">
                Create account
              </Link>
            </div>
          ) : (
            <SessionMenu />
          )}

          <Link to="/" aria-label="Gatepass home" className="flex items-center gap-2 px-1.5 py-1">
            <TicketMark />
            <span className="wordmark">gatepass</span>
          </Link>
        </div>

        <span
          aria-hidden="true"
          className="quilt-rail absolute top-0 -right-[3px] h-full w-1.5 border-x border-line"
        />
      </aside>

      {/* ------------------------------------------------------------- content */}
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-canvas/90 px-4 backdrop-blur lg:hidden">
          <Link to="/" aria-label="Gatepass home" className="flex items-center gap-2">
            <TicketMark className="size-5 text-teal" />
            <span className="wordmark text-2xl">gatepass</span>
          </Link>

          {session === null ? (
            <Link to="/login" className="btn btn-primary btn-sm">
              Sign in
            </Link>
          ) : (
            <SessionMenu compact />
          )}
        </header>

        <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:py-9 lg:pb-12">
          <Outlet />
        </main>

        <footer className="mt-auto">
          <div aria-hidden="true" className="quilt-strip" />
          <div className="bg-teal text-[#f9f4e8]">
            <div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center gap-x-5 gap-y-1 px-4 py-4 text-xs sm:px-6 lg:px-10">
              <span className="wordmark text-xl">gatepass</span>
              <span className="opacity-80">Gatepass · Jaipur · all times IST</span>
              <span className="ml-auto opacity-60">₹ INR · prices include all fees</span>
            </div>
          </div>
        </footer>
      </div>

      {/* -------------------------------------------------------- floating nav */}
      <nav
        aria-label="Main"
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-40 flex -translate-x-1/2 gap-0.5 rounded-full border border-line/90 bg-surface/90 p-1.5 shadow-[0_18px_34px_-18px_rgb(22_33_31/0.5)] backdrop-blur-xl lg:hidden"
      >
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `grid min-h-[52px] min-w-[74px] justify-items-center gap-0.5 rounded-full px-3 py-1.5 text-[0.6875rem] transition-colors duration-200 ${
                isActive ? "bg-ink text-canvas" : "text-ink-2 hover:bg-surface-2"
              }`
            }
          >
            <Icon className="size-[19px]" />
            <span>{label === "My bookings" ? "Bookings" : label === "Organizer" ? "Console" : label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function RailLink({ item, role }: { item: NavItem; role?: string | undefined }) {
  const { to, label, icon: Icon, end } = item;

  // Active styling lives in `.rail-link[aria-current="page"]`; NavLink owns the
  // attribute, so the CSS and the router cannot disagree.
  return (
    <NavLink to={to} end={end} className="rail-link">
      <Icon className="size-[18px] shrink-0" />
      <span className="flex-1">{label}</span>
      {label === "Organizer" && role === "ORGANIZER" ? (
        <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[0.5625rem] font-bold tracking-[0.1em] text-ink">
          ORG
        </span>
      ) : null}
    </NavLink>
  );
}

function TicketMark({ className = "size-6 text-teal" }: { className?: string }) {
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
      <path d="M18 6v3M18 13v2M18 19v3" strokeDasharray="1.5 2.5" strokeWidth={1.3} />
    </svg>
  );
}
