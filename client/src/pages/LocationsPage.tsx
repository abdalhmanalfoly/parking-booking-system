import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { locationsApi } from "../api/locations";
import { queryKeys, STALE_TIME } from "../lib/query";
import { EmptyState, ErrorState, LoadingState, Notice, PageHeader } from "../shared/ui";
import { errorMessage } from "../shared/errors";
import { DEMO_DATA_NOTICE, LocationRow, LocationsTable } from "../features/locations/LocationCard";
import { Icon } from "../shared/icons";

/**
 * Parking location discovery (Phase 3, Agent B).
 * GET /api/locations -> { locations: Location[] }; real backend data only.
 */
export function LocationsPage() {
  const locationsQuery = useQuery({
    queryKey: queryKeys.locations,
    queryFn: locationsApi.list,
    staleTime: STALE_TIME.locations,
  });

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "available" | "closed">("all");
  const locations = useMemo(() => locationsQuery.data?.locations ?? [], [locationsQuery.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return locations.filter((location) => {
      const matchesQuery = !q || `${location.name} ${location.code} ${location.address}`.toLowerCase().includes(q);
      if (!matchesQuery) return false;
      if (filter === "available") return location.spaceCounts.AVAILABLE > 0;
      if (filter === "closed") return location.spaceCounts.CLOSED > 0;
      return true;
    });
  }, [locations, query, filter]);

  return (
    <section className="page" aria-label="Parking locations">
      <PageHeader
        eyebrow="Home / Search"
        title="Find your space"
        subtitle="Real-time availability across every parking zone."
      />
      <Notice tone="info">{DEMO_DATA_NOTICE}</Notice>

      <div className="locations-toolbar" role="group" aria-label="Filter locations">
        <label className="search">
          <Icon name="search" />
          <span className="sr-only">Search locations</span>
          <input
            type="search"
            className="search__input"
            placeholder="Search by name, code, or address"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="filters" role="group" aria-label="Availability filter">
          {(["all", "available", "closed"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={`filter-chip${filter === value ? " filter-chip--active" : ""}`}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {value === "all" ? "All" : value === "available" ? "Has space" : "Some closed"}
            </button>
          ))}
        </div>
      </div>

      {locationsQuery.isPending ? (
        <LoadingState label="Loading parking locations…" />
      ) : locationsQuery.isError ? (
        <ErrorState
          message={errorMessage(locationsQuery.error)}
          onRetry={() => void locationsQuery.refetch()}
          retryLabel="Retry"
        />
      ) : locations.length === 0 ? (
        <EmptyState
          title="No parking locations"
          description="There are no parking locations to show right now. Check back later."
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="No matching locations" description="Try a different search or filter." />
      ) : (
        <LocationsTable>
          {filtered.map((location) => (
            <LocationRow key={location.id} location={location} />
          ))}
        </LocationsTable>
      )}
    </section>
  );
}
