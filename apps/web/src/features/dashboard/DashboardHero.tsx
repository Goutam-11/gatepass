import { Link } from "react-router";
import { TicketIcon } from "../../components/icons";
import { Typewriter } from "../../components/Typewriter";

export type DashboardHeroProps = {
  /** Cities that have events, detected city first. Empty means "no place to name". */
  cities: readonly string[];
};

/**
 * Frame 01's hero, selling the platform rather than one season's catalogue: a
 * ticket desk for the city, two ways in, and three promises in place of live
 * counts. The city is the one piece of data that changes — it types itself from
 * the catalogue, prefixed by the visitor's detected city when that city has
 * events, and disappears entirely when no city does.
 */
export function DashboardHero({ cities }: DashboardHeroProps) {
  const longestCity = cities.reduce(
    (longest, city) => (city.length > longest.length ? city : longest),
    "",
  );

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-grid">
        <div>
          <p className="eyebrow">The city's ticket desk</p>

          {cities.length === 0 ? (
            <h1 id="hero-title" className="hero-title">
              Find your next{" "}
              <br />
              night out.
            </h1>
          ) : (
            <h1 id="hero-title" className="hero-title">
              <span className="sr-only">{`Find your next night out in ${cities[0]}.`}</span>

              {/* One invisible copy of the longest city reserves the line, so
                  the typing can never reflow the headline. */}
              <span aria-hidden="true" className="relative block">
                <span
                  data-testid="headline-sizer"
                  aria-hidden="true"
                  className="invisible block"
                >
                  Find your next{" "}
                  <br />
                  night out in <em>{longestCity}</em>.
                </span>

                <span aria-hidden="true" className="absolute inset-0 block">
                  Find your next{" "}
                  <br />
                  night out in{" "}
                  <em>
                    <Typewriter words={cities} />
                  </em>
                  .
                </span>
              </span>
            </h1>
          )}

          <p className="hero-dek">
            Gatepass is Jaipur's ticket desk: browse what's on, hold your seats the moment you
            confirm, and cancel without a phone call. Organisers publish in minutes.
          </p>

          <div className="hero-actions">
            <a href="#events" className="btn-ticket btn-ticket-primary">
              Browse events
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M12 5v14M6 13l6 6 6-6" />
              </svg>
            </a>
            <Link to="/bookings" className="btn-ticket btn-ticket-ghost">
              My bookings
              <TicketIcon />
            </Link>
          </div>

          <dl className="hero-stats">
            <div>
              <dt>Seats held instantly</dt>
              <dd>on confirm</dd>
            </div>
            <div>
              <dt>Free cancellation</dt>
              <dd>before the event</dd>
            </div>
            <div>
              <dt>INR, all fees in</dt>
              <dd>UPI &amp; cards</dd>
            </div>
          </dl>
        </div>

        <figure className="hero-art" aria-hidden="true">
          <img src="/hero.png" alt="" />
          <figcaption className="hero-art-note">season card · 2027</figcaption>
        </figure>
      </div>
    </section>
  );
}
