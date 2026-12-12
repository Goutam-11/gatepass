/**
 * The required values a browser can no longer police for us.
 *
 * `code`, `name` and `venue` are still native inputs with `required`, so the
 * browser stops an empty submit before this runs — and the API validates them
 * again. Re-reporting those here would double up a message the user already
 * sees. `Starts at (IST)` is a button-driven picker with no native `required`,
 * and the price and seat inputs are the two numbers a browser could in theory
 * skip, so those are the ones this check owns.
 *
 * It is a pre-flight, not a second authority: the API still answers for
 * everything the client cannot know — a duplicate code, a past date, a seat
 * cap — and its `fields` land in the same `fieldErrors` slot these do.
 */
export type DraftGuard = {
  startsAt: string;
  /** Rupees as typed in the form. */
  price: string;
  /** Rupees as typed; absent in the edit dialog, which has no seats field. */
  seatsTotal?: string;
};

export type RequiredFieldKey = "startsAt" | "pricePaise" | "seatsTotal";
export type RequiredFailures = Partial<Record<RequiredFieldKey, string>>;

/** The order the controls appear in, so focus can go to the first one. */
export const REQUIRED_FIELD_ORDER: readonly RequiredFieldKey[] = [
  "startsAt",
  "pricePaise",
  "seatsTotal",
];

/** Our copy for the one control with no native `required` left. */
export const START_REQUIRED = "Choose a start date and time.";

/** The API's own vocabulary, so one field never shows two dialects. */
export const PRICE_REQUIRED = "must be a whole number of paise, zero or more";
export const SEATS_REQUIRED = "must be a whole number of at least 1";

/** Empty or non-numeric strings only — bounds stay with the API. */
function isNumber(value: string): boolean {
  return value.trim() !== "" && Number.isFinite(Number(value));
}

export function requiredFieldFailures(draft: DraftGuard): RequiredFailures {
  const failures: RequiredFailures = {};

  if (draft.startsAt.trim() === "") {
    failures.startsAt = START_REQUIRED;
  }
  if (!isNumber(draft.price)) {
    failures.pricePaise = PRICE_REQUIRED;
  }
  if (draft.seatsTotal !== undefined && !isNumber(draft.seatsTotal)) {
    failures.seatsTotal = SEATS_REQUIRED;
  }

  return failures;
}

/**
 * The id of the first invalid control in form order, or null when nothing is
 * wrong. The form focuses it, because a submit that refuses silently is worse
 * than one that waits for the API.
 */
export function firstInvalidControl(
  failures: RequiredFailures,
  ids: Partial<Record<RequiredFieldKey, string>>,
): string | null {
  for (const key of REQUIRED_FIELD_ORDER) {
    const id = ids[key];
    if (failures[key] !== undefined && id !== undefined) {
      return id;
    }
  }

  return null;
}
