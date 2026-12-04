import { describe, expect, it } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import type { QueryClient } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { LocationDetailsPage } from "./LocationDetailsPage";
import {
  jsonResponse,
  makeAuthState,
  makeBooking,
  mockFetch,
  renderWithAuth,
} from "../test/utils";

const location = {
  id: "loc-1",
  code: "L1",
  name: "Demo Garage – Downtown",
  address: "1 Demo Street",
  latitude: 30.04,
  longitude: 31.23,
  isDemo: true,
  spaceCounts: { AVAILABLE: 1, OCCUPIED: 1, CLOSED: 1 },
  total: 3,
};

const spaces = [
  { id: "space-1", locationId: "loc-1", spaceCode: "S01", status: "AVAILABLE" },
  { id: "space-2", locationId: "loc-1", spaceCode: "S02", status: "OCCUPIED" },
  { id: "space-3", locationId: "loc-1", spaceCode: "S03", status: "CLOSED" },
];

function renderDetails(authOverrides = {}, queryClient?: QueryClient) {
  return renderWithAuth(
    <Routes>
      <Route path="/app/locations/:locationId" element={<LocationDetailsPage />} />
      <Route path="/app/active" element={<p>Active screen</p>} />
    </Routes>,
    { route: "/app/locations/loc-1", auth: makeAuthState(authOverrides), queryClient }
  );
}

function mockBase(overrides: { verifyStatus?: string; create?: () => Response; dailyRateEgp?: number } = {}) {
  return mockFetch((url, init) => {
    if (url.endsWith("/api/health")) return jsonResponse({ status: "ok", dailyRateEgp: overrides.dailyRateEgp ?? 10 });
    if (url.endsWith("/api/locations/loc-1")) return jsonResponse({ location });
    if (url.endsWith("/api/locations/loc-1/spaces")) return jsonResponse({ spaces });
    if (url.endsWith("/api/spaces/space-1")) {
      return jsonResponse({
        space: { ...spaces[0], status: overrides.verifyStatus ?? "AVAILABLE", location: { id: "loc-1", name: location.name, code: location.code } },
      });
    }
    if (url.endsWith("/api/bookings") && init?.method === "POST") {
      return overrides.create?.() ?? jsonResponse({ booking: makeBooking() }, 201);
    }
    return jsonResponse({}, 404);
  });
}

describe("LocationDetailsPage", () => {
  it("renders the space grid with identifiers, text labels and correct disabled states", async () => {
    mockBase();
    renderDetails();

    expect(await screen.findByText("S01")).toBeVisible();
    const available = screen.getByRole("button", { name: /S01/ });
    const occupied = screen.getByRole("button", { name: /S02/ });
    const closed = screen.getByRole("button", { name: /S03/ });

    expect(available).toBeEnabled();
    expect(available).toHaveAccessibleName(/Available/);
    expect(occupied).toBeDisabled();
    expect(occupied).toHaveAccessibleName(/Occupied/);
    expect(closed).toBeDisabled();
    expect(closed).toHaveAccessibleName(/Closed/);
    expect(screen.getByText(/Demonstration data/i)).toBeVisible();
  });

  it("cannot activate an OCCUPIED space", async () => {
    mockBase();
    const user = userEvent.setup();
    renderDetails();

    const occupied = await screen.findByRole("button", { name: /S02/ });
    await user.click(occupied);

    expect(screen.queryByRole("heading", { name: "Confirm booking" })).not.toBeInTheDocument();
  });

  it("shows the confirmation content after selecting an AVAILABLE space", async () => {
    mockBase();
    const user = userEvent.setup();
    renderDetails();

    await user.click(await screen.findByRole("button", { name: /S01/ }));

    const panel = screen.getByRole("region", { name: "Confirm booking" });
    expect(within(panel).getByText("Demo Garage – Downtown")).toBeVisible();
    expect(within(panel).getByText("S01")).toBeVisible();
    expect(within(panel).getByText("Test's Car")).toBeVisible();
    expect(within(panel).getByText("Booking starts immediately")).toBeVisible();
    expect(within(panel).getByText("10 EGP per started 24-hour period")).toBeVisible();
    expect(within(panel).getByText("Billing begins at confirmation")).toBeVisible();
  });

  it("shows the server-configured daily rate, not a hardcoded value", async () => {
    mockBase({ dailyRateEgp: 25 });
    const user = userEvent.setup();
    renderDetails();

    await user.click(await screen.findByRole("button", { name: /S01/ }));

    const panel = screen.getByRole("region", { name: "Confirm booking" });
    expect(await within(panel).findByText("25 EGP per started 24-hour period")).toBeVisible();
    expect(within(panel).queryByText("10 EGP per started 24-hour period")).not.toBeInTheDocument();
  });

  it("re-verifies availability and submits exactly once, then navigates to the active booking", async () => {
    let posts = 0;
    mockBase({
      create: () => {
        posts += 1;
        return jsonResponse({ booking: makeBooking() }, 201);
      },
    });
    const user = userEvent.setup();
    renderDetails();

    await user.click(await screen.findByRole("button", { name: /S01/ }));
    await user.dblClick(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText("Active screen")).toBeVisible();
    expect(posts).toBe(1);
  });

  it("disables confirmation when the selected space is taken by someone else", async () => {
    let spaceCalls = 0;
    mockFetch((url, init) => {
      if (url.endsWith("/api/locations/loc-1")) return jsonResponse({ location });
      if (url.endsWith("/api/locations/loc-1/spaces")) {
        spaceCalls += 1;
        const next = spaceCalls === 1
          ? spaces
          : spaces.map((space) => (space.id === "space-1" ? { ...space, status: "OCCUPIED" } : space));
        return jsonResponse({ spaces: next });
      }
      if (url.endsWith("/api/bookings") && init?.method === "POST") {
        return jsonResponse({ booking: makeBooking() }, 201);
      }
      return jsonResponse({}, 404);
    });
    const user = userEvent.setup();
    const { queryClient } = renderDetails();

    await user.click(await screen.findByRole("button", { name: /S01/ }));
    expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["locations"] });
    });

    expect(await screen.findByText(/This space is no longer available/i)).toBeVisible();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();
  });

  it("refuses to submit and explains when re-verification finds the space taken", async () => {
    let posts = 0;
    mockBase({
      verifyStatus: "OCCUPIED",
      create: () => {
        posts += 1;
        return jsonResponse({ booking: makeBooking() }, 201);
      },
    });
    const user = userEvent.setup();
    renderDetails();

    await user.click(await screen.findByRole("button", { name: /S01/ }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText("This space is no longer available.")).toBeVisible();
    expect(posts).toBe(0);
  });

  it("refreshes availability and explains a server conflict", async () => {
    let spaceCalls = 0;
    mockFetch((url, init) => {
      if (url.endsWith("/api/locations/loc-1")) return jsonResponse({ location });
      if (url.endsWith("/api/locations/loc-1/spaces")) {
        spaceCalls += 1;
        return jsonResponse({ spaces });
      }
      if (url.endsWith("/api/spaces/space-1")) {
        return jsonResponse({
          space: { ...spaces[0], location: { id: "loc-1", name: location.name, code: location.code } },
        });
      }
      if (url.endsWith("/api/bookings") && init?.method === "POST") {
        return jsonResponse(
          { error: { code: "SPACE_NOT_AVAILABLE", message: "Space is already booked" } },
          409
        );
      }
      return jsonResponse({}, 404);
    });
    const user = userEvent.setup();
    renderDetails();

    await user.click(await screen.findByRole("button", { name: /S01/ }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText("This space is no longer available.")).toBeVisible();
    expect(screen.getByText(/Space is already booked/)).toBeVisible();
    await waitFor(() => expect(spaceCalls).toBeGreaterThanOrEqual(2));
  });

  it("explains an existing active booking and links to it", async () => {
    mockBase({
      create: () =>
        jsonResponse(
          {
            error: {
              code: "USER_HAS_ACTIVE_BOOKING",
              message: "You already have an active booking",
            },
          },
          409
        ),
    });
    const user = userEvent.setup();
    renderDetails();

    await user.click(await screen.findByRole("button", { name: /S01/ }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already have an active booking/i);
    expect(screen.getByRole("link", { name: "View your active booking" })).toHaveAttribute(
      "href",
      "/app/active"
    );
  });
});
