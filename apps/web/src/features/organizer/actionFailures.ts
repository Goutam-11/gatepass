import { ApiError } from "../../api/client";

export type ActionFailure = { message: string; fields: Record<string, string> };

/** What every console write says when the API answers something unmapped. */
export const GENERIC_FAILURE: ActionFailure = {
  message: "Something went wrong. Try again.",
  fields: {},
};

/**
 * The answers all three console writes share. A 400 VALIDATION is the only one
 * whose text was written for the form, so it is the only text shown verbatim;
 * 403 and 404 are ours. `null` means "not one of mine" and the caller decides.
 */
export function sharedFailure(failure: unknown): ActionFailure | null {
  if (failure instanceof ApiError) {
    if (failure.status === 400 && failure.code === "VALIDATION") {
      return { message: failure.message, fields: failure.fields ?? {} };
    }

    if (failure.status === 403) {
      return { message: "You don't manage this event.", fields: {} };
    }

    if (failure.status === 404) {
      return { message: "This event no longer exists.", fields: {} };
    }
  }

  return null;
}

/** A row the API no longer has; each dialog decides what that means for it. */
export function isNotFound(failure: unknown): boolean {
  return failure instanceof ApiError && failure.status === 404;
}
