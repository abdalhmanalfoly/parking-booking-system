/**
 * Pure coordinate validation for map markers. A location may only become a marker when it has
 * finite, in-range WGS84 coordinates; anything missing, non-numeric, non-finite (NaN/Infinity),
 * or out of range (latitude outside [-90, 90], longitude outside [-180, 180]) is excluded
 * from the map and listed in a visible note instead.
 */

export interface CoordinateCarrier {
  latitude?: unknown;
  longitude?: unknown;
}

/** True when `value` is a finite number within `[min, max]`. */
function inFiniteRange(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/** True when a location has valid finite in-range latitude AND longitude. */
export function hasValidCoordinates(location: CoordinateCarrier | null | undefined): boolean {
  if (location == null) return false;
  return inFiniteRange(location.latitude, -90, 90) && inFiniteRange(location.longitude, -180, 180);
}

export interface CoordinatePartition<T> {
  /** Locations with valid finite in-range coordinates (map-eligible). */
  valid: T[];
  /** Locations missing coordinates, non-numeric, non-finite, or out of range. */
  invalid: T[];
}

/** Split locations into map-eligible vs. excluded (missing/invalid/out-of-range coordinates). */
export function partitionValidCoordinates<T extends CoordinateCarrier>(
  locations: readonly T[],
): CoordinatePartition<T> {
  const valid: T[] = [];
  const invalid: T[] = [];
  for (const location of locations) {
    if (hasValidCoordinates(location)) valid.push(location);
    else invalid.push(location);
  }
  return { valid, invalid };
}
