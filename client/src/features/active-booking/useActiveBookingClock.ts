import { useEffect, useMemo, useState } from "react";

/**
 * Tracks an active booking's elapsed time against the server's clock.
 *
 * The offset between the server's `serverTime` and the client clock is captured
 * whenever a new server timestamp arrives. A 1-second tick recomputes the absolute
 * corrected time from `Date.now()`, so delays never accumulate as drift.
 */
export function useActiveBookingClock(
  booking: { serverTime: string; startedAt: string }
): { offset: number; correctedElapsedMs: number } {
  const offset = useMemo(() => {
    const server = Date.parse(booking.serverTime);
    return Number.isNaN(server) ? 0 : server - Date.now();
  }, [booking.serverTime]);

  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  const started = Date.parse(booking.startedAt);
  const correctedElapsedMs = Number.isNaN(started) ? 0 : now + offset - started;

  return { offset, correctedElapsedMs };
}
