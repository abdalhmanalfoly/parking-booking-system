import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import { queryKeys, STALE_TIME } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../../shared/ui";
import { Pager } from "./Pager";

const PAGE_SIZE = 20;

/** Registered cars over GET /admin/cars (paged). */
export function AdminCars() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: queryKeys.adminCars(page),
    queryFn: () => adminApi.cars(page, PAGE_SIZE),
    staleTime: STALE_TIME.history,
  });

  const data = query.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / (data?.pageSize ?? PAGE_SIZE)));

  return (
    <section className="page stack" aria-label="Cars">
      <PageHeader eyebrow="Admin / Cars" title="Cars" subtitle="Every car, with its owner." />

      {query.isLoading ? (
        <LoadingState label="Loading cars…" />
      ) : query.isError ? (
        <ErrorState message={`Couldn't load cars. ${errorMessage(query.error)}`} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No cars yet" description="Cars registered by users will appear here." />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table" aria-label="Cars">
              <thead>
                <tr>
                  <th scope="col">Car</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Owner email</th>
                </tr>
              </thead>
              <tbody>
                {items.map((car) => (
                  <tr key={car.id} data-testid="admin-car-row">
                    <td data-label="Car" className="cell-title">{car.name}</td>
                    <td data-label="Owner">{car.owner.name}</td>
                    <td data-label="Owner email">{car.owner.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data?.page ?? page} pageCount={pageCount} total={total} onPage={setPage} label="Car pages" />
        </>
      )}
    </section>
  );
}