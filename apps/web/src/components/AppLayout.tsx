import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { setUnauthorizedHandler } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { MobileMenu, SocialIcon } from "./MobileMenu";
import { SessionMenu } from "./SessionMenu";

/**
 * The authenticated shell. A sticky top bar carries the city, a centred pill
 * with the wordmark and the three destinations, and the session; under 1024px
 * it collapses to the wordmark and a Menu button that opens the full-page
 * MobileMenu. The page ends in the box-office footer. There is no rail and no
 * floating bottom nav any more.
 *
 * It also owns the client's one 401 reaction — clear the session and go to
 * /login?returnTo=<the page that failed> (D7, §7.5).
 */
export function AppLayout() {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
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
      <header className="topbar">
        {/* ----------------------------------------------------- wide bar */}
        <div className="topbar-inner hidden lg:grid">
          <p className="status-chip">
            <span className="pulse-dot" aria-hidden="true" />
            Jaipur · all times IST
          </p>

          <nav aria-label="Main" className="nav-pill">
            <Link to="/" className="brand" aria-label="Gatepass home">
              <TicketMark className="brand-mark" />
              <span className="wordmark">gatepass</span>
            </Link>
            <span className="nav-divider" aria-hidden="true" />
            <div className="nav-links">
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end}>
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>

          <div className="account-slot">
            {session === null ? (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm">
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Create account
                </Link>
              </>
            ) : (
              <div className="account-chip">
                <SessionMenu compact />
              </div>

            )}
          </div>
        </div>

        {/* ---------------------------------------------------- phone bar */}
        <div className="topbar-mobile flex items-center justify-between lg:hidden">
          <Link to="/" aria-label="Gatepass home" className="brand">
            <TicketMark className="brand-mark" />
            <span className="wordmark">gatepass</span>
          </Link>

          <button
            ref={menuButtonRef}
            type="button"
            className="menu-btn"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? "mobile-menu" : undefined}
            onClick={() => setMenuOpen(true)}
          >
            <span className="burger" aria-hidden="true">
              <i />
              <i />
            </span>
            Menu
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 pb-16 sm:px-6 lg:px-10">
        <Outlet />
      </main>

      <SiteFooter />

      <MobileMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        triggerRef={menuButtonRef}
      />
    </div>
  );
}

const NAV = [
  { to: "/", label: "Events", end: true },
  { to: "/bookings", label: "My bookings", end: false },
  { to: "/organizer", label: "Organizer", end: false },
] as const;

/**
 * The footer finishes the page the way the prototype does: a quilt strip, the
 * teal block (brand, address, socials, three link columns, a decorative
 * newsletter), the legal row with payment marks, and a darker band.
 *
 * Only routes that exist are links. Categories, about pages and legal pages are
 * honest non-links — no `href="#"`, nothing that would 404 — and the newsletter
 * is a decorative form: the button is `type="button"`, `aria-disabled`, and the
 * form can never submit.
 */
function SiteFooter() {
  return (
    <footer className="site-foot">
      <div aria-hidden="true" className="quilt-strip" />

      <div className="foot-main">
        <div className="foot-inner foot-grid">
          <div className="foot-brand">
            <Link to="/" aria-label="Gatepass home" className="brand">
              <TicketMark className="brand-mark" />
              <span className="wordmark">gatepass</span>
            </Link>

            <p className="foot-blurb">
              Event ticketing for Jaipur. Seats are held the moment you confirm, released the
              moment you cancel. Every price is INR, all fees in.
            </p>

            <address className="foot-address">
              Jawahar Lal Nehru Marg
              <br />
              Jaipur, Rajasthan 302017
              <br />
              <a href="mailto:hello@gatepass.in">hello@gatepass.in</a>
              <br />
              <a href="tel:+911412200000">+91 141 220 0000</a>
            </address>

            <div className="socials" aria-hidden="true">
              {SOCIALS.map((name) => (
                <span key={name}>
                  <SocialIcon name={name} />
                </span>
              ))}
            </div>
          </div>

          <nav className="foot-col" aria-labelledby="foot-discover">
            <h2 id="foot-discover" className="foot-col-title">
              Discover
            </h2>
            <Link to="/">All events</Link>
            <span>Concerts</span>
            <span>Conferences</span>
            <span>Sports</span>
            <span>Theatre</span>
            <span>Food &amp; other</span>
          </nav>

          <nav className="foot-col" aria-labelledby="foot-account">
            <h2 id="foot-account" className="foot-col-title">
              Your account
            </h2>
            <Link to="/bookings">My bookings</Link>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Create account</Link>
            <Link to="/organizer">Become an organizer</Link>
            <Link to="/organizer">Organizer console</Link>
          </nav>

          <nav className="foot-col" aria-labelledby="foot-gatepass">
            <h2 id="foot-gatepass" className="foot-col-title">
              Gatepass
            </h2>
            <span>About</span>
            <span>How booking works</span>
            <span>Refunds &amp; cancellations</span>
            <a href="mailto:hello@gatepass.in">Contact</a>
            <span>Press kit</span>
            <span>Careers</span>
          </nav>

          <div className="foot-news">
            <h2 className="foot-col-title">Jaipur, weekly</h2>
            <p>Six events, one email, Thursday morning. No resale spam.</p>
            <form className="news-form" onSubmit={(event) => event.preventDefault()}>
              <label className="sr-only" htmlFor="footer-newsletter-email">
                Email address
              </label>
              <input
                id="footer-newsletter-email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
              />
              <button type="button" aria-disabled="true" className="btn btn-primary btn-sm">
                Sign up
              </button>
            </form>
            <p className="foot-small">By signing up you agree to the privacy note below.</p>
          </div>
        </div>
      </div>

      <div className="foot-legal">
        <div className="foot-inner foot-legal-row">
          <p>© 2027 Gatepass Studios · All rights reserved</p>
          <p className="foot-legal-links">
            <span>Privacy</span>
            <span>Terms</span>
            <span>Cancellation policy</span>
            <span>Accessibility</span>
          </p>
          <p className="foot-pay">
            <span>UPI</span>
            <span>VISA</span>
            <span>Mastercard</span>
            <span>RuPay</span>
          </p>
        </div>
      </div>

      <div className="foot-band">
        <div className="foot-inner foot-band-row">
          <span>Made in Jaipur</span>
          <span>₹ INR · prices include all fees</span>
          <span>All times IST (UTC+5:30)</span>
        </div>
      </div>
    </footer>
  );
}

const SOCIALS = ["instagram", "x", "linkedin", "dribbble"] as const;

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
