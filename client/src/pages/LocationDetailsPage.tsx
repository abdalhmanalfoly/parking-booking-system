import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { locationsApi } from "../api/locations";
import { queryKeys } from "../lib/query";
import { isApiError } from "../shared/api";
import { errorMessage, serverMessage } from "../shared/errors";
import { EmptyState, ErrorState, LoadingState, Notice } from "../shared/ui";
import type { Space } from "../shared/types";
import { SpaceGrid } from "../features/spaces/SpaceGrid";
import { BookingConfirmation } from "../features/booking-create/BookingConfirmation";
import { DEMO_DATA_NOTICE } from "../features/locations/LocationCard";
import { Icon } from "../shared/icons";


/**
 * Location details: header (name, address, demo notice, counts), a CSS-Grid space picker,
 * and an inline booking confirmation for a selected AVAILABLE space.
 */
export function LocationDetailsPage() {
  const { locationId = "" } = useParams<{ locationId: string }>();
  const [selectedSpace, setSelectedSpace] = useState<Space | null>(null);

  const locationQuery = useQuery({
    queryKey: queryKeys.location(locationId),
    queryFn: async () => (await locationsApi.get(locationId)).location,
    enabled: locationId.length > 0,
  });

  const spacesQuery = useQuery({
    queryKey: queryKeys.spaces(locationId),
    queryFn: async () => (await locationsApi.spaces(locationId)).spaces,
    enabled: locationId.length > 0,
  });
  const locationNotFound =
    (isApiError(locationQuery.error) &&
      (locationQuery.error.status === 404 || locationQuery.error.code === "NOT_FOUND")) ||
    (isApiError(spacesQuery.error) && (spacesQuery.error.status === 404 || spacesQuery.error.code === "NOT_FOUND"));
  const location = locationQuery.data;
  const spaces = spacesQuery.data ?? [];
  // Prefer the freshly fetched row so a space taken by someone else cannot stay "selected".
  const currentSelectedSpace = selectedSpace
    ? (spaces.find((space) => space.id === selectedSpace.id) ?? selectedSpace)
    : null;


  const isLoading = locationQuery.isLoading || spacesQuery.isLoading;
  const loadError = locationQuery.error ?? spacesQuery.error ?? null;

  const retry = () => {
    void locationQuery.refetch();
    void spacesQuery.refetch();
  };

  if (locationNotFound) {
    return (
      <section className="page stack">
        <div className="state state--error" role="alert">
          <p className="state__title">Location not found</p>
          <p className="state__text">
            We couldn't find this parking location. It may have been removed or the link is wrong.
            {serverMessage(loadError) ? ` (${serverMessage(loadError)})` : ""}
          </p>
          <p>
            <Link to="/app/locations" className="btn btn--ghost">
              Back to locations
            </Link>
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="page stack">
      <p>
        <Link to="/app/locations" className="back-link"><Icon name="back" /> Back to locations</Link>
      </p>

      {isLoading && <LoadingState label="Loading location…" />}

      {!isLoading && loadError && (
        <ErrorState message={`Couldn't load this location. ${errorMessage(loadError)}`} onRetry={retry} />
      )}

      {!isLoading && !loadError && location && (
        <>
          <header className="page__header">
            <p className="page__eyebrow">Choose a space</p>
            <h1 className="page__title">{location.name}</h1>
            <p className="page__subtitle">{location.address}</p>
          </header>

          {location.isDemo && <Notice tone="info">{DEMO_DATA_NOTICE}</Notice>}

          <div className="availability-strip">
            <div><span className="status status--available"><Icon name="available" />Available</span><strong className="num">{location.spaceCounts.AVAILABLE}</strong></div>
            <div><span className="status status--occupied"><Icon name="occupied" />Occupied</span><strong className="num">{location.spaceCounts.OCCUPIED}</strong></div>
            <div><span className="status status--closed"><Icon name="closed" />Closed</span><strong className="num">{location.spaceCounts.CLOSED}</strong></div>
            <div><span className="muted">Total</span><strong className="num">{location.total}</strong></div>
          </div>

          {spaces.length === 0 ? (
            <EmptyState
              title="No parking spaces"
              description="This location has no spaces configured yet. Check back later."
            />
          ) : (
            <>
              <section className="card stack">
                <div className="section-header">
                  <p className="section-header__eyebrow">Live availability</p>
                  <h2 style={{ margin: 0 }}>Parking spaces</h2>
                  <p className="muted">Select an available space to continue.</p>
                </div>
              <SpaceGrid
                spaces={spaces}
                selectedSpaceId={selectedSpace?.id ?? null}
                onSelect={(space) => setSelectedSpace(space)}
              />

              {currentSelectedSpace && (
                <BookingConfirmation
                  location={location}
                  space={currentSelectedSpace}
                  spaces={spaces}
                  onBack={() => setSelectedSpace(null)}
                />
              )}
              </section>
            </>
          )}
        </>
      )}
    </section>
  );
}