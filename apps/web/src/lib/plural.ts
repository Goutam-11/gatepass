/**
 * Demo copy is written by hand, so the one place that decides a noun keeps
 * "1 event" and "2 events" from drifting between the two pagination bars.
 */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}
