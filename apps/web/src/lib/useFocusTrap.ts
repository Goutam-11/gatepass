import { useEffect, type RefObject } from "react";

/**
 * A dialog is a keyboard island: focus moves inside on open, Tab wraps at the
 * edges, and closing puts focus back on the control that opened it. Escape
 * stays with `useDismissOnEscape` so a dialog can opt out of one and not the
 * other (a write in flight disables Escape but keeps the trap).
 *
 * Pass `active: false` while the dialog is still mounting, or to release the
 * trap for a nested layer. `initialFocus` overrides the first-focusable
 * default — the delete confirmation opens on "Keep event", not on "Delete".
 */
const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active = true,
  initialFocus?: RefObject<HTMLElement | null> | undefined,
): void {
  useEffect(() => {
    if (!active) {
      return;
    }

    const container = ref.current;
    if (container === null) {
      return;
    }

    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusables = () => Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));

    // A dialog may name the control it opens on (the safe choice in a
    // destructive confirmation); otherwise the first focusable wins.
    const preferred = initialFocus?.current ?? focusables()[0];
    if (preferred !== undefined) {
      preferred.focus();
    } else {
      container.focus();
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key !== "Tab") {
        return;
      }

      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }

      const firstItem = items[0] as HTMLElement;
      const lastItem = items[items.length - 1] as HTMLElement;
      const current = document.activeElement;

      if (event.shiftKey && (current === firstItem || !container?.contains(current))) {
        event.preventDefault();
        lastItem.focus();
        return;
      }

      if (!event.shiftKey && (current === lastItem || !container?.contains(current))) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (opener !== null && opener.isConnected) {
        opener.focus();
      }
    };
  }, [active, initialFocus, ref]);
}
