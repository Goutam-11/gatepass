import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";

export type DialogShellProps = {
  /** The dialog's heading; it is also the accessible name (aria-labelledby). */
  title: string;
  /** The control to focus on open; the panel itself when absent. */
  initialFocusRef?: RefObject<HTMLElement | null> | undefined;
  onClose: () => void;
  children: ReactNode;
};

/**
 * One dialog frame for the console actions: the backdrop, the panel, the
 * heading that names it and the initial focus. The form inside owns its fields
 * and its submit; this owns only what every dialog needs to be a dialog.
 */
export function DialogShell({ title, initialFocusRef, onClose, children }: DialogShellProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = initialFocusRef?.current ?? dialogRef.current;
    target?.focus();
  }, [initialFocusRef]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl outline-none"
      >
        <h2
          id={headingId}
          className="text-lg font-semibold tracking-tight text-slate-900"
        >
          {title}
        </h2>

        {children}
      </div>
    </div>
  );
}
