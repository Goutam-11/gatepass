import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

export type FieldProps = {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
};

type ControlA11y = {
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

/**
 * One label/hint/error/control stack. The create form and the edit dialog ask
 * the same questions, so a field error lands in the same place in both — and
 * the control is wired to that error (`aria-describedby`, `aria-invalid`) in
 * one place, so no form can forget half of it.
 */
export function Field({ id, label, hint, error, children }: FieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint !== undefined ? hintId : null, error !== undefined ? errorId : null]
    .filter((value): value is string => value !== null)
    .join(" ");

  const control =
    isValidElement(children) && describedBy.length > 0
      ? cloneElement(children as ReactElement<ControlA11y>, {
          "aria-describedby": describedBy,
          ...(error !== undefined ? { "aria-invalid": true } : {}),
        })
      : children;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[0.8125rem] font-medium text-ink-2">
        {label}
      </label>

      {control}

      {hint !== undefined && (
        <p id={hintId} className="mt-1.5 text-[0.75rem] text-muted">
          {hint}
        </p>
      )}

      {error !== undefined && (
        <p id={errorId} className="mt-1.5 text-[0.75rem] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
