import { useEffect, useId, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { ChevronDownIcon, SignOutIcon } from "./icons";

/**
 * §7.1's avatar menu: the raw email in the header reads like a debug build, so
 * the session lives behind a button. It is a menu, not a dropdown — Escape and
 * a click outside close it, and focus goes back to the trigger on Escape.
 */
export function SessionMenu({ compact = false }: { compact?: boolean }) {
  const { session, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: MouseEvent): void {
      if (wrapperRef.current !== null && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (session === null) {
    return null;
  }

  const name = nameOf(session.user.email);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        className={
          compact
            ? "flex size-9 items-center justify-center rounded-full bg-teal text-xs font-semibold tracking-wide text-canvas"
            : "flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface/70 p-2 text-left transition-colors hover:border-line-strong hover:bg-surface"
        }
      >
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-teal text-[0.6875rem] font-semibold tracking-wide text-canvas"
        >
          {initialsOf(session.user.email)}
        </span>

        {compact ? (
          <span className="sr-only">{`Signed in as ${session.user.email}. Open account menu`}</span>
        ) : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] font-semibold text-ink">{name}</span>
              <span className="block truncate text-[0.6875rem] text-muted">
                {session.user.email}
              </span>
            </span>
            <ChevronDownIcon
              className={`size-3.5 shrink-0 text-muted transition-transform duration-200 ${
                open ? "rotate-180" : ""
              }`}
            />
          </>
        )}
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          className="absolute bottom-[calc(100%+0.5rem)] left-0 z-50 w-full min-w-56 rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-lift)]"
        >
          <div className="px-2.5 py-2">
            <p className="truncate text-[0.8125rem] font-semibold text-ink">
              {session.user.email}
            </p>
            <p className="mt-0.5 text-[0.6875rem] uppercase tracking-[0.12em] text-muted">
              {session.user.role === "ADMIN" ? "Admin" : session.user.role.toLowerCase()}
            </p>
          </div>

          <div className="my-1 border-t border-line" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              signOut();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.8125rem] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <SignOutIcon className="size-4" />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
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
