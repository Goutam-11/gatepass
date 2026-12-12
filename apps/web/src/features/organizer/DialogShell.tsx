import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { useDismissOnEscape } from "../../lib/useDialogDismiss";

export type DialogShellProps = {
  /** The dialog's heading; it is also the accessible name (aria-labelledby). */
  title: string;
  /** The control to focus on open; the panel itself when absent. */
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
 * One dialog frame for the console actions: the backdrop, the panel, the
 * heading that names it and the initial focus. The form inside owns its fields
 * and its submit; this owns only what every dialog needs to be a dialog.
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

  // The page behind the dialog must not scroll under it. Restore whatever the
  // document had before, so a nested mount can never strand the lock.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const target = initialFocusRef?.current ?? dialogRef.current;
    target?.focus();
  }, [initialFocusRef]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4"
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
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl outline-none"
      >
        <header className="flex items-start justify-between gap-4">
          <h2
            id={headingId}
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            {title}
          </h2>

          <button
            type="button"
            aria-label="Close"
            onClick={requestClose}
            disabled={busy}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </header>

        {children}
      </div>
    </div>
  );
}
