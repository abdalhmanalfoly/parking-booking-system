import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MapPage } from "./MapPage";
import { jsonResponse, mockFetch, renderWithProviders } from "../test/utils";

const locations = [
  {
    id: "loc-1",
    code: "L1",
    name: "Alpha Garage",
    latitude: 30.04,
    longitude: 31.23,
    isDemo: true,
    available: 3,
    total: 10,
  },
  {
    id: "loc-2",
    code: "L2",
    name: "Beta Garage",
    latitude: 30.11,
    longitude: 31.4,
    isDemo: true,
    available: 7,
    total: 10,
  },
  {
    id: "loc-3",
    code: "L3",
    name: "Broken Coordinates",
    latitude: null,
    longitude: 31.4,
    isDemo: true,
    available: 1,
    total: 10,
  },
  {
    id: "loc-4",
    code: "L4",
    name: "Out Of Range",
    latitude: 200,
    longitude: 31.4,
    isDemo: true,
    available: 1,
    total: 10,
  },
];

function mockMap(locationsPayload = locations) {
  return mockFetch((url) =>
    url.endsWith("/api/locations/map")
      ? jsonResponse({ locations: locationsPayload })
      : jsonResponse({}, 404)
  );
}

describe("MapPage", () => {
  it("creates one marker per location with valid coordinates and notes the rest", async () => {
    mockMap();
    renderWithProviders(<MapPage />, { route: "/app/map" });

    expect(await screen.findByRole("link", { name: /Alpha Garage/ })).toBeVisible();
    await waitFor(() => {
      expect(document.querySelectorAll(".leaflet-marker-icon")).toHaveLength(2);
    });
    expect(screen.getByText(/2 locations have no valid coordinates/i)).toBeVisible();
    expect(screen.getByText(/Broken Coordinates, Out Of Range/)).toBeVisible();
  });

  it("lists every location as an accessible alternative to the map", async () => {
    mockMap();
    renderWithProviders(<MapPage />, { route: "/app/map" });

    expect(await screen.findByRole("link", { name: /Alpha Garage — 3\/10 available/ })).toHaveAttribute(
      "href",
      "/app/locations/loc-1"
    );
    expect(screen.getByRole("link", { name: /Broken Coordinates — 1\/10 available/ })).toBeVisible();
  });

  it("selects a marker and links to its details page", async () => {
    mockMap();
    renderWithProviders(<MapPage />, { route: "/app/map" });

    await waitFor(() => {
      expect(document.querySelectorAll(".leaflet-marker-icon")).toHaveLength(2);
    });
    const icons = [...document.querySelectorAll<HTMLElement>(".leaflet-marker-icon")];
    fireEvent.click(icons[0]);

    expect(await screen.findByLabelText("Selected location: Alpha Garage")).toBeVisible();
    expect(screen.getByRole("link", { name: "View spaces" })).toHaveAttribute(
      "href",
      "/app/locations/loc-1"
    );
  });

  it("recovers from an API error when Retry is pressed", async () => {
    let calls = 0;
    mockFetch((url) => {
      if (!url.endsWith("/api/locations/map")) return jsonResponse({}, 404);
      calls += 1;
      return calls === 1
        ? jsonResponse({ error: { code: "INTERNAL", message: "boom" } }, 500)
        : jsonResponse({ locations });
    });

    const user = userEvent.setup();
    renderWithProviders(<MapPage />, { route: "/app/map" });

    expect(await screen.findByRole("alert")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByRole("link", { name: /Alpha Garage/ })).toBeVisible();
  });

  it("shows an empty state with no locations", async () => {
    mockMap([]);
    renderWithProviders(<MapPage />, { route: "/app/map" });
    expect(await screen.findByText("No parking locations")).toBeVisible();
  });
});
