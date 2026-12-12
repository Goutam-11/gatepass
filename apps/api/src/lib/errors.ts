/**
 * Domain errors carry the HTTP status and machine-readable code so the Express
 * error mapper never has to guess, and so tests can assert on a stable code
 * rather than on prose.
 */
export type ErrorCode =
  | "VALIDATION"
  | "TICKET_INVALID_COUNT"
  | "TICKET_LIMIT"
  | "SEATS_INSUFFICIENT"
  | "EVENT_PAST"
  | "EVENT_CODE_INVALID"
  | "EVENT_CODE_TAKEN"
  | "EVENT_NOT_BOOKABLE"
  | "EVENT_HAS_BOOKINGS"
  | "NOT_CANCELLABLE"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "NOT_AUTHENTICATED"
  | "EMAIL_TAKEN"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED";

export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields: Record<string, string> | undefined;

  constructor(code: ErrorCode, message: string, status = 400, fields?: Record<string, string>) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

export function isDomainError(value: unknown): value is DomainError {
  return value instanceof DomainError;
}
