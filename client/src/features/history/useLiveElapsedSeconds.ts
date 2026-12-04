import { useEffect, useState } from "react";
import type { Booking } from "../../shared/types";

/**
 * Elapsed seconds for a booking.
 *
 * Completed/cancelled bookings return the server's final number. ACTIVE bookings tick
 * locally every second, anchored on the server-provided `elapsedSeconds` + `serverTime`
 * received at fetch time. The server stays authoritative; this only smooths between
 * refetches. Never overrides server decisions (canCancel/canComplete are not derived here).
 */
export function useLiveElapsedSeconds(booking: Booking): number {
  const isActive = booking.status === "ACTIVE";
  const signature = `${booking.id}|${booking.startedAt}|${booking.elapsedSeconds}|${booking.serverTime}`;

  const [now, setNow] = useState(() => Date.now());
  const [anchor, setAnchor] = useState(() => ({
    signature,
    at: Date.now(),
    base: booking.elapsedSeconds,
  }));

  // Re-anchor when fresh server data for this booking arrives (derived-state pattern).
  if (anchor.signature !== signature) {
    setAnchor({ signature, at: Date.now(), base: booking.elapsedSeconds });
  }

  useEffect(() => {
    if (!isActive) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isActive]);

  if (!isActive) return booking.elapsedSeconds;

  const base = Number.isFinite(anchor.base) ? anchor.base : 0;
  // Initial state can be captured a hair before the anchor; never subtract a second.
  const ticked = Math.max(0, Math.floor((now - anchor.at) / 1000));
  return Math.max(0, base + ticked);
}
