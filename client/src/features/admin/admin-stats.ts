import type { Location } from "../../shared/types";

export interface LotSummary {
  total: number;
  available: number;
  occupied: number;
  closed: number;
  /** Occupied share of all spaces, whole percent. */
  occupancyPct: number;
  availablePct: number;
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function summarize(locations: Location[]): LotSummary {
  const sum = locations.reduce(
    (acc, location) => ({
      total: acc.total + location.total,
      available: acc.available + location.spaceCounts.AVAILABLE,
      occupied: acc.occupied + location.spaceCounts.OCCUPIED,
      closed: acc.closed + location.spaceCounts.CLOSED,
    }),
    { total: 0, available: 0, occupied: 0, closed: 0 }
  );
  return { ...sum, occupancyPct: pct(sum.occupied, sum.total), availablePct: pct(sum.available, sum.total) };
}

export const locationOccupancyPct = (location: Location) => pct(location.spaceCounts.OCCUPIED, location.total);
