import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ParkingScene } from "./ParkingScene";
import { baysAroundSpace, baysFromCode } from "./scene-model";
import { formatSimClock, initialSimulation, stepSimulation } from "./simulation";
import type { Space } from "../../shared/types";

const space = (n: number, status: Space["status"] = "AVAILABLE"): Space => ({
  id: `s${n}`,
  locationId: "l1",
  spaceCode: `S${String(n).padStart(2, "0")}`,
  status,
});

describe("scene model", () => {
  it("windows the lot to the page containing the space", () => {
    const spaces = Array.from({ length: 12 }, (_, i) => space(i + 1));
    const { bays, index } = baysAroundSpace(spaces, "s10");
    expect(bays.map((b) => b.code)).toEqual(["S09", "S10", "S11", "S12"]);
    expect(index).toBe(1);
  });

  it("derives a lot layout from a space code alone", () => {
    const { bays, index } = baysFromCode("S11");
    expect(bays).toHaveLength(8);
    expect(bays[index].code).toBe("S11");
    expect(bays[0].code).toBe("S09");
  });
});

describe("ParkingScene", () => {
  it("is decorative, draws parked cars for occupied bays and one actor", () => {
    const { container } = render(
      <ParkingScene
        bays={[
          { code: "S01", status: "AVAILABLE" },
          { code: "S02", status: "OCCUPIED" },
          { code: "S03", status: "CLOSED" },
        ]}
        highlight={0}
        actors={[{ id: "me", bay: 0, phase: "entering", tone: "mine" }]}
      />
    );
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelectorAll(".scene-car--other")).toHaveLength(1);
    expect(container.querySelectorAll(".scene-actor--entering .scene-car--mine")).toHaveLength(1);
    expect(container.querySelectorAll(".scene-lock")).toHaveLength(1);
    expect(container.querySelectorAll(".scene-bay--target")).toHaveLength(1);
  });

  it("does not double-draw an occupied bay while a car drives into it", () => {
    const { container } = render(
      <ParkingScene
        bays={[{ code: "S01", status: "OCCUPIED" }]}
        actors={[{ id: "a", bay: 0, phase: "entering" }]}
      />
    );
    expect(container.querySelectorAll(".scene-car")).toHaveLength(1);
  });
});

describe("simulation", () => {
  it("spawns a car on the spawn tick, parks it, then lets it leave and removes it", () => {
    let state = initialSimulation;
    const always = () => 0.1;
    for (let i = 0; i < 4; i += 1) state = stepSimulation(state, 8, always);
    expect(state.cars).toHaveLength(1);
    expect(state.cars[0].phase).toBe("entering");
    expect(state.entered).toBe(1);

    const never = () => 0.99; // no more spawns
    for (let i = 0; i < 4; i += 1) state = stepSimulation(state, 8, never);
    expect(state.cars[0].phase).toBe("parked");

    for (let i = 0; i < state.cars[0].stayFor; i += 1) state = stepSimulation(state, 8, never);
    expect(state.cars[0].phase).toBe("leaving");
    for (let i = 0; i < 3; i += 1) state = stepSimulation(state, 8, never);
    expect(state.cars).toHaveLength(0);
  });

  it("never parks two cars in one bay and stops spawning when full", () => {
    let state = initialSimulation;
    for (let i = 0; i < 40; i += 1) state = stepSimulation(state, 2, () => 0.1);
    const bays = state.cars.map((car) => car.bay);
    expect(new Set(bays).size).toBe(bays.length);
    expect(bays.length).toBeLessThanOrEqual(2);
  });

  it("formats the clock as hh:mm:ss", () => {
    expect(formatSimClock(0)).toBe("00:00:00");
    expect(formatSimClock(252)).toBe("00:02:06");
  });
});
