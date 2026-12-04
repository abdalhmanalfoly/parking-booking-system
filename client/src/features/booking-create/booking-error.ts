import { isApiError } from "../../shared/api";
import { errorMessage, serverMessage } from "../../shared/errors";

/** Exact message required when a space can no longer be booked. */
export const NOT_AVAILABLE_MESSAGE = "This space is no longer available.";

export type BookingErrorKind = "not-available" | "active-booking" | "no-car" | "other";

export interface BookingError {
  kind: BookingErrorKind;
  /** Friendly message mapped via `errorMessage`. */
  message: string;
  /** Actual server message for rejections — always shown alongside `message`. */
  serverMessage: string | null;
}

/**
 * Map a rejection from `bookingsApi.create` (or a failed re-verification) to a user-facing
 * error. Unknown/network errors fall back to `errorMessage`; the actual server message is
 * always preserved in `serverMessage`.
 */
export function toBookingError(error: unknown): BookingError {
  const server = serverMessage(error);
  const friendly = errorMessage(error);

  if (isApiError(error)) {
    if (error.code === "SPACE_NOT_AVAILABLE" || error.code === "ACTIVE_BOOKING_CONFLICT") {
      return { kind: "not-available", message: NOT_AVAILABLE_MESSAGE, serverMessage: server };
    }
    if (error.code === "USER_HAS_ACTIVE_BOOKING") {
      return { kind: "active-booking", message: friendly, serverMessage: server };
    }
    if (error.code === "NO_CAR") {
      return { kind: "no-car", message: friendly, serverMessage: server };
    }
  }

  return { kind: "other", message: friendly, serverMessage: server };
}
