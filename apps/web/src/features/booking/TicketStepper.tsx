type TicketStepperProps = {
  value: number;
  /** min(10, seatsAvailable): the plus button disables here. */
  max: number;
  onChange: (tickets: number) => void;
};

/**
 * The stepper owns its own bounds so the parent cannot drift from the
 * `1 ≤ tickets ≤ min(10, seatsAvailable)` rule; the buttons carry the
 * clamping, not just the `disabled` attributes.
 */
export function TicketStepper({ value, max, onChange }: TicketStepperProps) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label="Decrease tickets"
        onClick={() => {
          onChange(Math.max(1, value - 1));
        }}
        disabled={value <= 1}
        className="h-9 w-9 rounded-full border border-slate-300 text-lg leading-none text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span aria-hidden="true">−</span>
      </button>

      <output
        role="status"
        aria-live="polite"
        className="min-w-8 text-center text-base font-semibold tabular-nums text-slate-900"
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
        className="h-9 w-9 rounded-full border border-slate-300 text-lg leading-none text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
