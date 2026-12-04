import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useActiveBookingClock } from "./useActiveBookingClock";

describe("useActiveBookingClock", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("corrects client/server skew and ticks without drift", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    const { result } = renderHook(() =>
      useActiveBookingClock({
        // The server clock is 10 s ahead of this client.
        serverTime: "2026-01-01T00:00:10.000Z",
        startedAt: "2026-01-01T00:00:00.000Z",
      })
    );

    expect(result.current.offset).toBe(10_000);
    expect(result.current.correctedElapsedMs).toBe(10_000);

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current.correctedElapsedMs).toBe(11_000);
  });
});
