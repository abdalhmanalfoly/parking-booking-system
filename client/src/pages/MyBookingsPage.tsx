import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { bookingsApi } from "../api/bookings";
import { queryKeys, STALE_TIME } from "../lib/query";
import { errorMessage } from "../shared/errors";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../shared/ui";
import type { BookingStatus } from "../shared/types";
import { BookingCard, BookingsTable } from "../features/history/BookingCard";

type HistoryFilter = "ALL" | BookingStatus;

const TABS: { value: HistoryFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "ACTIVE" },
  { value: "COMPLETED", label: "COMPLETED" },
  { value: "CANCELLED", label: "CANCELLED" },
];

const EMPTY_TITLES: Record<HistoryFilter, string> = {
  ALL: "No bookings yet",
  ACTIVE: "No active bookings",
  COMPLETED: "No completed bookings",
  CANCELLED: "No cancelled bookings",
};

const EMPTY_DESCRIPTIONS: Record<HistoryFilter, string> = {
  ALL: "Bookings you create will appear here.",
  ACTIVE: "You have no active booking right now.",
  COMPLETED: "Completed bookings will appear here.",
  CANCELLED: "Cancelled bookings will appear here.",
};

export function MyBookingsPage() {
  const [filter, setFilter] = useState<HistoryFilter>("ALL");
  const status: BookingStatus | undefined = filter === "ALL" ? undefined : filter;

  const query = useQuery({
    queryKey: queryKeys.bookingList(status),
    queryFn: () => bookingsApi.list(status),
    staleTime: STALE_TIME.history,
  });

  const bookings = query.data?.bookings ?? [];

  return (
    <section className="page">
      <PageHeader title="My bookings" subtitle="Your booking history" />

      <div className="tabs" role="tablist" aria-label="Filter bookings by status">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={`tab-${tab.value}`}
            aria-selected={filter === tab.value}
            aria-controls="booking-list"
            className="tab"
            onClick={() => setFilter(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div id="booking-list" role="tabpanel" aria-labelledby={`tab-${filter}`}>
        {query.isLoading ? (
          <LoadingState label="Loading bookings…" />
        ) : query.isError ? (
          <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} retryLabel="Retry" />
        ) : bookings.length === 0 ? (
          <EmptyState title={EMPTY_TITLES[filter]} description={EMPTY_DESCRIPTIONS[filter]} />
        ) : (
          <BookingsTable>
            {bookings.map((booking) => (
              <BookingCard key={booking.id} booking={booking} />
            ))}
          </BookingsTable>
        )}
      </div>
    </section>
  );
}
