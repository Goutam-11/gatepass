import { useGeo } from "../lib/useGeo";

/**
 * The one place the shell names the city: Cloudflare's detected city when the
 * fetch answered, otherwise the neutral zone label. The label never becomes a
 * spinner and never blocks the bar — no city is a perfectly good state.
 */
export function StatusChip() {
  const { city } = useGeo();

  return (
    <p className="status-chip">
      <span className="pulse-dot" aria-hidden="true" />
      {city === null ? "All times IST" : `${city} · IST`}
    </p>
  );
}
