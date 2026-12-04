import { api } from "../shared/api";
import type { Location, MapLocation, Space, SpaceWithLocation } from "../shared/types";

export const locationsApi = {
  list: () => api.get<{ locations: Location[] }>("/locations"),
  map: () => api.get<{ locations: MapLocation[] }>("/locations/map"),
  get: (id: string) => api.get<{ location: Location }>(`/locations/${encodeURIComponent(id)}`),
  spaces: (id: string) =>
    api.get<{ spaces: Space[] }>(`/locations/${encodeURIComponent(id)}/spaces`),
  space: (spaceId: string) => api.get<{ space: SpaceWithLocation }>(`/spaces/${encodeURIComponent(spaceId)}`),
};
