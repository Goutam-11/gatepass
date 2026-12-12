import { CATEGORY_LABELS, type BookingWithEvent } from "../../api/types";
import { BookingArtwork } from "./BookingArtwork";
import {
  bookingsByDay,
  bookingsInMonth,
  buildMonthGrid,
  categoriesIn,
  chipName,
  clockOf,
  dotClass,
  longDayLabel,
  MAX_CHIPS_PER_DAY,
  monthLabel,
  todayKey,
  WEEKDAYS,
  type CalendarCell,
  type Month,
} from "./calendar";

export type CalendarMonthProps = {
  month: Month;
  /** Already filtered to the booking's status; one chip per booking. */
  bookings: BookingWithEvent[];
  selectedId: string | null;
  onSelect(bookingId: string): void;
  /** The `+N more` line folds the day into List mode, where nothing is hidden. */
  onShowAll(): void;
};

/**
 * The month grid: a Monday-first weekday header, one cell per day (the
 * neighbouring months' days muted), today ringed, and a chip per booking on the
 * IST day its event starts. The chips are the only interactive content; the day
 * numbers are decoration for the eye, so the accessible names carry the full
 * date instead of relying on a grid the reader has to reconstruct.
 */
export function CalendarMonth({
  month,
  bookings,
  selectedId,
  onSelect,
  onShowAll,
}: CalendarMonthProps) {
  const cells = buildMonthGrid(month, todayKey());
  const byDay = bookingsByDay(bookings);
  // The legend explains the chips on screen, so it names only their categories.
  const categories = categoriesIn(bookingsInMonth(bookings, month));

  return (
    <section className="cal" aria-label={`Bookings calendar, ${monthLabel(month)}`}>
      <div className="cal-head" data-testid="calendar-weekdays" aria-hidden="true">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>

      <div className="cal-grid">
        {cells.map((cell) => {
          const chips = byDay.get(cell.key) ?? [];
          const visible = chips.slice(0, MAX_CHIPS_PER_DAY);
          const hidden = chips.length - visible.length;
          const firstVisible = visible[0];

          return (
            <div
              key={cell.key}
              data-testid="calendar-cell"
              data-day={cell.key}
              className={cellClass(cell)}
            >
              <span className="cal-date" aria-hidden="true">
                {cell.day}
              </span>

              {visible.map((booking) => (
                <BookingChip
                  key={booking.id}
                  booking={booking}
                  selected={booking.id === selectedId}
                  onSelect={onSelect}
                />
              ))}

              {hidden > 0 && firstVisible !== undefined ? (
                <button
                  type="button"
                  className="cal-more"
                  onClick={onShowAll}
                  aria-label={`${hidden} more ${
                    hidden === 1 ? "booking" : "bookings"
                  } on ${longDayLabel(firstVisible.event.startsAt)}`}
                >
                  {`+${hidden} more`}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      {categories.length === 0 ? null : (
        <div className="cal-foot" data-testid="calendar-legend">
          {categories.map((category) => (
            <span key={category} className="cal-legend">
              <i className={dotClass(category)} aria-hidden="true" />
              {CATEGORY_LABELS[category]}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function cellClass(cell: CalendarCell): string {
  const classes = ["cal-cell"];
  if (!cell.inMonth) {
    classes.push("cal-cell-out");
  }
  if (cell.isToday) {
    classes.push("cal-cell-today");
  }

  return classes.join(" ");
}

type BookingChipProps = {
  booking: BookingWithEvent;
  selected: boolean;
  onSelect(bookingId: string): void;
};

/**
 * A booking as `cal-chip`: solid for a confirmed seat, dashed and struck
 * through for a cancellation. A cancelled chip never takes the "on" tint —
 * its own dashed rule owns the border — but it stays selectable and pressed.
 */
function BookingChip({ booking, selected, onSelect }: BookingChipProps) {
  const event = booking.event;
  const cancelled = booking.status === "cancelled";

  const classes = ["cal-chip"];
  if (cancelled) {
    classes.push("cal-chip-cancelled");
  } else if (selected) {
    classes.push("cal-chip-on");
  }

  return (
    <button
      type="button"
      className={classes.join(" ")}
      data-cat={event.category}
      aria-pressed={selected}
      aria-label={chipName(booking)}
      onClick={() => onSelect(booking.id)}
    >
      <BookingArtwork event={event} className="cal-chip-art" />
      <span className="cal-chip-text">
        <b>{event.name}</b>
        <em>{clockOf(event.startsAt)}</em>
      </span>
    </button>
  );
}
