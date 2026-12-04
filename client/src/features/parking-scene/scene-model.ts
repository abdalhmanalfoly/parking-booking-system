import type { Space, SpaceStatus } from "../../shared/types";

export interface SceneBay {
  code: string;
  status: SpaceStatus | "UNKNOWN";
}

export type ActorPhase = "waiting" | "entering" | "parked" | "leaving";

export interface SceneActor {
  id: string;
  bay: number;
  phase: ActorPhase;
  tone?: "mine" | "other";
}

export const BAYS_PER_PAGE = 8;

/** The page of `BAYS_PER_PAGE` spaces that contains `spaceId` (or the first page). */
export function baysAroundSpace(spaces: Space[], spaceId: string | null): { bays: SceneBay[]; index: number } {
  const at = spaceId ? spaces.findIndex((space) => space.id === spaceId) : -1;
  const start = at >= 0 ? Math.floor(at / BAYS_PER_PAGE) * BAYS_PER_PAGE : 0;
  const bays = spaces.slice(start, start + BAYS_PER_PAGE).map((space) => ({ code: space.spaceCode, status: space.status }));
  return { bays, index: at >= 0 ? at - start : -1 };
}

/**
 * Lot layout from a space code alone (e.g. "S03") for screens that don't load the whole lot.
 * Neighbouring bays are "UNKNOWN" (drawn empty) because their real status isn't known here.
 */
export function baysFromCode(spaceCode: string): { bays: SceneBay[]; index: number } {
  const match = /^(\D*)(\d+)$/.exec(spaceCode.trim());
  if (!match) {
    return { bays: [{ code: spaceCode, status: "UNKNOWN" }], index: 0 };
  }
  const [, prefix, digits] = match;
  const number = Number(digits);
  const pageStart = Math.floor((number - 1) / BAYS_PER_PAGE) * BAYS_PER_PAGE + 1;
  const bays: SceneBay[] = Array.from({ length: BAYS_PER_PAGE }, (_, i) => {
    const n = pageStart + i;
    return { code: `${prefix}${String(n).padStart(digits.length, "0")}`, status: "UNKNOWN" as const };
  });
  return { bays, index: number - pageStart };
}
