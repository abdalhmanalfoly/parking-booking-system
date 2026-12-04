/** The first 60 seconds (inclusive) are the free cancellation / "heading to space" window. */
export const CANCEL_WINDOW_MS = 60_000;

export type BookingPhase = "HeadingToSpace" | "Parked";

/** UI-only phase derived from corrected elapsed time; the database status stays ACTIVE. */
export function bookingPhase(elapsedMs: number): BookingPhase {
  return elapsedMs <= CANCEL_WINDOW_MS ? "HeadingToSpace" : "Parked";
}
