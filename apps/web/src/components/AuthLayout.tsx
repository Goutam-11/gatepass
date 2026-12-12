import { Link, Outlet } from "react-router";

/**
 * Sign-in and register sit outside the app shell: the teal brand panel on the
 * left carries the quilt motif, the wordmark and the season line; the right is
 * a quiet cream form column. On phones the panel folds away and only the
 * wordmark, a way back to the events and the form remain.
 */
export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <aside className="auth-panel hidden p-12 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "repeating-conic-gradient(from 0deg, #e9558c 0 25%, #b9c7e8 0 50%, #1d4744 0 75%, #c9d98c 0 100%)",
            backgroundSize: "120px 120px",
            maskImage: "radial-gradient(120% 90% at 100% 0%, black 10%, transparent 72%)",
          }}
        />

        <Link
          to="/"
          aria-label="Gatepass home"
          className="brand relative z-10"
        >
          <TicketMark className="brand-mark text-on-teal" />
          <span className="wordmark text-[1.75rem]">gatepass</span>
        </Link>

        <div className="relative z-10 max-w-sm">
          <p className="eyebrow text-on-teal-faint">Jaipur · all times IST</p>
          <h2 className="display-lg mt-3 text-on-teal">
            Six nights out. One pass in your <em className="font-script text-[1.02em] not-italic text-pink">pocket</em>.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-on-teal-dim">
            Synthwave, kathak, the derby and a table full of founders — booked in
            three taps, cancelled without a phone call.
          </p>
        </div>

        <p className="relative z-10 text-[0.6875rem] tracking-[0.14em] text-on-teal-faint uppercase">
          INR ₹ · seats are held the moment you confirm
        </p>
      </aside>

      <main className="flex min-h-dvh flex-col bg-canvas">
        <header className="flex items-center justify-between px-5 py-5 lg:hidden">
          <Link to="/" aria-label="Gatepass home" className="brand">
            <TicketMark className="brand-mark size-5" />
            <span className="wordmark">gatepass</span>
          </Link>
          <Link to="/" className="text-[0.8125rem] text-muted hover:text-ink">
            Browse events
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-14 lg:px-10">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>

        <div aria-hidden="true" className="quilt-strip" />
      </main>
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
