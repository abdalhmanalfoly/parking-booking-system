import { describe, expect, it } from "vitest";
import { bookingPhase, CANCEL_WINDOW_MS } from "./phase";

describe("bookingPhase", () => {
  it("is HeadingToSpace at the start", () => {
    expect(bookingPhase(0)).toBe("HeadingToSpace");
  });

  it("includes the 60th second in the cancellation window", () => {
    expect(bookingPhase(CANCEL_WINDOW_MS)).toBe("HeadingToSpace");
  });

  it("switches to Parked one millisecond after the window", () => {
    expect(bookingPhase(CANCEL_WINDOW_MS + 1)).toBe("Parked");
  });
});
