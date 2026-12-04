import { ApiError } from "./api";

const FRIENDLY: Record<string, string> = {
  NETWORK: "Can't reach the server. Check your connection and try again.",
  UNAUTHORIZED: "Your session has expired. Please log in again.",
  FORBIDDEN: "You don't have permission to do that.",
  EMAIL_TAKEN: "An account with this email already exists.",
  USER_HAS_ACTIVE_BOOKING: "You already have an active booking. Complete or cancel it first.",
  SPACE_NOT_AVAILABLE: "This space is no longer available.",
  ACTIVE_BOOKING_CONFLICT: "This space is no longer available.",
  CANCEL_WINDOW_EXPIRED: "Cancellation is only allowed in the first 60 seconds.",
  COMPLETE_TOO_EARLY: "You can retrieve your car after the first 60 seconds.",
  BOOKING_NOT_ACTIVE: "This booking is no longer active.",
  NOT_FOUND: "Not found.",
  NO_CAR: "Your account has no car. Contact support.",
  INTERNAL: "Something went wrong. Please try again.",
  ERROR: "Something went wrong. Please try again.",
};

/**
 * Map a thrown error to a user-facing message. Validation errors keep the server message
 * because it names the offending field. Unknown errors get a generic, retryable message.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "VALIDATION_ERROR" || error.code === "BAD_REQUEST" || error.code === "BAD_JSON") {
      return error.message;
    }
    return FRIENDLY[error.code] ?? FRIENDLY.ERROR;
  }
  if (error instanceof Error && error.message) return error.message;
  return FRIENDLY.ERROR;
}

/** The authoritative server text, for showing rejection reasons verbatim. */
export function serverMessage(error: unknown): string | null {
  return error instanceof ApiError ? error.message : null;
}
