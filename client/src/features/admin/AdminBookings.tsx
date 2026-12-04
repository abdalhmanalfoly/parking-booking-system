import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import { queryKeys, STALE_TIME } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { formatDateTime, formatDuration, formatEgp } from "../../shared/format";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "../../shared/ui";
import { Pager } from "./Pager";

const PAGE_SIZE = 20;

/** Admin booking history over GET /admin/bookings (paged; filterable server-side). */
export function AdminBookings() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: queryKeys.adminBookings(`page=${page}&pageSize=${PAGE_SIZE}`),
    queryFn: () => adminApi.bookings({ page, pageSize: PAGE_SIZE }),
    staleTime: STALE_TIME.history,
  });

  const data = query.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / (data?.pageSize ?? PAGE_SIZE)));

  return (
    <section className="page stack" aria-label="Bookings">
      <PageHeader eyebrow="Admin / Bookings" title="Bookings" subtitle="Every booking, newest first." />

      {query.isLoading ? (
        <LoadingState label="Loading bookings…" />
      ) : query.isError ? (
        <ErrorState message={`Couldn't load bookings. ${errorMessage(query.error)}`} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No bookings yet" description="Bookings created by users will appear here." />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table" aria-label="Bookings">
              <thead>
                <tr>
                  <th scope="col">Status</th>
                  <th scope="col">User</th>
                  <th scope="col">Location</th>
                  <th scope="col">Space</th>
                  <th scope="col" className="is-num">Start</th>
                  <th scope="col" className="is-num">End</th>
                  <th scope="col" className="is-num">Duration</th>
                  <th scope="col" className="is-num">Final cost</th>
                </tr>
              </thead>
              <tbody>
                {items.map((booking) => (
                  <tr key={booking.id} data-testid="admin-booking-row">
                    <td data-label="Status" className="cell-status"><StatusBadge status={booking.status} /></td>
                    <td data-label="User">
                      <span className="cell-title">{booking.user.name}</span>
                      <span className="cell-sub">{booking.user.email}</span>
                    </td>
                    <td data-label="Location">{booking.location.name}</td>
                    <td data-label="Space" className="cell-code">{booking.space.spaceCode}</td>
                    <td data-label="Start" className="is-num">{formatDateTime(booking.startedAt)}</td>
                    <td data-label="End" className="is-num">{booking.endedAt ? formatDateTime(booking.endedAt) : "—"}</td>
                    <td data-label="Duration" className="is-num">
                      {formatDuration(booking.status === "COMPLETED" ? (booking.durationSeconds ?? booking.elapsedSeconds) : booking.elapsedSeconds)}
                    </td>
                    <td data-label="Final cost" className="is-num">{booking.finalCost !== null ? formatEgp(booking.finalCost) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data?.page ?? page} pageCount={pageCount} total={total} onPage={setPage} label="Booking pages" />
        </>
      )}
    </section>
  );
}