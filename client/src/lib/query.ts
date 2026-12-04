import { QueryClient } from "@tanstack/react-query";
import type { BookingStatus } from "../shared/types";

/**
 * One key factory for the whole app. Straight arrays (not tuples) so prefix invalidation works:
 * invalidating `["locations"]` refreshes the list, every detail page and every spaces grid.
 */
export const queryKeys = {
  health: ["health"] as const,
  me: ["me"] as const,
  locations: ["locations"] as const,
  mapLocations: ["locations", "map"] as const,
  location: (id: string) => ["locations", "detail", id] as const,
  spaces: (locationId: string) => ["locations", "detail", locationId, "spaces"] as const,
  bookings: ["bookings"] as const,
  bookingList: (status?: BookingStatus) => ["bookings", "list", status ?? "ALL"] as const,
  activeBooking: ["bookings", "active"] as const,
  booking: (id: string) => ["bookings", "detail", id] as const,
  car: ["car"] as const,
  adminDashboard: ["admin", "dashboard"] as const,
  adminParkingActivity: ["admin", "parking-activity"] as const,
  adminBookings: (query: string) => ["admin", "bookings", query] as const,
  adminTransactions: (page: number) => ["admin", "transactions", page] as const,
  adminUsers: (page: number) => ["admin", "users", page] as const,
  adminCars: (page: number) => ["admin", "cars", page] as const,
  adminActivity: (query: string) => ["admin", "activity", query] as const,
};

export const STALE_TIME = {
  locations: 15_000,
  activeBooking: 5_000,
  history: 30_000,
  profile: 60_000,
} as const;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
        staleTime: STALE_TIME.locations,
      },
    },
  });
}

export const queryClient = createQueryClient();
