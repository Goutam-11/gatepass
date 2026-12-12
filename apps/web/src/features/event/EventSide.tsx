import { useEffect, useRef, useState } from "react";
import type { EventDto } from "../../api/types";
import {
  CheckIcon,
  CopyIcon,
  LinkedInIcon,
  WhatsAppIcon,
  XIcon,
} from "../../components/icons";

/** How long the copy confirmation stays before the row resets. */
const COPIED_MS = 1500;

/**
 * The cards under the booking panel: what happens if you change your mind, and
 * the four ways to pass the link on. The share targets are the networks' own
 * intent URLs, opened by a real popup (never a bare `target=_blank` link), and
 * each control is a button because it runs code. Both cards are derived from
 * the event and the booking rules the product owns — there is no refund window
 * field on the wire, and no per-booking code, so neither is claimed.
 */
export function EventSide({ event }: { event: EventDto }) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);
  const pageUrl = typeof window === "undefined" ? "" : window.location.href;
  const title = event.name;

  // The targets are built once per render, next to the label that explains them.
  const targets = {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${title} — ${pageUrl}`)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageUrl)}`,
    x: `https://x.com/intent/post?text=${encodeURIComponent(title)}&url=${encodeURIComponent(pageUrl)}`,
  };

  useEffect(
    () => () => {
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
    },
    [],
  );

  function openShare(target: string): void {
    window.open(target, "_blank", "noopener,noreferrer");
  }

  async function copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
      resetTimer.current = window.setTimeout(() => {
        setCopied(false);
        resetTimer.current = null;
      }, COPIED_MS);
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
            {copied ? (
              <CheckIcon data-testid="copy-confirmation" className="size-4" />
            ) : (
              <CopyIcon className="size-4" />
            )}
            Copy link
          </button>
          <button
            type="button"
            onClick={() => openShare(targets.whatsapp)}
            className="btn btn-ghost btn-sm"
          >
            <WhatsAppIcon className="size-4" />
            WhatsApp
          </button>
          <button
            type="button"
            onClick={() => openShare(targets.linkedin)}
            className="btn btn-ghost btn-sm"
          >
            <LinkedInIcon className="size-4" />
            LinkedIn
          </button>
          <button
            type="button"
            onClick={() => openShare(targets.x)}
            className="btn btn-ghost btn-sm"
          >
            <XIcon className="size-4" />
            X
          </button>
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
