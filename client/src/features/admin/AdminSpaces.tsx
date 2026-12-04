import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import { locationsApi } from "../../api/locations";
import { queryKeys, STALE_TIME } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { Icon } from "../../shared/icons";
import type { Space } from "../../shared/types";
import { EmptyState, ErrorState, LoadingState, PageHeader, STATUS_LABELS } from "../../shared/ui";
import { ParkingScene } from "../parking-scene/ParkingScene";
import { BAYS_PER_PAGE, type SceneBay } from "../parking-scene/scene-model";
import { useLiveActors } from "../parking-scene/useSceneActors";

type SpaceAction = "close" | "reopen";

/** Live space dashboard: a lot view (cars move as statuses change) plus a paged grid with close/reopen. */
export function AdminSpaces() {
  const queryClient = useQueryClient();
  const locationsQuery = useQuery({
    queryKey: queryKeys.locations,
    queryFn: locationsApi.list,
    staleTime: STALE_TIME.locations,
  });
  const locations = locationsQuery.data?.locations ?? [];
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const location = locations.find((l) => l.id === chosenId) ?? locations[0] ?? null;
  const locationId = location?.id ?? "";

  const spacesQuery = useQuery({
    queryKey: queryKeys.spaces(locationId),
    queryFn: async () => (await locationsApi.spaces(locationId)).spaces,
    enabled: locationId !== "",
    staleTime: STALE_TIME.locations,
  });
  const spaces = spacesQuery.data ?? [];
  const pageCount = Math.max(1, Math.ceil(spaces.length / BAYS_PER_PAGE));
  const safePage = Math.min(page, pageCount - 1);
  const visible = spaces.slice(safePage * BAYS_PER_PAGE, (safePage + 1) * BAYS_PER_PAGE);
  const bays: SceneBay[] = visible.map((space) => ({ code: space.spaceCode, status: space.status }));
  const actors = useLiveActors(bays, `${locationId}:${safePage}`);

  useEffect(() => setPage(0), [locationId]);

  const mutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: SpaceAction }) =>
      action === "close" ? adminApi.closeSpace(id) : adminApi.reopenSpace(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["locations"] });
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
  });

  const runAction = (space: Space, action: SpaceAction) => {
    const verb = action === "close" ? "Close" : "Reopen";
    if (!window.confirm(`${verb} space ${space.spaceCode}?`)) return;
    setActionError(null);
    mutation.mutate(
      { id: space.id, action },
      { onError: (error) => setActionError(`${verb} failed. ${errorMessage(error)}`) }
    );
  };

  return (
    <section className="page stack" aria-label="Spaces">
      <PageHeader eyebrow="Admin / Spaces" title="Spaces" subtitle="Live status of every parking space. Close free bays or reopen closed ones." />

      {locationsQuery.isLoading && <LoadingState label="Loading locations…" />}
      {!locationsQuery.isLoading && locationsQuery.error && (
        <ErrorState message={`Couldn't load locations. ${errorMessage(locationsQuery.error)}`} onRetry={() => void locationsQuery.refetch()} />
      )}
      {!locationsQuery.isLoading && !locationsQuery.error && !location && (
        <EmptyState title="No parking locations" description="Locations appear here as soon as they are configured." />
      )}

      {location && (
        <>
          <div className="tabs" role="group" aria-label="Location">
            {locations.map((l) => (
              <button
                key={l.id}
                type="button"
                className="tab"
                aria-pressed={l.id === location.id}
                onClick={() => setChosenId(l.id)}
              >
                {l.name} ({l.spaceCounts.OCCUPIED}/{l.total})
              </button>
            ))}
          </div>

          <section className="card stack">
            <h2 style={{ margin: 0 }}>{location.name}</h2>

            {spacesQuery.isLoading && <LoadingState label="Loading spaces…" />}
            {!spacesQuery.isLoading && spacesQuery.error && (
              <ErrorState message={`Couldn't load spaces. ${errorMessage(spacesQuery.error)}`} onRetry={() => void spacesQuery.refetch()} />
            )}

            {!spacesQuery.isLoading && !spacesQuery.error && spaces.length === 0 && (
              <EmptyState title="No parking spaces" description="This location has no spaces configured yet." />
            )}

            {actionError && (
              <ErrorState message={actionError} onRetry={() => setActionError(null)} retryLabel="Dismiss" />
            )}

            {visible.length > 0 && (
              <>
                <ParkingScene bays={bays} actors={actors} />

                <div className="admin-space-grid" role="list" aria-label="Parking spaces">
                  {visible.map((space) => (
                    <div
                      key={space.id}
                      role="listitem"
                      className={`admin-space admin-space--${space.status.toLowerCase()}`}
                    >
                      <span className="admin-space__code">{space.spaceCode}</span>
                      <Icon name={space.status === "CLOSED" ? "lock" : "car"} className="admin-space__icon" />
                      <span className="admin-space__status">{STATUS_LABELS[space.status]}</span>
                      {space.status === "AVAILABLE" && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={mutation.isPending}
                          onClick={() => runAction(space, "close")}
                          aria-label={`Close ${space.spaceCode}`}
                        >
                          <Icon name="lock" /> Close
                        </button>
                      )}
                      {space.status === "CLOSED" && (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          disabled={mutation.isPending}
                          onClick={() => runAction(space, "reopen")}
                          aria-label={`Reopen ${space.spaceCode}`}
                        >
                          <Icon name="check" /> Reopen
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <nav className="pager" aria-label="Space pages">
                  <button type="button" className="btn btn--ghost" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} aria-label="Previous page">
                    <Icon name="back" />
                  </button>
                  <span className="num muted">{safePage + 1} / {pageCount}</span>
                  <button type="button" className="btn btn--ghost" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)} aria-label="Next page">
                    <Icon name="chevron" />
                  </button>
                </nav>
              </>
            )}
          </section>
        </>
      )}
    </section>
  );
}