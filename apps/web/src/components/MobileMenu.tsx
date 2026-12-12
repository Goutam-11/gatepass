import { useEffect, useRef, type RefObject } from "react";
import { Link, NavLink } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { useFocusTrap } from "../lib/useFocusTrap";

const NAV = [
  { to: "/", label: "Events", end: true },
  { to: "/bookings", label: "My bookings", end: false },
  { to: "/organizer", label: "Organizer", end: false },
] as const;

export type MobileMenuProps = {
  open: boolean;
  onClose: () => void;
  /** The Menu button, so focus can be handed straight back to it. */
  triggerRef: RefObject<HTMLButtonElement | null>;
};

/**
 * The phone navigation is the whole shell on a small screen, so it behaves like
 * a dialog rather than a drawer: it covers the viewport, the page behind cannot
 * scroll, focus moves in and wraps, Escape and Close both dismiss it, and focus
 * goes back to the Menu button. The trigger owns `aria-expanded`/`aria-controls`
 * (AppLayout); the panel owns the id they point at.
 */
export function MobileMenu({ open, onClose, triggerRef }: MobileMenuProps) {
  const { session, signOut } = useAuth();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // The trap focuses Close on open and wraps Tab; Escape is ours because the
  // menu is dismissible even before the first focus settles.
  useFocusTrap(panelRef, open, closeRef);

  // Latest callback without re-running the lock every render (AppLayout passes
  // an inline arrow).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      return;
    }

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previous;
      // The trap hands focus to whatever was focused when it mounted; the Menu
      // button is what the user pressed, so restore it explicitly.
      triggerRef.current?.focus();
    };
  }, [open, triggerRef]);

  if (!open) {
    return null;
  }

  return (
    <div
      id="mobile-menu"
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Main menu"
      tabIndex={-1}
      className="mobile-menu outline-none"
    >
      <div className="mobile-menu-head">
        <Link to="/" aria-label="Gatepass home" className="brand" onClick={onClose}>
          <TicketMark />
          <span className="wordmark">gatepass</span>
        </Link>

        <button ref={closeRef} type="button" className="menu-btn is-open" onClick={onClose}>
          <span className="burger" aria-hidden="true">
            <i />
            <i />
          </span>
          Close menu
        </button>
      </div>

      <nav aria-label="Main" className="mobile-menu-links">
        {NAV.map((item, index) => (
          <NavLink key={item.to} to={item.to} end={item.end} onClick={onClose}>
            <span className="menu-num" aria-hidden="true">{`0${index + 1}`}</span>
            {item.label}
            {item.label === "Organizer" && session?.user.role === "ORGANIZER" ? (
              <em className="menu-tag">ORG</em>
            ) : null}
          </NavLink>
        ))}
      </nav>

      <div className="mobile-menu-foot">
        {session === null ? (
          <div className="grid gap-2">
            <Link to="/login" className="btn btn-ghost btn-full" onClick={onClose}>
              Sign in
            </Link>
            <Link to="/register" className="btn btn-primary btn-full" onClick={onClose}>
              Create account
            </Link>
          </div>
        ) : (
          <div className="account-block">
            <span className="avatar" aria-hidden="true">
              {initialsOf(session.user.email)}
            </span>
            <span className="account-text">
              <strong>{nameOf(session.user.email)}</strong>
              <small>{session.user.email}</small>
            </span>
            <button
              type="button"
              className="btn btn-ghost ml-auto min-h-11"
              onClick={() => {
                onClose();
                signOut();
              }}
            >
              Sign out
            </button>
          </div>
        )}

        <div className="socials" aria-hidden="true">
          <span>
            <SocialIcon name="instagram" />
          </span>
          <span>
            <SocialIcon name="x" />
          </span>
          <span>
            <SocialIcon name="linkedin" />
          </span>
        </div>

        <p className="mobile-menu-note">Jaipur · all times IST · ₹ INR, all fees in</p>
      </div>
    </div>
  );
}

/** Shared with the footer, which shows the same four marks. */
export function SocialIcon({ name }: { name: "instagram" | "x" | "linkedin" | "dribbble" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === "instagram" ? (
        <>
          <rect x="4" y="4" width="16" height="16" rx="5" />
          <circle cx="12" cy="12" r="3.6" />
          <circle cx="17" cy="7" r="1" fill="currentColor" stroke="none" />
        </>
      ) : null}
      {name === "x" ? <path d="M5 5l14 14M19 5 5 19" /> : null}
      {name === "linkedin" ? (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M8 11v5M8 8v.5M12 16v-3a2 2 0 0 1 4 0v3" />
        </>
      ) : null}
      {name === "dribbble" ? (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M5 9c5 2 9 2 14-1M7 19c2-5 5-8 11-8" />
        </>
      ) : null}
    </svg>
  );
}

function TicketMark() {
  return (
    <svg
      viewBox="0 0 28 28"
      className="brand-mark"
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

function nameOf(email: string): string {
  const local = email.split("@")[0] ?? email;
  const first = local.split(/[._-]/)[0] ?? local;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function initialsOf(email: string): string {
  const local = email.split("@")[0] ?? email;
  const parts = local.split(/[._-]/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0]?.charAt(0) ?? ""}${parts[1]?.charAt(0) ?? ""}`.toUpperCase();
  }

  return local.slice(0, 2).toUpperCase();
}
