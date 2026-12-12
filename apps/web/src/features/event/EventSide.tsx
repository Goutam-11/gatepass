import { useState } from "react";
import type { EventDto } from "../../api/types";
import { formatIST } from "../../lib/format";

/**
 * The cards under the booking panel: what happens if you change your mind, and
 * the three ways to pass the link on. Both are derived from the event and the
 * booking rules the product owns — there is no refund window field on the
 * wire, and no per-booking code, so neither is claimed.
 */
export function EventSide({ event }: { event: EventDto }) {
  const [copied, setCopied] = useState(false);
  const pageUrl = typeof window === "undefined" ? "" : window.location.href;
  const shareText = `${event.name} — ${formatIST(event.startsAt)} at ${event.venue}`;

  async function copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
    } catch {
      // Clipboard permission can be refused; the link is still in the address bar.
      setCopied(false);
    }
  }

  return (
    <div className="side-stack">
      <div className="policy-card">
        <p className="eyebrow">Cancellation</p>
        <p className="policy-lead">Cancel any time before the event starts</p>
        <p className="meta">
          Cancel from My bookings before the event starts and the seats go back on sale.
          Once it has started, a booking can no longer be cancelled.
        </p>
      </div>

      <div className="share-card">
        <p className="eyebrow">Share</p>
        <div className="share-row">
          <button
            type="button"
            onClick={() => {
              void copyLink();
            }}
            className="btn btn-ghost btn-sm"
          >
            Copy link
          </button>
          <a
            className="btn btn-ghost btn-sm"
            href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${pageUrl}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
          <a
            className="btn btn-ghost btn-sm"
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(pageUrl)}`}
            target="_blank"
            rel="noreferrer"
          >
            X
          </a>
        </div>
        {copied ? (
          <p className="meta" role="status">
            Link copied.
          </p>
        ) : (
          <p className="meta">
            Planning with friends? One booking can hold up to 10 tickets — book enough
            for everyone going.
          </p>
        )}
      </div>
    </div>
  );
}
