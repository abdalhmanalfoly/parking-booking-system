import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { locationsApi } from "../api/locations";
import { queryKeys, STALE_TIME } from "../lib/query";
import { L } from "../shared/leaflet";
import { errorMessage } from "../shared/errors";
import { locationDetailsPath } from "../features/locations/locationDetailsPath";
import { partitionValidCoordinates } from "../features/map/coordinates";
import { EmptyState, ErrorState, LoadingState, Notice, PageHeader } from "../shared/ui";
import { Icon } from "../shared/icons";
import type { MapLocation } from "../shared/types";

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * Map of parking locations. Only locations with valid finite coordinates become markers;
 * the rest are listed in a visible note and remain reachable through the list below the map.
 */
export function MapPage() {
  const [selected, setSelected] = useState<MapLocation | null>(null);

  const mapQuery = useQuery({
    queryKey: queryKeys.mapLocations,
    queryFn: locationsApi.map,
    staleTime: STALE_TIME.locations,
  });

  const locations = useMemo(() => mapQuery.data?.locations ?? [], [mapQuery.data]);
  const { valid, invalid } = useMemo(() => partitionValidCoordinates(locations), [locations]);

  return (
    <section className="page map-page" style={{ minWidth: 0 }}>
      <PageHeader
        eyebrow="Map"
        title="Parking map"
        subtitle="Tap a marker for live availability, or use the list below."
      />

      {mapQuery.isPending ? (
        <LoadingState label="Loading the map…" />
      ) : mapQuery.isError ? (
        <ErrorState
          message={errorMessage(mapQuery.error)}
          onRetry={() => void mapQuery.refetch()}
          retryLabel="Retry"
        />
      ) : locations.length === 0 ? (
        <EmptyState
          title="No parking locations"
          description="There are no parking locations to show right now."
        />
      ) : (
        <>
          <MapCanvas locations={valid} onSelect={setSelected} />

          {selected && (
            <article className="card card--raised map-selection" aria-label={`Selected location: ${selected.name}`}>
              <div className="map-selection__head">
                <span className="location-card__icon"><Icon name="pin" /></span>
                <div style={{ minWidth: 0 }}>
                  <h2 className="card__title" style={{ marginTop: 0 }}>{selected.name}</h2>
                  <p className="muted num"><strong>{selected.available}</strong> of <strong>{selected.total}</strong> spaces available</p>
                </div>
              </div>
              <Link className="btn btn--primary" to={locationDetailsPath(selected.id)}>
                View spaces <Icon name="chevron" />
              </Link>
            </article>
          )}

          {invalid.length > 0 && (
            <Notice tone="warning">
              {invalid.length === 1
                ? "1 location has no valid coordinates and is not shown on the map"
                : `${invalid.length} locations have no valid coordinates and are not shown on the map`}
              : {invalid.map((location) => location.name).join(", ")}.
            </Notice>
          )}

          <section className="stack">
            <h2 className="card__title" style={{ margin: 0 }}>All locations</h2>
            <ul className="map-list">
              {locations.map((location) => (
                <li key={location.id}>
                  <Link to={locationDetailsPath(location.id)} aria-label={`${location.name} — ${location.available}/${location.total} available`}>
                    <Icon name="pin" />
                    <span className="map-list__name">{location.name}</span>
                    <span className="status status--available num">{location.available}/{location.total} available</span>
                    <Icon name="chevron" className="icon--sm" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </section>
  );
}

function MapCanvas({
  locations,
  onSelect,
}: {
  locations: MapLocation[];
  onSelect: (location: MapLocation) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, { scrollWheelZoom: false });
    mapRef.current = map;

    const tiles = L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 });
    tiles.on("tileerror", () => setTileError(true));
    tiles.addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    map.setView([30.0444, 31.2357], 11);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const points: L.LatLngExpression[] = [];

    for (const location of locations) {
      const point: L.LatLngExpression = [location.latitude, location.longitude];
      points.push(point);
      const marker = L.marker(point, { title: location.name, alt: location.name });
      marker.bindTooltip(location.name);
      marker.on("click", () => onSelect(location));
      marker.addTo(layer);
    }

    if (points.length === 1) {
      map.setView(points[0], 14);
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points).pad(0.2));
    }
  }, [locations, onSelect]);

  return (
    <div className="stack">
      {tileError && (
        <Notice tone="warning">
          Map tiles could not be loaded. The location list below still works.
        </Notice>
      )}
      <div className="map__frame">
        <div ref={containerRef} role="region" aria-label="Map of parking locations" className="map" />
      </div>
    </div>
  );
}
