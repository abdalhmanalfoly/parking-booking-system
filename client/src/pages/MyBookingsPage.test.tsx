import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MyBookingsPage } from "./MyBookingsPage";
import { jsonResponse, makeBooking, mockFetch, renderWithAuth } from "../test/utils";
import { formatDateTime, formatDuration, formatEgp } from "../shared/format";
import type { Booking, BookingStatus } from "../shared/types";

afterEach(() => {
  vi.restoreAllMocks();
});

function bookingForStatus(status: BookingStatus | undefined): Booking {
  const tag = status ?? "ALL";
  return makeBooking({
    id: `booking-${tag}`,
    status: status ?? "COMPLETED",
    location: { id: "loc-1", name: `Location ${tag}` },
    space: { id: "space-1", spaceCode: `SPACE-${tag}` },
    car: { id: "car-1", name: `Car ${tag}` },
  });
}

/** Mock returns one distinguishable booking per requested status filter. */
function mockBookingsByStatus(requestedUrls: string[]) {
  return mockFetch((url) => {
    requestedUrls.push(url);
    const status = new URL(url, "http://test").searchParams.get("status") as BookingStatus | null;
    return jsonResponse({ bookings: [bookingForStatus(status ?? undefined)] });
  });
}

describe("MyBookingsPage tabs", () => {
  it("has an accessible tablist with All / ACTIVE / COMPLETED / CANCELLED tabs", async () => {
    mockFetch(() => jsonResponse({ bookings: [] }));
    renderWithAuth(<MyBookingsPage />);

    const tablist = await screen.findByRole("tablist");
    expect(tablist).toBeInTheDocument();

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["All", "ACTIVE", "COMPLETED", "CANCELLED"]);

    // All is selected initially.
    expect(screen.getByRole("tab", { name: "All" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "ACTIVE" })).toHaveAttribute("aria-selected", "false");
  });

  it("All tab requests /bookings with no status filter and renders that data", async () => {
    const requestedUrls: string[] = [];
    mockBookingsByStatus(requestedUrls);
    renderWithAuth(<MyBookingsPage />);

    expect(await screen.findByText("Location ALL")).toBeVisible();

    const bookingsRequests = requestedUrls.filter((u) => u.includes("/api/bookings"));
    expect(bookingsRequests.some((u) => u.endsWith("/api/bookings"))).toBe(true);
    expect(bookingsRequests.some((u) => u.includes("status="))).toBe(false);
  });

  it.each([
    ["ACTIVE", "ACTIVE"],
    ["COMPLETED", "COMPLETED"],
    ["CANCELLED", "CANCELLED"],
  ] as const)("tab %s requests ?status=%s and renders that data", async (label, status) => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];
    mockBookingsByStatus(requestedUrls);
    renderWithAuth(<MyBookingsPage />);

    await screen.findByText("Location ALL");
    await user.click(screen.getByRole("tab", { name: label }));

    expect(await screen.findByText(`Location ${status}`)).toBeVisible();
    expect(requestedUrls.some((u) => u.includes(`/api/bookings?status=${status}`))).toBe(true);
    expect(screen.getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true");

    // No client-side re-filtering: rendered list is exactly what the backend returned.
    expect(screen.getByText(`SPACE-${status}`)).toBeVisible();
    expect(screen.getByText(`Car ${status}`)).toBeVisible();
  });
});

describe("MyBookingsPage cards", () => {
  it("renders status, location, space, car, start, end, duration and final cost", async () => {
    const booking = makeBooking({
      id: "b-1",
      status: "COMPLETED",
      location: { id: "loc-1", name: "Demo Garage – Downtown" },
      space: { id: "space-1", spaceCode: "S07" },
      car: { id: "car-1", name: "Ada's Car" },
      startedAt: "2026-01-01T10:00:00.000Z",
      endedAt: "2026-01-01T10:05:00.000Z",
      durationSeconds: 300,
      elapsedSeconds: 300,
      finalCost: 10,
      billableDays: 1,
      canCancel: false,
      canComplete: false,
      estimatedCost: null,
    });
    mockFetch(() => jsonResponse({ bookings: [booking] }));
    renderWithAuth(<MyBookingsPage />);

    expect(await screen.findByText("Demo Garage – Downtown")).toBeVisible();
    expect(screen.getByText("Completed")).toBeVisible(); // status label, not colour only
    expect(screen.getByText("S07")).toBeVisible(); // space
    expect(screen.getByText("Ada's Car")).toBeVisible(); // car
    expect(screen.getByText(formatDateTime(booking.startedAt))).toBeVisible(); // start
    expect(screen.getByText(formatDateTime(booking.endedAt!))).toBeVisible(); // end
    expect(screen.getByText(formatDuration(300))).toBeVisible(); // durationSeconds when completed
    expect(screen.getByText(formatEgp(10))).toBeVisible(); // final cost
  });

  it("shows '—' for end when not ended and hides final cost when null", async () => {
    const booking = makeBooking({ status: "CANCELLED", endedAt: null, finalCost: null, durationSeconds: null });
    mockFetch(() => jsonResponse({ bookings: [booking] }));
    renderWithAuth(<MyBookingsPage />);

    await screen.findByText("Cancelled");
    // End cell renders an em dash; final cost renders an em dash when null.
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(formatEgp(0))).not.toBeInTheDocument();
  });

  it("ACTIVE cards show elapsed duration and link to /app/active", async () => {
    const booking = makeBooking({ status: "ACTIVE", elapsedSeconds: 42, finalCost: null, endedAt: null });
    mockFetch(() => jsonResponse({ bookings: [booking] }));
    renderWithAuth(<MyBookingsPage />);

    expect(await screen.findByText("Active")).toBeVisible();
    expect(screen.getByText(formatDuration(42))).toBeVisible(); // live/elapsed

    const link = screen.getByRole("link", { name: /view active booking/i });
    expect(link).toHaveAttribute("href", "/app/active");
  });

  it("renders final cost formatted as EGP when not null", async () => {
    const booking = makeBooking({ status: "COMPLETED", finalCost: 20, durationSeconds: 90000, elapsedSeconds: 90000 });
    mockFetch(() => jsonResponse({ bookings: [booking] }));
    renderWithAuth(<MyBookingsPage />);

    expect(await screen.findByText(formatEgp(20))).toBeVisible();
    expect(screen.getByText(formatDuration(90000))).toBeVisible();
  });
});

describe("MyBookingsPage states", () => {
  it("shows loading while fetching", () => {
    mockFetch(() => new Promise<Response>(() => undefined)); // never resolves
    renderWithAuth(<MyBookingsPage />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("shows empty state per filter", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse({ bookings: [] }));
    renderWithAuth(<MyBookingsPage />);

    expect(await screen.findByText(/no bookings yet/i)).toBeVisible();

    await user.click(screen.getByRole("tab", { name: "ACTIVE" }));
    expect(await screen.findByText(/no active bookings/i)).toBeVisible();

    await user.click(screen.getByRole("tab", { name: "COMPLETED" }));
    expect(await screen.findByText(/no completed bookings/i)).toBeVisible();

    await user.click(screen.getByRole("tab", { name: "CANCELLED" }));
    expect(await screen.findByText(/no cancelled bookings/i)).toBeVisible();
  });

  it("shows error + Retry and recovers on retry", async () => {
    const user = userEvent.setup();
    let fail = true;
    mockFetch(() => {
      if (fail) return jsonResponse({ error: { code: "INTERNAL", message: "boom" } }, 500);
      return jsonResponse({ bookings: [bookingForStatus(undefined)] });
    });
    renderWithAuth(<MyBookingsPage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Location ALL")).not.toBeInTheDocument();

    fail = false;
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("Location ALL")).toBeVisible();
  });
});
