import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import { queryKeys, STALE_TIME } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { formatDateTime } from "../../shared/format";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../../shared/ui";
import { Pager } from "./Pager";

const PAGE_SIZE = 20;

/** Registered users over GET /admin/users (paged; never exposes a password hash). */
export function AdminUsers() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: queryKeys.adminUsers(page),
    queryFn: () => adminApi.users(page, PAGE_SIZE),
    staleTime: STALE_TIME.history,
  });

  const data = query.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / (data?.pageSize ?? PAGE_SIZE)));

  return (
    <section className="page stack" aria-label="Users">
      <PageHeader eyebrow="Admin / Users" title="Users" subtitle="Everyone with an account, newest first." />

      {query.isLoading ? (
        <LoadingState label="Loading users…" />
      ) : query.isError ? (
        <ErrorState message={`Couldn't load users. ${errorMessage(query.error)}`} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No users yet" description="Registered users will appear here." />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table" aria-label="Users">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Role</th>
                  <th scope="col">Car</th>
                  <th scope="col" className="is-num">Bookings</th>
                  <th scope="col" className="is-num">Joined</th>
                </tr>
              </thead>
              <tbody>
                {items.map((user) => (
                  <tr key={user.id} data-testid="admin-user-row">
                    <td data-label="Name" className="cell-title">{user.name}</td>
                    <td data-label="Email">{user.email}</td>
                    <td data-label="Role" className="cell-code">{user.role}</td>
                    <td data-label="Car">{user.car ? user.car.name : "—"}</td>
                    <td data-label="Bookings" className="is-num">{user.bookingCount}</td>
                    <td data-label="Joined" className="is-num">{formatDateTime(user.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data?.page ?? page} pageCount={pageCount} total={total} onPage={setPage} label="User pages" />
        </>
      )}
    </section>
  );
}