import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { CloseIcon } from "./icons";
import { useDismissOnEscape } from "../lib/useDialogDismiss";
import { useFocusTrap } from "../lib/useFocusTrap";

export type DialogShellProps = {
  /** The dialog's heading; it is also the accessible name (aria-labelledby). */
  title: string;
  /** The control to focus on open; the first focusable when absent. */
  initialFocusRef?: RefObject<HTMLElement | null> | undefined;
  onClose: () => void;
  /**
   * A write is in flight. Escape, the backdrop and Close are inert until it
   * settles: hiding a failure the request is about to report (or letting a
   * delete finish behind a closed dialog) is worse than a moment of stillness.
   */
  busy?: boolean;
  children: ReactNode;
};

/**
 * One dialog frame for every destructive action: the scrim, the panel, the
 * heading that names it, the focus trap and the initial focus. The content
 * inside owns its fields and its submit; this owns only what every dialog needs
 * to be a dialog. Shared by the organizer console and My bookings, imported
 * through the console's old path via a re-export.
 */
export function DialogShell({
  title,
  initialFocusRef,
  onClose,
  busy = false,
  children,
}: DialogShellProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  const requestClose = (): void => {
    if (!busy) {
      onClose();
    }
  };

  useDismissOnEscape(requestClose);
  // One focus owner: the trap moves focus in, wraps Tab, and hands focus back to
  // the opener on unmount. A write in flight does not release the keyboard.
  useFocusTrap(dialogRef, true, initialFocusRef);

  // The page behind the dialog must not scroll under it. Restore whatever the
  // document had before, so a nested mount can never strand the lock.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) {
          requestClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="card dialog-in my-auto max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto p-6 outline-none"
      >
        <header className="flex items-start justify-between gap-4">
          <h2
            id={headingId}
            className="font-display text-[1.4375rem] leading-[1.1] font-semibold tracking-[-0.028em] text-ink"
          >
            {title}
          </h2>

          <button
            type="button"
            aria-label="Close"
            onClick={requestClose}
            disabled={busy}
            className="btn btn-quiet -mt-1 -mr-1.5 shrink-0 px-2 disabled:opacity-40"
          >
            <CloseIcon className="size-[18px]" />
          </button>
        </header>

        {children}
      </div>
    </div>
  );
}
