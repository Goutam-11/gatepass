import { useEffect } from "react";
import { applyDocumentMeta, resetDocumentMeta, type RouteMeta } from "./documentMeta";

/**
 * Applies a route's head while the calling component is mounted and restores
 * the static document as it unmounts.
 *
 * The dependency is the serialised meta, not the object: pages build their
 * descriptor inline on every render, and an object identity would re-apply the
 * same tags on every state change. A real change — the event query resolving,
 * for instance — changes the JSON and the effect runs again.
 */
export function useDocumentMeta(meta: RouteMeta): void {
  const serialised = JSON.stringify(meta);

  useEffect(() => {
    applyDocumentMeta(JSON.parse(serialised) as RouteMeta);
    return () => resetDocumentMeta();
  }, [serialised]);
}
