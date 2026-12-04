import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocationsPage } from "./LocationsPage";
import { jsonResponse, mockFetch, renderWithProviders } from "../test/utils";

const locations = [
  {
    id: "loc-1",
    code: "L1",
    name: "Demo Garage – Downtown",
    address: "1 Demo Street",
    latitude: 30.04,
    longitude: 31.23,
    isDemo: true,
    spaceCounts: { AVAILABLE: 3, OCCUPIED: 5, CLOSED: 2 },
    total: 10,
  },
  {
    id: "loc-2",
    code: "L2",
    name: "Demo Garage – Airport",
    address: "2 Demo Road",
    latitude: 30.11,
    longitude: 31.4,
    isDemo: true,
    spaceCounts: { AVAILABLE: 10, OCCUPIED: 0, CLOSED: 0 },
    total: 10,
  },
];

describe("LocationsPage", () => {
  it("renders real backend data with counts, the demo notice and details links", async () => {
    mockFetch((url) =>
      url.endsWith("/api/locations") ? jsonResponse({ locations }) : jsonResponse({}, 404)
    );

    renderWithProviders(<LocationsPage />, { route: "/app/locations" });

    expect(await screen.findByText("Demo Garage – Downtown")).toBeVisible();
    const card = screen.getByLabelText("Demo Garage – Downtown");
    expect(within(card).getByText("1 Demo Street")).toBeVisible();
    expect(within(card).getByText("3")).toBeVisible();
    expect(within(card).getByText("5")).toBeVisible();
    expect(within(card).getByText("2")).toBeVisible();
    expect(within(card).getByText("10")).toBeVisible();
    expect(
      screen.getByText(/Demonstration data: locations and coordinates are demo data/i)
    ).toBeVisible();
    expect(within(card).getByRole("link", { name: "View spaces" })).toHaveAttribute(
      "href",
      "/app/locations/loc-1"
    );
  });

  it("recovers from a failed load when Retry is pressed", async () => {
    let calls = 0;
    mockFetch((url) => {
      if (!url.endsWith("/api/locations")) return jsonResponse({}, 404);
      calls += 1;
      return calls === 1
        ? jsonResponse({ error: { code: "INTERNAL", message: "boom" } }, 500)
        : jsonResponse({ locations });
    });

    const user = userEvent.setup();
    renderWithProviders(<LocationsPage />, { route: "/app/locations" });

    const alert = await screen.findByRole("alert");
    expect(alert).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Demo Garage – Downtown")).toBeVisible();
    expect(calls).toBeGreaterThanOrEqual(2);
  });

  it("shows an empty state when the backend has no locations", async () => {
    mockFetch((url) =>
      url.endsWith("/api/locations") ? jsonResponse({ locations: [] }) : jsonResponse({}, 404)
    );

    renderWithProviders(<LocationsPage />, { route: "/app/locations" });

    expect(await screen.findByText("No parking locations")).toBeVisible();
  });
});
