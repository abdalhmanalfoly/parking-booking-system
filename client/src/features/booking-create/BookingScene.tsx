import { useEffect, useRef, useState } from "react";
import type { Space } from "../../shared/types";
import { ParkingScene } from "../parking-scene/ParkingScene";
import { baysAroundSpace, baysFromCode, type ActorPhase } from "../parking-scene/scene-model";

export interface BookingSceneProps {
  space: Space;
  /** All spaces of the location, when known, so neighbouring bays show their real status. */
  spaces?: Space[];
  /** Verification or booking request in flight. */
  busy: boolean;
  /** The last attempt failed: the car backs out again. */
  failed: boolean;
}

/**
 * The booking confirmation's lot view. The user's car waits at the entrance with the chosen
 * bay marked; while the booking is being confirmed it drives into the bay, and if the booking
 * is refused it backs out again. On success the page navigates to the active booking, whose
 * view continues the same scene.
 */
export function BookingScene({ space, spaces, busy, failed }: BookingSceneProps) {
  const { bays, index } = spaces && spaces.some((s) => s.id === space.id)
    ? baysAroundSpace(spaces, space.id)
    : baysFromCode(space.spaceCode);
  const [phase, setPhase] = useState<ActorPhase>("waiting");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    if (busy) setPhase("entering");
    else if (failed && phaseRef.current === "entering") setPhase("leaving");
  }, [busy, failed]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const timer = window.setTimeout(() => setPhase("waiting"), 1600);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // A different space starts a fresh approach.
  useEffect(() => setPhase("waiting"), [space.id]);

  return (
    <div className="scene-panel">
      <ParkingScene
        bays={bays}
        highlight={index >= 0 ? index : null}
        labels={false}
        actors={index >= 0 ? [{ id: "my-car", bay: index, phase, tone: "mine" }] : []}
      />
      <p className="muted scene-panel__caption">
        {phase === "entering" ? `Heading into ${space.spaceCode}…` : `Your car will park in ${space.spaceCode}.`}
      </p>
    </div>
  );
}
