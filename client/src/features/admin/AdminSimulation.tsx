import { useEffect, useRef, useState } from "react";
import { PageHeader } from "../../shared/ui";
import { ParkingScene } from "../parking-scene/ParkingScene";
import type { SceneBay } from "../parking-scene/scene-model";
import {
  formatSimClock,
  initialSimulation,
  simCarsToActors,
  stepSimulation,
  TICKS_PER_SECOND,
  type SimState,
} from "../parking-scene/simulation";

const BAY_COUNT = 8;
const BAYS: SceneBay[] = Array.from({ length: BAY_COUNT }, (_, i) => ({ code: `P${i + 1}`, status: "AVAILABLE" }));

/**
 * Client-side demo of cars entering and leaving a lot. It never touches the backend:
 * no bookings, spaces or counts change.
 */
export function AdminSimulation() {
  const [state, setState] = useState<SimState>(initialSimulation);
  const [running, setRunning] = useState(true);
  const randomRef = useRef(Math.random);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(
      () => setState((current) => stepSimulation(current, BAY_COUNT, randomRef.current)),
      1000 / TICKS_PER_SECOND
    );
    return () => window.clearInterval(timer);
  }, [running]);

  const entering = state.cars.filter((car) => car.phase === "entering");
  const parked = state.cars.filter((car) => car.phase === "parked").length;
  const status = !running
    ? "Simulation paused."
    : entering.length > 0
      ? `Simulation active: ${entering.length} ${entering.length === 1 ? "car" : "cars"} entering (${entering.map((car) => `P${car.bay + 1}`).join(", ")})`
      : "Simulation active: waiting for the next car.";

  return (
    <section className="page stack" aria-label="Simulation">
      <PageHeader
        eyebrow="Admin / Simulation"
        title="Simulation"
        subtitle="A demo lot with cars arriving and leaving. Nothing here changes real bookings or spaces."
      />

      <div className="toolbar sim-toolbar">
        <button type="button" className="btn btn--primary" onClick={() => setRunning((value) => !value)} aria-pressed={running}>
          {running ? "Pause" : "Play"}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => setState(initialSimulation)}>
          Reset
        </button>
        <span className="sim-clock num" aria-label="Elapsed time">{formatSimClock(state.tick)}</span>
      </div>

      <section className="card stack">
        <ParkingScene bays={BAYS.map((bay, i) => ({ ...bay, status: state.cars.some((car) => car.bay === i && car.phase === "parked") ? "OCCUPIED" : "AVAILABLE" }))} actors={simCarsToActors(state.cars.filter((car) => car.phase !== "parked"))} />
        <p className="muted sim-status" role="status" aria-live="polite">{status}</p>
      </section>

      <div className="availability-strip">
        <div><span className="muted">Parked</span><strong className="num">{parked}</strong></div>
        <div><span className="muted">Free bays</span><strong className="num">{BAY_COUNT - state.cars.length}</strong></div>
        <div><span className="muted">Cars entered</span><strong className="num">{state.entered}</strong></div>
        <div><span className="muted">Bays</span><strong className="num">{BAY_COUNT}</strong></div>
      </div>
    </section>
  );
}
