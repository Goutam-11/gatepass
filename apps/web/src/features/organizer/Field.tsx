import type { ReactNode } from "react";

export type FieldProps = {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
};

/**
 * One label/hint/error/control stack. The create form and the edit dialog ask
 * the same questions, so a field error lands in the same place in both.
 */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint !== undefined && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error !== undefined && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
