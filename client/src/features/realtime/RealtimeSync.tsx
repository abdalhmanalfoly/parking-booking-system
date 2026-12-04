import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthContext";
import {
  onSocket,
  onSocketConnect,
  onSocketStatus,
  type SocketStatus,
} from "../../lib/socket";

const BOOKING_EVENTS = [
  "booking:created",
  "booking:cancelled",
  "booking:completed",
] as const;

const SPACE_EVENTS = [
  "parking:space-status-updated",
  "parking:space-closed",
  "parking:space-reopened",
] as const;

const DEBOUNCE_MS = 150;

type QueryPrefix = "bookings" | "locations" | "me" | "admin";

/**
 * Socket -> query-cache bridge, mounted once in the authenticated user shell.
 *
 * Events are notifications only: payloads are never read into state or written to the cache.
 * A short debounce coalesces duplicate/out-of-order bursts into one invalidation per prefix,
 * and every (re)connect refreshes queries so events missed while offline are recovered.
 */
export function RealtimeSync() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SocketStatus>("disconnected");
  const pendingRef = useRef(new Set<QueryPrefix>());
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!user) return;

    const pending = pendingRef.current;

    const flush = () => {
      timerRef.current = undefined;
      const prefixes = [...pending];
      pending.clear();
      for (const prefix of prefixes) {
        void queryClient.invalidateQueries({ queryKey: [prefix] });
      }
    };

    const schedule = (prefix: QueryPrefix) => {
      pending.add(prefix);
      if (timerRef.current === undefined) {
        timerRef.current = window.setTimeout(flush, DEBOUNCE_MS);
      }
    };

    const onBookingEvent = () => {
      schedule("bookings");
      schedule("locations");
      schedule("admin");
    };
    const onSpaceEvent = () => {
      schedule("locations");
      schedule("admin");
    };
    const onReconnect = () => {
      schedule("locations");
      schedule("bookings");
      schedule("me");
      schedule("admin");
    };

    const unsubscribers = [
      ...BOOKING_EVENTS.map((event) => onSocket<unknown>(event, onBookingEvent)),
      ...SPACE_EVENTS.map((event) => onSocket<unknown>(event, onSpaceEvent)),
      onSocketConnect(onReconnect),
      onSocketStatus(setStatus),
    ];

    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      pending.clear();
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current);
        timerRef.current = undefined;
      }
    };
  }, [user, queryClient]);

  if (status === "connected") return null;

  return (
    <p
      className="notice notice--warning"
      role="status"
      aria-live="polite"
      style={{ position: "fixed", right: 8, bottom: 64, zIndex: 20, margin: 0, maxWidth: "calc(100% - 16px)" }}
    >
      Live updates reconnecting…
    </p>
  );
}
