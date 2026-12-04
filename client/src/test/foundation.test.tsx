import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { formatDuration, formatEgp } from "../shared/format";
import { errorMessage } from "../shared/errors";
import { ApiError } from "../shared/api";
import { StatusBadge } from "../shared/ui";

describe("shared foundation", () => {
  it("formats money as whole EGP", () => {
    expect(formatEgp(10)).toBe("10 EGP");
    expect(formatEgp(0)).toBe("0 EGP");
  });

  it("formats durations in h/m/s", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(61)).toBe("1m 1s");
    expect(formatDuration(3723)).toBe("1h 2m 3s");
  });

  it("maps known API error codes to actionable messages", () => {
    expect(errorMessage(new ApiError(409, "SPACE_NOT_AVAILABLE", "raw"))).toMatch(/no longer available/i);
    expect(errorMessage(new ApiError(409, "CANCEL_WINDOW_EXPIRED", "raw"))).toMatch(/60 seconds/i);
    expect(errorMessage(new ApiError(0, "NETWORK", "raw"))).toMatch(/connection/i);
    expect(errorMessage(new ApiError(400, "VALIDATION_ERROR", "email: Invalid email"))).toBe("email: Invalid email");
    expect(errorMessage(new ApiError(500, "INTERNAL", "boom"))).toMatch(/try again/i);
  });

  it("renders status as colour class plus a text label", () => {
    render(<StatusBadge status="AVAILABLE" />);
    expect(screen.getByText("Available")).toHaveClass("status--available");
    render(<StatusBadge status="OCCUPIED" />);
    expect(screen.getByText("Occupied")).toBeVisible();
    render(<StatusBadge status="CLOSED" />);
    expect(screen.getByText("Closed")).toBeVisible();
  });
});
