import type { EventDto } from "../../api/types";
import { formatINR } from "../../lib/format";
import { useMyEvents } from "./queries";

/** Seat counts read as numbers on a page: `1,740`, not `1740`. */
const amount = new Intl.NumberFormat("en-IN");

/**
 * The mean of the prices the page carries, rounded to whole paise (D14 keeps
 * every amount an integer). `null` means "no events to average".
 */
export function meanPricePaise(events: readonly EventDto[]): number | null {
  if (events.length === 0) {
    return null;
  }

  const total = events.reduce((sum, event) => sum + event.pricePaise, 0);
  // Whole rupees: a mean that lands on paise reads like a receipt, not a
  // dashboard stat. Rounding to the nearest rupee keeps the number honest.
  return Math.round(total / events.length / 100) * 100;
}

export type OrganizerSummaryProps = {
  /**
   * An admin's page is the whole platform, so the captions must not read as
   * "the events you run". The arithmetic is identical either way.
   */
  admin?: boolean;
};

/**
 * Frame 04's summary strip. Every number is arithmetic over the same
 * `GET /api/events/mine` page the table renders — count, `seatsTotal` sum,
 * `seatsAvailable` sum and the mean `pricePaise`. The console is not told
 * about bookings or revenue, so it does not claim any: four tiles, four facts.
 * Only the seats caption changes for an admin; the rest never named an owner.
 */
export function OrganizerSummary({ admin = false }: OrganizerSummaryProps) {
  const query = useMyEvents();
  const events = query.data?.data ?? [];
  const loaded = query.isSuccess;
  const hasEvents = loaded && events.length > 0;

  const seatsOffered = events.reduce((sum, event) => sum + event.seatsTotal, 0);
  const seatsLeft = events.reduce((sum, event) => sum + event.seatsAvailable, 0);
  const soldOut = events.filter((event) => event.seatsAvailable === 0).length;
  const average = meanPricePaise(events);

  return (
    <div className="stat-row">
      <div className="stat">
        <p className="eyebrow">Events</p>
        <strong>{loaded ? amount.format(events.length) : "—"}</strong>
        {hasEvents && <span>all published</span>}
      </div>

      <div className="stat">
        <p className="eyebrow">Seats offered</p>
        <strong>{loaded ? amount.format(seatsOffered) : "—"}</strong>
        {hasEvents && <span>{admin ? "across all organizers" : "across every event"}</span>}
      </div>

      <div className="stat">
        <p className="eyebrow">Seats left</p>
        <strong>{loaded ? amount.format(seatsLeft) : "—"}</strong>
        {hasEvents && (
          <span className={soldOut > 0 ? "stat-warn" : undefined}>
            {soldOut > 0 ? `${amount.format(soldOut)} sold out` : "none sold out"}
          </span>
        )}
      </div>

      <div className="stat">
        <p className="eyebrow">Average price</p>
        <strong>{average === null ? "—" : formatINR(average)}</strong>
        {average !== null && <span>mean ticket price</span>}
      </div>
    </div>
  );
}
