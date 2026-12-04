import { useCallback, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { bookingsApi } from "../../api/bookings";
import { locationsApi } from "../../api/locations";
import { queryKeys } from "../../lib/query";
import { isApiError } from "../../shared/api";
import type { Booking } from "../../shared/types";
import { NOT_AVAILABLE_MESSAGE, toBookingError, type BookingError } from "./booking-error";

export interface UseCreateBookingResult {
  /** Re-verify availability with the backend, then submit `bookingsApi.create`. */
  confirm: () => Promise<void>;
  /** Mutation in-flight flag (`useMutation().isPending`). */
  isPending: boolean;
  /** Pre-submit re-verification in flight. */
  isVerifying: boolean;
  /** `isPending || isVerifying`. */
  isBusy: boolean;
  /** Current booking error, or null. */
  error: BookingError | null;
}

/**
 * Booking creation with an in-flight guard (mutation `isPending` + synchronous ref) so
 * double clicks submit exactly once.
 *
 * Before submitting, re-verifies `locationsApi.space(spaceId)` and requires
 * `status === "AVAILABLE"`. If not available, refetches the grid, surfaces
 * "This space is no longer available." and stops.
 *
 * On `bookingsApi.create` rejection:
 * - SPACE_NOT_AVAILABLE / ACTIVE_BOOKING_CONFLICT -> refetch grid + explain
 * - USER_HAS_ACTIVE_BOOKING -> explain (UI links to /app/active)
 * - NO_CAR -> explain
 * - network/other -> `errorMessage`
 * The actual server message is always preserved.
 *
 * On success invalidates `["locations"]` and `["bookings"]`, then navigates to /app/active.
 */
export function useCreateBooking(locationId: string, spaceId: string): UseCreateBookingResult {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const inFlightRef = useRef(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<BookingError | null>(null);

  const mutation = useMutation({
    mutationFn: async (id: string): Promise<Booking> => (await bookingsApi.create(id)).booking,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.locations }),
        queryClient.invalidateQueries({ queryKey: queryKeys.bookings }),
      ]);
      navigate("/app/active");
    },
  });

  const isPending = mutation.isPending;

  /** Refetch the grid: spaces for this location + its counts. */
  const refetchGrid = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces(locationId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.location(locationId) }),
    ]);
  }, [queryClient, locationId]);

  const confirm = useCallback(async () => {
    // In-flight guard: synchronous ref catches double clicks before React state settles;
    // mutation.isPending blocks re-entry while a previous submission is still running.
    if (inFlightRef.current || isPending) return;
    inFlightRef.current = true;
    setError(null);
    try {
      // --- Re-verify latest status with the backend before submitting. ---
      setIsVerifying(true);
      let available = false;
      let verifyError: unknown = null;
      try {
        const { space } = await locationsApi.space(spaceId);
        available = space.status === "AVAILABLE";
      } catch (err) {
        verifyError = err;
      } finally {
        setIsVerifying(false);
      }

      if (verifyError) {
        // A missing space is simply not available; anything else is a verification failure —
        // never submit, report it, don't pretend the space is free.
        if (isApiError(verifyError) && verifyError.status === 404) {
          await refetchGrid();
          setError({ kind: "not-available", message: NOT_AVAILABLE_MESSAGE, serverMessage: null });
          return;
        }
        setError(toBookingError(verifyError));
        return;
      }

      if (!available) {
        await refetchGrid();
        setError({ kind: "not-available", message: NOT_AVAILABLE_MESSAGE, serverMessage: null });
        return;
      }

      // --- Submit. ---
      try {
        await mutation.mutateAsync(spaceId);
      } catch (err) {
        const bookingError = toBookingError(err);
        if (bookingError.kind === "not-available") await refetchGrid();
        setError(bookingError);
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [isPending, mutation, refetchGrid, spaceId]);

  return {
    confirm,
    isPending,
    isVerifying,
    isBusy: isPending || isVerifying,
    error,
  };
}
