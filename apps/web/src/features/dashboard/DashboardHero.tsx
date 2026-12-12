import { Link } from "react-router";
import { TicketIcon } from "../../components/icons";

/**
 * Frame 01's hero, selling the platform rather than one season's catalogue: a
 * ticket desk for the city, two ways in, and three promises in place of live
 * counts. Nothing here reads the events query — the numbers the first draft
 * showed would be stale by next week and would make a ticketing platform look
 * like a single season's flyer.
 */
export function DashboardHero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-grid">
        <div>
          <p className="eyebrow">The city's ticket desk</p>

          <h1 id="hero-title" className="hero-title">
            Find your next{" "}
            <br />
            night out in the <em>pink city</em>.
          </h1>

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
