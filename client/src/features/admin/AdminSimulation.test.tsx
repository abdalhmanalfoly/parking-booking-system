import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AdminSimulation } from "./AdminSimulation";
import { mockFetch } from "../../test/utils";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("AdminSimulation isolation", () => {
  it("runs, pauses and resets without calling the backend at all", () => {
    const fetchSpy = mockFetch(() => {
      throw new Error("the simulation must never call the backend");
    });
    vi.useFakeTimers();

    render(<AdminSimulation />);

    // Let it run for 10 simulated seconds (20 ticks) so several cars enter.
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Simulation paused.");
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    // Reset clears temporary simulation state only.
    const enteredRow = screen.getByText("Cars entered").parentElement;
    expect(enteredRow).toHaveTextContent("0");
    expect(screen.getByLabelText("Elapsed time")).toHaveTextContent("00:00:00");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("labels itself as a demo and shows run/reset controls", () => {
    mockFetch(() => {
      throw new Error("no network expected");
    });
    vi.useFakeTimers();

    render(<AdminSimulation />);

    expect(screen.getByRole("heading", { name: "Simulation" })).toBeVisible();
    expect(screen.getByText(/Nothing here changes real bookings or spaces/i)).toBeVisible();
    expect(screen.getByRole("button", { name: "Pause" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Reset" })).toBeVisible();
    const status = screen.getByRole("status");
    expect(within(status).getByText(/Simulation active/i)).toBeVisible();
  });
});
