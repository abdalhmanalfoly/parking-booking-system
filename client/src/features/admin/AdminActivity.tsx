import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import { queryKeys, STALE_TIME } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { formatDateTime } from "../../shared/format";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../../shared/ui";
import { Pager } from "./Pager";

const PAGE_SIZE = 20;

/** Operational audit log over GET /admin/activity (paged). */
export function AdminActivity() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: queryKeys.adminActivity(`page=${page}&pageSize=${PAGE_SIZE}`),
    queryFn: () => adminApi.activity({ page, pageSize: PAGE_SIZE }),
    staleTime: STALE_TIME.history,
  });

  const data = query.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / (data?.pageSize ?? PAGE_SIZE)));

  return (
    <section className="page stack" aria-label="Activity log">
      <PageHeader eyebrow="Admin / Activity" title="Activity log" subtitle="Operational events, newest first." />

      {query.isLoading ? (
        <LoadingState label="Loading activity…" />
      ) : query.isError ? (
        <ErrorState message={`Couldn't load activity. ${errorMessage(query.error)}`} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No activity yet" description="Operational events will appear here as they happen." />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table" aria-label="Activity log">
              <thead>
                <tr>
                  <th scope="col" className="is-num">When</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Action</th>
                  <th scope="col">Entity</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.id} data-testid="admin-activity-row">
                    <td data-label="When" className="is-num">{formatDateTime(entry.createdAt)}</td>
                    <td data-label="Actor">
                      {entry.actor ? (
                        <>
                          <span className="cell-title">{entry.actor.name}</span>
                          <span className="cell-sub">{entry.actor.email}</span>
                        </>
                      ) : (
                        <span className="muted">System</span>
                      )}
                    </td>
                    <td data-label="Action" className="cell-code">{entry.action}</td>
                    <td data-label="Entity">
                      <span className="cell-title">{entry.entityType}</span>
                      {entry.entityId && <span className="cell-sub">{entry.entityId}</span>}
                    </td>
                    <td data-label="Details" className="cell-sub">{entry.metadata ? JSON.stringify(entry.metadata) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data?.page ?? page} pageCount={pageCount} total={total} onPage={setPage} label="Activity pages" />
        </>
      )}
    </section>
  );
}