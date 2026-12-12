import { MinusIcon, PlusIcon } from "../../components/icons";

type TicketStepperProps = {
  value: number;
  /** min(10, seatsAvailable): the plus button disables here. */
  max: number;
  onChange: (tickets: number) => void;
};

/**
 * The stepper owns its own bounds so the parent cannot drift from the
 * `1 ≤ tickets ≤ min(10, seatsAvailable)` rule; the buttons carry the
 * clamping, not just the `disabled` attributes. Both controls are 44px tap
 * targets; the count is the one number the dialog is actually about.
 */
export function TicketStepper({ value, max, onChange }: TicketStepperProps) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Decrease tickets"
        onClick={() => {
          onChange(Math.max(1, value - 1));
        }}
        disabled={value <= 1}
        className="btn btn-ghost size-11 px-0 disabled:opacity-40"
      >
        <MinusIcon className="size-4" />
      </button>

      <output
        role="status"
        aria-live="polite"
        className="min-w-8 text-center font-display text-[1.375rem] leading-none font-semibold tracking-[-0.02em] tabular"
      >
        {value}
      </output>

      <button
        type="button"
        aria-label="Increase tickets"
        onClick={() => {
          onChange(Math.min(max, value + 1));
        }}
        disabled={value >= max}
        className="btn btn-ghost size-11 px-0 disabled:opacity-40"
      >
        <PlusIcon className="size-4" />
      </button>
    </div>
  );
}
