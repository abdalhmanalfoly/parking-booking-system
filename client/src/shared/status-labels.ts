import type { BookingStatus, SpaceStatus } from "./types";

export const STATUS_LABELS: Record<SpaceStatus | BookingStatus, string> = {
  AVAILABLE: "Available",
  OCCUPIED: "Occupied",
  CLOSED: "Closed",
  ACTIVE: "Active",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};
