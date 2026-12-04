/** Route for a location's details page (spaces grid); id is URL-encoded. */
export function locationDetailsPath(locationId: string): string {
  return `/app/locations/${encodeURIComponent(locationId)}`;
}
