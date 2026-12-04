import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminOverview } from "./AdminOverview";
import { AdminSpaces } from "./AdminSpaces";
import { AdminSimulation } from "./AdminSimulation";
import { AdminTransactions } from "./AdminTransactions";
import { jsonResponse, mockFetch, renderWithProviders } from "../../test/utils";

const locations = [
  { id: "loc-1", code: "L1", name: "Demo Garage – Downtown", address: "1 St", latitude: 0, longitude: 0, isDemo: true, spaceCounts: { AVAILABLE: 6, OCCUPIED: 3, CLOSED: 1 }, total: 10 },
  { id: "loc-2", code: "L2", name: "Demo Lot – Nasr City", address: "2 St", latitude: 0, longitude: 0, isDemo: true, spaceCounts: { AVAILABLE: 10, OCCUPIED: 0, CLOSED: 0 }, total: 10 },
];
const spaces = Array.from({ length: 10 }, (_, i) => ({
  id: `s${i + 1}`,
  locationId: "loc-1",
  spaceCode: `S${String(i + 1).padStart(2, "0")}`,
  status: i === 1 ? "OCCUPIED" : i === 2 ? "CLOSED" : "AVAILABLE",
}));

const stats = {
  locations: 2,
  users: 5,
  spaces: { AVAILABLE: 16, OCCUPIED: 3, CLOSED: 1, total: 20 },
  bookings: { active: 2, completed: 4, cancelled: 1 },
  totalBilledEgp: 250,
  occupancyPercent: 15,
};

const routes = (url: string, init?: RequestInit) => {
  if (url.endsWith("/api/locations")) return jsonResponse({ locations });
  if (url.includes("/api/locations/loc-1/spaces")) return jsonResponse({ spaces });
  if (url.endsWith("/api/admin/dashboard")) return jsonResponse({ stats });
  if (url.endsWith("/api/admin/parking-activity")) return jsonResponse({ activity: [] });
  if (url.includes("/api/admin/spaces/") && init?.method === "PATCH")
    return jsonResponse({ space: { id: "s1", locationId: "loc-1", spaceCode: "S01", status: "CLOSED" } });
  return jsonResponse({}, 404);
};

describe("admin dashboards", () => {
  it("overview totals every location, lists occupancy and shows revenue + active bookings", async () => {
    mockFetch(routes);
    renderWithProviders(<AdminOverview />);
    expect(await screen.findByText("Available now")).toBeVisible();
    expect(screen.getByText("16")).toBeVisible(); // 6 + 10 available
    expect(screen.getByText("15%")).toBeVisible(); // 3 / 20 occupied

    const revenue = screen.getByText("Total revenue").closest(".stat-card");
    expect(within(revenue as HTMLElement).getByText("250 EGP")).toBeVisible();
    const active = screen.getByText("Active bookings").closest(".stat-card");
    expect(within(active as HTMLElement).getByText("2")).toBeVisible();

    const list = screen.getByRole("region", { name: "Occupancy by location" });
    expect(within(list).getByText("Demo Garage – Downtown")).toBeVisible();
    expect(within(list).getByText(/30% full/)).toBeVisible();

    // Occupancy history renders a sample from the dashboard snapshot.
    expect(screen.getByRole("region", { name: "Occupancy history" })).toBeVisible();
  });

  it("overview explains a load failure and offers retry", async () => {
    mockFetch(() => jsonResponse({ error: { code: "X", message: "boom" } }, 500));
    renderWithProviders(<AdminOverview />);
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((node) => /Couldn't load occupancy/.test(node.textContent ?? ""))).toBe(true);
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("spaces shows the first page of 8 with status text and pages onward", async () => {
    mockFetch(routes);
    const user = userEvent.setup();
    renderWithProviders(<AdminSpaces />);
    const grid = await screen.findByRole("list", { name: "Parking spaces" });
    expect(within(grid).getAllByRole("listitem")).toHaveLength(8);
    expect(within(grid).getByText("Occupied")).toBeVisible();
    expect(within(grid).getByText("Closed")).toBeVisible();
    expect(screen.getByText("1 / 2")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(within(screen.getByRole("list", { name: "Parking spaces" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("spaces closes an AVAILABLE space after confirmation and never offers close on an OCCUPIED one", async () => {
    const fetchSpy = mockFetch(routes);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderWithProviders(<AdminSpaces />);
    await screen.findByRole("list", { name: "Parking spaces" });

    // OCCUPIED (S02) and CLOSED (S03) spaces must not expose a Close action.
    expect(screen.queryByRole("button", { name: "Close S02" })).toBeNull();
    expect(screen.getByRole("button", { name: "Reopen S03" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Close S01" }));
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining("/api/admin/spaces/s1/close"),
        expect.objectContaining({ method: "PATCH" })
      )
    );
  });

  it("transactions show a cancelled booking with no duration instead of 0s", async () => {
    mockFetch((url) => {
      if (url.includes("/api/admin/transactions")) {
        return jsonResponse({
          items: [
            {
              bookingId: "b-cancelled",
              user: { id: "u1", name: "Cancel User", email: "cancel@example.com" },
              status: "CANCELLED",
              location: "L1",
              spaceCode: "S01",
              car: "Cancel's Car",
              startedAt: "2026-01-01T10:00:00.000Z",
              endedAt: "2026-01-01T10:00:30.000Z",
              durationSeconds: null,
              billableDays: null,
              dailyRateAtBooking: 10,
              finalCost: null,
            },
            {
              bookingId: "b-completed",
              user: { id: "u2", name: "Done User", email: "done@example.com" },
              status: "COMPLETED",
              location: "L1",
              spaceCode: "S02",
              car: "Done's Car",
              startedAt: "2026-01-01T10:00:00.000Z",
              endedAt: "2026-01-01T10:01:05.000Z",
              durationSeconds: 65,
              billableDays: 1,
              dailyRateAtBooking: 10,
              finalCost: 10,
            },
          ],
          total: 2,
          page: 1,
          pageSize: 20,
        });
      }
      return jsonResponse({}, 404);
    });

    renderWithProviders(<AdminTransactions />);

    const rows = await screen.findAllByTestId("admin-transaction-row");
    const cancelled = within(rows[0]);
    expect(cancelled.getByText("Cancelled")).toBeVisible();
    // Duration, days and final cost are all absent for a cancelled booking.
    expect(cancelled.getAllByText("—")).toHaveLength(3);
    expect(cancelled.queryByText("0s")).not.toBeInTheDocument();

    const completed = within(rows[1]);
    expect(completed.getByText("1m 5s")).toBeVisible();
    // Rate and final cost are both 10 EGP on this completed row.
    expect(completed.getAllByText("10 EGP")).toHaveLength(2);
  });

  it("simulation can be paused, resumed and reset", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminSimulation />);
    expect(screen.getByRole("status")).toHaveTextContent(/Simulation active/);
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("status")).toHaveTextContent("Simulation paused.");
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("status")).toHaveTextContent(/Simulation active/);
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByLabelText("Elapsed time")).toHaveTextContent("00:00:00");
  });
});