export type IconName =
  | "locations" | "map" | "active" | "bookings" | "profile" | "logout" | "login"
  | "back" | "close" | "check" | "alert" | "info" | "warning" | "clock" | "car"
  | "pin" | "space" | "available" | "occupied" | "closed" | "chevron" | "plus" | "money" | "search"
  | "overview" | "spaces" | "live" | "users" | "transactions" | "activity" | "simulation" | "wallet" | "bell" | "lock";

export const STATUS_ICON: Record<string, IconName> = {
  AVAILABLE: "available",
  OCCUPIED: "occupied",
  CLOSED: "closed",
  ACTIVE: "active",
  COMPLETED: "check",
  CANCELLED: "close",
};
