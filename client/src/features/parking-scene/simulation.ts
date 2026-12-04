import type { SceneActor } from "./scene-model";

export interface SimCar {
  id: number;
  bay: number;
  phase: "entering" | "parked" | "leaving";
  /** Tick at which the car entered its current phase. */
  since: number;
  /** Ticks a parked car stays before leaving. */
  stayFor: number;
}

export const TICKS_PER_SECOND = 2;
const ENTER_TICKS = 4;
const LEAVE_TICKS = 3;
const SPAWN_EVERY = 4;

export interface SimState {
  cars: SimCar[];
  tick: number;
  nextId: number;
  entered: number;
}

export const initialSimulation: SimState = { cars: [], tick: 0, nextId: 1, entered: 0 };

/** One simulation step. Pure: `random` is injected so it can be tested deterministically. */
export function stepSimulation(state: SimState, bayCount: number, random: () => number): SimState {
  const tick = state.tick + 1;
  let { nextId, entered } = state;

  const cars: SimCar[] = [];
  for (const car of state.cars) {
    if (car.phase === "entering" && tick - car.since >= ENTER_TICKS) cars.push({ ...car, phase: "parked", since: tick });
    else if (car.phase === "parked" && tick - car.since >= car.stayFor) cars.push({ ...car, phase: "leaving", since: tick });
    else if (car.phase === "leaving" && tick - car.since >= LEAVE_TICKS) continue;
    else cars.push(car);
  }

  if (tick % SPAWN_EVERY === 0 && random() < 0.75) {
    const taken = new Set(cars.map((car) => car.bay));
    const free = Array.from({ length: bayCount }, (_, i) => i).filter((i) => !taken.has(i));
    if (free.length > 0) {
      const bay = free[Math.floor(random() * free.length) % free.length];
      cars.push({ id: nextId, bay, phase: "entering", since: tick, stayFor: 12 + Math.floor(random() * 20) });
      nextId += 1;
      entered += 1;
    }
  }
  return { cars, tick, nextId, entered };
}

export function simCarsToActors(cars: SimCar[]): SceneActor[] {
  return cars.map((car) => ({ id: `sim-${car.id}`, bay: car.bay, phase: car.phase, tone: "other" as const }));
}

/** 252 ticks -> "00:02:06" (hh:mm:ss) */
export function formatSimClock(tick: number): string {
  const total = Math.floor(tick / TICKS_PER_SECOND);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}
