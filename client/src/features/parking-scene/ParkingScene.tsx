import type { CSSProperties } from "react";
import type { SceneActor, SceneBay } from "./scene-model";

/**
 * Top-down parking lot: a road along the top, a row of bays below it, and cars that drive
 * along the road and turn into their bay. Purely presentational and decorative
 * (`aria-hidden`): every fact it shows is also present as text elsewhere on the page.
 * Motion is CSS-only, so `prefers-reduced-motion` snaps cars straight to their final pose.
 */
const BAY_W = 74;
const BAY_GAP = 8;
const MARGIN = 16;
const BAY_Y = 116;
const BAY_H = 100;
const ROAD_Y = 55;
const PARK_Y = BAY_Y + 52;
const START_X = 636;
export const MAX_BAYS = 8;

const bayLeft = (index: number) => MARGIN + index * (BAY_W + BAY_GAP);
const bayCenter = (index: number) => bayLeft(index) + BAY_W / 2;

function Car({ tone }: { tone: "mine" | "other" }) {
  return (
    <g className={`scene-car scene-car--${tone}`}>
      <rect className="scene-car__body" x="-15" y="-28" width="30" height="56" rx="9" />
      <rect className="scene-car__glass" x="-11" y="-17" width="22" height="9" rx="3" />
      <rect className="scene-car__roof" x="-10" y="-6" width="20" height="14" rx="3" />
      <rect className="scene-car__glass" x="-11" y="11" width="22" height="7" rx="3" />
      <rect className="scene-car__light" x="-12" y="-27" width="6" height="3" rx="1.5" />
      <rect className="scene-car__light" x="6" y="-27" width="6" height="3" rx="1.5" />
      <rect className="scene-car__brake" x="-12" y="24" width="6" height="3" rx="1.5" />
      <rect className="scene-car__brake" x="6" y="24" width="6" height="3" rx="1.5" />
    </g>
  );
}

export interface ParkingSceneProps {
  bays: SceneBay[];
  actors?: SceneActor[];
  /** Bay to mark as the destination (pulsing outline). */
  highlight?: number | null;
  /** Draw the bay codes under the bays (default true). */
  labels?: boolean;
  /** Seconds a drive-in/out takes (default 1.8). */
  driveSeconds?: number;
  className?: string;
}

export function ParkingScene({ bays, actors = [], highlight = null, labels = true, driveSeconds, className }: ParkingSceneProps) {
  const visible = bays.slice(0, MAX_BAYS);
  const actorBays = new Set(actors.map((actor) => actor.bay));

  return (
    <svg
      className={`scene${className ? ` ${className}` : ""}`}
      viewBox="0 0 680 252"
      aria-hidden="true"
      focusable="false"
      style={
        {
          "--sx": `${START_X}px`,
          "--ry": `${ROAD_Y}px`,
          "--py": `${PARK_Y}px`,
          ...(driveSeconds ? { "--drive": `${driveSeconds}s` } : {}),
        } as CSSProperties
      }
    >
      <rect className="scene__road" x="0" y="8" width="680" height="94" rx="4" />
      <line className="scene__lane" x1="12" y1={ROAD_Y} x2="668" y2={ROAD_Y} />
      <path className="scene__arrow" d="M590 33h-34m8-6-8 6 8 6" />
      <path className="scene__arrow" d="M96 77h34m-8-6 8 6-8 6" />

      {visible.map((bay, index) => {
        const x = bayLeft(index);
        const cx = bayCenter(index);
        const isTarget = highlight === index;
        return (
          <g key={`${bay.code}-${index}`}>
            <rect
              className={`scene-bay scene-bay--${bay.status.toLowerCase()}${isTarget ? " scene-bay--target" : ""}`}
              x={x}
              y={BAY_Y}
              width={BAY_W}
              height={BAY_H}
              rx="4"
            />
            {bay.status === "OCCUPIED" && !actorBays.has(index) && (
              <g transform={`translate(${cx} ${PARK_Y}) rotate(180)`}>
                <Car tone="other" />
              </g>
            )}
            {bay.status === "CLOSED" && (
              <g className="scene-lock" transform={`translate(${cx - 12} ${PARK_Y - 12})`}>
                <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
                <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
              </g>
            )}
            {labels && (
              <text className="scene-bay__label" x={cx} y={BAY_Y + BAY_H + 22} textAnchor="middle">
                {bay.code}
              </text>
            )}
          </g>
        );
      })}

      {actors.map((actor) => (
        <g
          key={actor.id}
          className={`scene-actor scene-actor--${actor.phase}`}
          style={{ "--bx": `${bayCenter(Math.min(actor.bay, MAX_BAYS - 1))}px` } as CSSProperties}
        >
          <Car tone={actor.tone ?? "other"} />
        </g>
      ))}
    </svg>
  );
}
