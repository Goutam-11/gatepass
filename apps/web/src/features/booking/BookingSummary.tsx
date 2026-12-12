import { formatINR } from "../../lib/format";

type BookingSummaryProps = {
  pricePaise: number;
  tickets: number;
  seatsAvailable: number;
};

/**
 * The money block: unit price, the live total, and the scarcity line. Paise
 * stay integers until `formatINR` divides once (D14).
 */
export function BookingSummary({ pricePaise, tickets, seatsAvailable }: BookingSummaryProps) {
  return (
    <>
      <p className="mt-2 text-sm text-slate-600">{formatINR(pricePaise)} each</p>

      <p className="mt-5 border-t border-slate-200 pt-4 text-sm font-medium text-slate-900">
        Total {formatINR(pricePaise * tickets)}
      </p>
      <p className="mt-1 text-sm text-slate-600">{seatsAvailable} seats left</p>
    </>
  );
}
