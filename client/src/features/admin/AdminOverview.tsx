import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import { locationsApi } from "../../api/locations";
import { queryKeys, STALE_TIME } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { formatEgp } from "../../shared/format";
import { Icon } from "../../shared/icons";
import type { IconName } from "../../shared/icon-names";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../../shared/ui";
import { locationOccupancyPct, summarize } from "./admin-stats";

/** How many occupancy samples the rolling history chart keeps (oldest first). */
const HISTORY_LENGTH = 12;
/** The server exposes no time-series endpoint, so we sample the dashboard snapshot. */
const DASHBOARD_REFRESH_MS = 15_000;

function OccupancyRing({ value }: { value: number }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg className="ring" viewBox="0 0 64 64" aria-hidden="true">
      <circle className="ring__track" cx="32" cy="32" r={radius} />
      <circle
        className="ring__value"
        cx="32"
        cy="32"
        r={radius}
        strokeDasharray={`${(value / 100) * circumference} ${circumference}`}
        transform="rotate(-90 32 32)"
      />
    </svg>
  );
}

function StatCard({ label, value, icon, children }: { label: string; value: string; icon: IconName; children?: React.ReactNode }) {
  return (
    <div className="stat-card">
      <div className="stat-card__top">
        <span className="stat-card__label">{label}</span>
        <span className="stat-card__icon"><Icon name={icon} /></span>
      </div>
      <strong className="stat-card__value num">{value}</strong>
      {children}
    </div>
  );
}

/**
 * Rolling occupancy history. The backend has no historical series, so each fresh
 * dashboard snapshot appends one sample; the chart shows the last {@link HISTORY_LENGTH}.
 */
function useOccupancyHistory(current: number | undefined): number[] {
  const [samples, setSamples] = useState<number[]>([]);
  const lastRef = useRef<number | null>(null);
  useEffect(() => {
    if (current === undefined) return;
    if (lastRef.current === current) return;
    lastRef.current = current;
    setSamples((prev) => [...prev, current].slice(-HISTORY_LENGTH));
  }, [current]);
  return samples;
}

function OccupancyHistory({ samples }: { samples: number[] }) {
  const latest = samples.length > 0 ? samples[samples.length - 1] : 0;
  return (
    <section className="card stack" aria-label="Occupancy history">
      <div className="section-header">
        <h2 style={{ margin: 0 }}>Occupancy history</h2>
        <p className="muted">Sampled every {DASHBOARD_REFRESH_MS / 1000}s · latest {latest}%</p>
      </div>
      {samples.length === 0 ? (
        <p className="muted">Waiting for the first sample…</p>
      ) : (
        <>
          {/* Decorative bars; the same numbers are available as text in the caption. */}
          <div className="hist-chart" aria-hidden="true">
            {samples.map((value, index) => (
              <span
                key={index}
                className="hist-bar"
                style={{ height: `${Math.max(2, value)}%` }}
              />
            ))}
          </div>
          <p className="muted num">
            {samples.length} {samples.length === 1 ? "sample" : "samples"} · min {Math.min(...samples)}% · max {Math.max(...samples)}%
          </p>
        </>
      )}
    </section>
  );
}

/** Live lot dashboard: GET /locations for per-location occupancy, GET /admin/dashboard for totals. */
export function AdminOverview() {
  const query = useQuery({
    queryKey: queryKeys.locations,
    queryFn: locationsApi.list,
    staleTime: STALE_TIME.locations,
  });
  const dashboard = useQuery({
    queryKey: queryKeys.adminDashboard,
    queryFn: adminApi.dashboard,
    staleTime: STALE_TIME.locations,
    refetchInterval: DASHBOARD_REFRESH_MS,
  });

  const locations = query.data?.locations ?? [];
  const totals = summarize(locations);
  const stats = dashboard.data?.stats;
  const history = useOccupancyHistory(stats?.occupancyPercent);

  return (
    <section className="page stack" aria-label="Overview">
      <PageHeader eyebrow="Admin / Overview" title="Overview" subtitle="Live occupancy and revenue across every parking location." />

      {query.isLoading && <LoadingState label="Loading occupancy…" />}
      {!query.isLoading && query.error && (
        <ErrorState message={`Couldn't load occupancy. ${errorMessage(query.error)}`} onRetry={() => void query.refetch()} />
      )}

      {!query.isLoading && !query.error && locations.length === 0 && (
        <EmptyState title="No parking locations" description="Locations appear here as soon as they are configured." />
      )}

      {!query.isLoading && !query.error && locations.length > 0 && (
        <>
          <div className="stat-grid">
            <StatCard label="Available now" value={String(totals.available)} icon="car">
              <div className="meter" role="img" aria-label={`${totals.availablePct}% of spaces available`}>
                <span className="meter__fill meter__fill--ok" style={{ width: `${totals.availablePct}%` }} />
              </div>
              <span className="muted">{totals.availablePct}% of {totals.total} spaces</span>
            </StatCard>
            <StatCard label="Occupancy" value={`${totals.occupancyPct}%`} icon="live">
              <OccupancyRing value={totals.occupancyPct} />
            </StatCard>
            <StatCard label="Occupied" value={String(totals.occupied)} icon="users" />
            <StatCard label="Closed" value={String(totals.closed)} icon="lock" />
            <StatCard label="Total revenue" value={stats ? formatEgp(stats.totalBilledEgp) : "—"} icon="wallet">
              <span className="muted">Completed bookings, lifetime</span>
            </StatCard>
            <StatCard label="Active bookings" value={stats ? String(stats.bookings.active) : "—"} icon="active">
              <span className="muted">{stats ? `${stats.bookings.completed} completed · ${stats.bookings.cancelled} cancelled` : "Loading totals…"}</span>
            </StatCard>
          </div>

          {dashboard.error && (
            <ErrorState message={`Couldn't load totals. ${errorMessage(dashboard.error)}`} onRetry={() => void dashboard.refetch()} />
          )}

          <OccupancyHistory samples={history} />

          <section className="card" aria-label="Occupancy by location">
            <div className="section-header">
              <h2 style={{ margin: 0 }}>Occupancy by location</h2>
              <p className="muted">{locations.length} {locations.length === 1 ? "location" : "locations"}</p>
            </div>
            <ul className="occupancy-list">
              {locations.map((location) => {
                const share = locationOccupancyPct(location);
                return (
                  <li key={location.id}>
                    <div className="occupancy-list__row">
                      <span>{location.name}</span>
                      <span className="num muted">{share}% full · {location.spaceCounts.AVAILABLE}/{location.total} free</span>
                    </div>
                    <div className="meter" role="img" aria-label={`${location.name} is ${share}% full`}>
                      <span className={`meter__fill${share >= 80 ? " meter__fill--danger" : ""}`} style={{ width: `${share}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </section>
  );
}