import { formatINR } from "../../lib/format";

type BookingSummaryProps = {
  pricePaise: number;
  tickets: number;
  seatsAvailable: number;
};

/**
 * The money block: unit price, then the perforation, then the live total and
 * the scarcity line. Paise stay integers until `formatINR` divides once (D14).
 * The rule is a plain dashed hairline — the notched `.perf` is for a card that
 * clips its own edge, not for the inside of the dialog.
 */
export function BookingSummary({ pricePaise, tickets, seatsAvailable }: BookingSummaryProps) {
  return (
    <>
      <p className="mt-1.5 text-[0.8125rem] text-muted tabular">{formatINR(pricePaise)} each</p>

      <p className="mt-5 border-t border-dashed border-line pt-4 font-display text-[1.625rem] leading-none font-semibold tracking-[-0.032em] tabular">
        Total {formatINR(pricePaise * tickets)}
      </p>
      <p className="mt-1.5 text-[0.8125rem] text-muted tabular">{seatsAvailable} seats left</p>
    </>
  );
}
