import { useEffect } from "react";

/**
 * Escape is the keyboard way out of a dialog. The body is scroll-locked by the
 * backdrop in the shell, so this hook owns only the document-level listener.
 */
export function useDismissOnEscape(onClose: () => void): void {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);
}
