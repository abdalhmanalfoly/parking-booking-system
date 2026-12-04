import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ActiveBookingPage } from "./ActiveBookingPage";
import {
  jsonResponse,
  makeAuthState,
  makeBooking,
  mockFetch,
  renderWithAuth,
} from "../test/utils";

function bookingWithElapsed(elapsedMs: number, overrides: Parameters<typeof makeBooking>[0] = {}) {
  const now = Date.now();
  return makeBooking({
    startedAt: new Date(now - elapsedMs).toISOString(),
    serverTime: new Date(now).toISOString(),
    ...overrides,
  });
}

function renderPage() {
  return renderWithAuth(<ActiveBookingPage />, { auth: makeAuthState() });
}

describe("ActiveBookingPage", () => {
  it("shows an empty state without an active booking", async () => {
    mockFetch((url) =>
      url.includes("/api/bookings?status=ACTIVE")
        ? jsonResponse({ bookings: [] })
        : jsonResponse({}, 404)
    );

    renderPage();

    expect(await screen.findByText("No active booking")).toBeVisible();
    expect(screen.getByRole("link", { name: "Find a parking spot" })).toHaveAttribute(
      "href",
      "/app/locations"
    );
  });

  it("shows live details, the heading-to-space phase and a server-gated cancel action", async () => {
    mockFetch((url) =>
      url.includes("/api/bookings?status=ACTIVE")
        ? jsonResponse({ bookings: [bookingWithElapsed(30_000, { canCancel: true, canComplete: false })] })
        : jsonResponse({}, 404)
    );

    renderPage();

    expect(await screen.findByText("Heading to space")).toBeVisible();
    expect(screen.getByText("Demo Garage – Downtown")).toBeVisible();
    expect(screen.getByText("S01")).toBeVisible();
    expect(screen.getByText("10 EGP")).toBeVisible();
    expect(screen.getByText(/^\d+s$/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Cancel booking" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Complete booking" })).not.toBeInTheDocument();
  });

  it("never shows cancel when the server says canCancel is false, even inside the window", async () => {
    mockFetch((url) =>
      url.includes("/api/bookings?status=ACTIVE")
        ? jsonResponse({ bookings: [bookingWithElapsed(10_000, { canCancel: false })] })
        : jsonResponse({}, 404)
    );

    renderPage();

    expect(await screen.findByText("Heading to space")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
  });

  it("shows complete only when parked and the server permits it", async () => {
    mockFetch((url) =>
      url.includes("/api/bookings?status=ACTIVE")
        ? jsonResponse({
            bookings: [bookingWithElapsed(90_000, { canCancel: false, canComplete: true })],
          })
        : jsonResponse({}, 404)
    );

    renderPage();

    expect(await screen.findByText("Parked")).toBeVisible();
    expect(screen.getByRole("button", { name: "Complete booking" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
  });

  it("follows server eligibility even when the local clock disagrees", async () => {
    mockFetch((url) =>
      url.includes("/api/bookings?status=ACTIVE")
        ? jsonResponse({
            bookings: [bookingWithElapsed(30_000, { canCancel: false, canComplete: true })],
          })
        : jsonResponse({}, 404)
    );

    renderPage();

    expect(await screen.findByText("Heading to space")).toBeVisible();
    expect(screen.getByRole("button", { name: "Complete booking" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
  });

  it("shows the server rejection and refetches when a cancel is refused", async () => {
    let getCount = 0;
    mockFetch((url, init) => {
      if (url.includes("/api/bookings?status=ACTIVE")) {
        getCount += 1;
        return jsonResponse({
          bookings: [bookingWithElapsed(30_000, { canCancel: true, canComplete: false })],
        });
      }
      if (url.includes("/cancel") && init?.method === "PATCH") {
        return jsonResponse(
          { error: { code: "CANCEL_WINDOW_EXPIRED", message: "Cancellation window has expired." } },
          409
        );
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Cancel booking" }));
    expect(screen.getByRole("dialog")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Yes, cancel booking" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Cancellation window has expired.");
    expect(getCount).toBeGreaterThanOrEqual(2);
  });

  it("confirms a successful cancellation and clears the active booking", async () => {
    let getCount = 0;
    mockFetch((url, init) => {
      if (url.includes("/api/bookings?status=ACTIVE")) {
        getCount += 1;
        return jsonResponse({
          bookings:
            getCount === 1
              ? [bookingWithElapsed(20_000, { canCancel: true, canComplete: false })]
              : [],
        });
      }
      if (url.includes("/cancel") && init?.method === "PATCH") {
        return jsonResponse({ booking: { ...bookingWithElapsed(20_000), status: "CANCELLED" } });
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Cancel booking" }));
    await user.click(screen.getByRole("button", { name: "Yes, cancel booking" }));

    expect(await screen.findByText(/Your booking was cancelled/i)).toBeVisible();
    expect(screen.getByText("No active booking")).toBeVisible();
  });

  it("shows the completion summary with recorded billing", async () => {
    let getCount = 0;
    const finished = bookingWithElapsed(65_000, {
      status: "COMPLETED",
      canCancel: false,
      canComplete: false,
      endedAt: new Date().toISOString(),
      durationSeconds: 65,
      billableDays: 1,
      finalCost: 10,
    });
    mockFetch((url, init) => {
      if (url.includes("/api/bookings?status=ACTIVE")) {
        getCount += 1;
        return jsonResponse({
          bookings: getCount === 1 ? [bookingWithElapsed(65_000, { canComplete: true })] : [],
        });
      }
      if (url.includes("/complete") && init?.method === "PATCH") {
        return jsonResponse({ booking: finished });
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Complete booking" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/started 24-hour period/i);
    await user.click(screen.getByRole("button", { name: "Yes, complete booking" }));

    expect(await screen.findByText("Booking completed")).toBeVisible();
    expect(screen.getByText("1m 5s")).toBeVisible();
    expect(screen.getAllByText("10 EGP").length).toBeGreaterThanOrEqual(2);
  });
});
