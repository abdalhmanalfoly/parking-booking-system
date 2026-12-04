import { describe, expect, it } from "vitest";
import { hasValidCoordinates, partitionValidCoordinates } from "./coordinates";

describe("map coordinates", () => {
  it("accepts finite in-range WGS84 coordinates", () => {
    expect(hasValidCoordinates({ latitude: 30.04, longitude: 31.23 })).toBe(true);
    expect(hasValidCoordinates({ latitude: -90, longitude: -180 })).toBe(true);
    expect(hasValidCoordinates({ latitude: 90, longitude: 180 })).toBe(true);
  });

  it("rejects missing, non-finite and out-of-range coordinates", () => {
    expect(hasValidCoordinates(null)).toBe(false);
    expect(hasValidCoordinates({})).toBe(false);
    expect(hasValidCoordinates({ latitude: Number.NaN, longitude: 31 })).toBe(false);
    expect(hasValidCoordinates({ latitude: 30, longitude: Number.POSITIVE_INFINITY })).toBe(false);
    expect(hasValidCoordinates({ latitude: 91, longitude: 31 })).toBe(false);
    expect(hasValidCoordinates({ latitude: 30, longitude: -181 })).toBe(false);
    expect(hasValidCoordinates({ latitude: "30", longitude: 31 })).toBe(false);
  });

  it("partitions locations without dropping any", () => {
    const locations = [
      { id: "a", latitude: 30, longitude: 31 },
      { id: "b" },
      { id: "c", latitude: 200, longitude: 31 },
    ];
    const { valid, invalid } = partitionValidCoordinates(locations);
    expect(valid.map((location) => location.id)).toEqual(["a"]);
    expect(invalid.map((location) => location.id)).toEqual(["b", "c"]);
    expect(valid.length + invalid.length).toBe(locations.length);
  });
});
