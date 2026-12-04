import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import { queryKeys, STALE_TIME } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { formatDateTime, formatDuration, formatEgp } from "../../shared/format";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "../../shared/ui";
import { Pager } from "./Pager";

const PAGE_SIZE = 20;

/** Transaction history over GET /admin/transactions — booking lifecycle + cost records (no payments). */
export function AdminTransactions() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: queryKeys.adminTransactions(page),
    queryFn: () => adminApi.transactions(page, PAGE_SIZE),
    staleTime: STALE_TIME.history,
  });

  const data = query.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / (data?.pageSize ?? PAGE_SIZE)));

  return (
    <section className="page stack" aria-label="Transactions">
      <PageHeader eyebrow="Admin / Transactions" title="Transactions" subtitle="Completed and cancelled bookings with their cost. This is a cost record, not payment processing." />

      {query.isLoading ? (
        <LoadingState label="Loading transactions…" />
      ) : query.isError ? (
        <ErrorState message={`Couldn't load transactions. ${errorMessage(query.error)}`} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No transactions yet" description="Completed or cancelled bookings will appear here." />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table" aria-label="Transactions">
              <thead>
                <tr>
                  <th scope="col" className="is-num">Ended</th>
                  <th scope="col">User</th>
                  <th scope="col">Status</th>
                  <th scope="col">Location</th>
                  <th scope="col">Space</th>
                  <th scope="col" className="is-num">Duration</th>
                  <th scope="col" className="is-num">Days</th>
                  <th scope="col" className="is-num">Rate</th>
                  <th scope="col" className="is-num">Final cost</th>
                </tr>
              </thead>
              <tbody>
                {items.map((tx) => (
                  <tr key={tx.bookingId} data-testid="admin-transaction-row">
                    <td data-label="Ended" className="is-num">{formatDateTime(tx.endedAt)}</td>
                    <td data-label="User">
                      <span className="cell-title">{tx.user.name}</span>
                      <span className="cell-sub">{tx.user.email}</span>
                    </td>
                    <td data-label="Status" className="cell-status"><StatusBadge status={tx.status} /></td>
                    <td data-label="Location">{tx.location}</td>
                    <td data-label="Space" className="cell-code">{tx.spaceCode}</td>
                    <td data-label="Duration" className="is-num">
                      {tx.durationSeconds === null ? "—" : formatDuration(tx.durationSeconds)}
                    </td>
                    <td data-label="Days" className="is-num">{tx.billableDays ?? "—"}</td>
                    <td data-label="Rate" className="is-num">{formatEgp(tx.dailyRateAtBooking)}</td>
                    <td data-label="Final cost" className="is-num">{tx.finalCost !== null ? formatEgp(tx.finalCost) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data?.page ?? page} pageCount={pageCount} total={total} onPage={setPage} label="Transaction pages" />
        </>
      )}
    </section>
  );
}