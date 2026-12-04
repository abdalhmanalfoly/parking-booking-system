import { describe, expect, it } from "vitest";
import simulationSource from "./simulation.ts?raw";
import sceneSource from "./ParkingScene.tsx?raw";
import actorsSource from "./useSceneActors.ts?raw";
import adminSimulationSource from "../admin/AdminSimulation.tsx?raw";

/**
 * Static guard for the critical acceptance rule: the simulation is purely client-side.
 * It must not import the API/socket layers, call fetch, or reference operational event
 * names / database models. Runtime proof lives in AdminSimulation.test.tsx (no fetch).
 */
const SIMULATION_SOURCES: [string, string][] = [
  ["simulation.ts", simulationSource],
  ["ParkingScene.tsx", sceneSource],
  ["useSceneActors.ts", actorsSource],
  ["AdminSimulation.tsx", adminSimulationSource],
];

describe("simulation source isolation", () => {
  it.each(SIMULATION_SOURCES)("%s does not reach the backend", (_name, source) => {
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toMatch(/socket\.io|from\s+["'][^"']*\/lib\/socket/);
    expect(source).not.toMatch(/from\s+["'][^"']*\/api(\/|["'])/);
    expect(source).not.toMatch(/booking:(created|cancelled|completed)/);
    expect(source).not.toMatch(/parking:space-(status-updated|closed|reopened)/);
    expect(source).not.toMatch(/\bprisma\b/i);
  });
});
