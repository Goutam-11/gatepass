import { Link } from "react-router";

/**
 * Frame 01's hero: the season's eyebrow, the display headline with its script
 * word, the dek, the two ways in and the three season stats, with the season
 * card floating on a soft radial wash. The city and the zone live in the top
 * bar's status chip, so the eyebrow only carries the season.
 */
export function DashboardHero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-grid">
        <div>
          <p className="eyebrow">Feb–Apr 2027 · six events</p>

          <h1 id="hero-title" className="hero-title">
            Six nights out.
            <br />
            One pass in your <em>pocket</em>.
          </h1>

          <p className="hero-dek">
            Synthwave at Jawahar Kala Kendra, kathak under the Albert Hall arches, the derby
            at Sawai Mansingh — booked in three taps, cancelled without a phone call.
          </p>

          <div className="hero-actions">
            <a href="#events" className="btn btn-primary">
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
            <Link to="/bookings" className="btn btn-ghost">
              My bookings
            </Link>
          </div>

          <dl className="hero-stats">
            <div>
              <dt>6</dt>
              <dd>events on sale</dd>
            </div>
            <div>
              <dt>1</dt>
              <dd>sold out</dd>
            </div>
            <div>
              <dt>₹599+</dt>
              <dd>from</dd>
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
