import { useEffect, useRef, useState } from "react";
import type { SceneActor, SceneBay } from "./scene-model";

/** Long enough for the CSS drive-in/out animations to finish before the actor is dropped. */
const SETTLE_MS = 2000;

/**
 * Turns real status changes into animation: a bay going AVAILABLE -> OCCUPIED makes a car
 * drive in; OCCUPIED -> AVAILABLE makes it drive out. `resetKey` (e.g. the location id)
 * suppresses animation when the whole lot is swapped for a different one.
 */
export function useLiveActors(bays: SceneBay[], resetKey: string): SceneActor[] {
  const [actors, setActors] = useState<SceneActor[]>([]);
  const previous = useRef<{ key: string; statuses: string[] } | null>(null);
  const timers = useRef<number[]>([]);
  const counter = useRef(0);
  const signature = bays.map((bay) => `${bay.code}:${bay.status}`).join("|");

  useEffect(() => {
    const statuses = bays.map((bay) => bay.status);
    const before = previous.current;
    previous.current = { key: resetKey, statuses };
    if (!before || before.key !== resetKey) return;

    const added: SceneActor[] = [];
    statuses.forEach((status, bay) => {
      const was = before.statuses[bay];
      counter.current += 1;
      const id = `live-${counter.current}`;
      if (was === "AVAILABLE" && status === "OCCUPIED") added.push({ id, bay, phase: "entering", tone: "other" });
      if (was === "OCCUPIED" && status === "AVAILABLE") added.push({ id, bay, phase: "leaving", tone: "other" });
    });
    if (added.length === 0) return;

    setActors((current) => [...current, ...added]);
    timers.current.push(
      window.setTimeout(() => {
        setActors((current) => current.filter((actor) => !added.some((a) => a.id === actor.id)));
      }, SETTLE_MS)
    );
    // `bays` is represented by `signature`; reading it inside is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, resetKey]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  return actors;
}
