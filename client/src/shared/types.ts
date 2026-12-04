export type Role = "USER" | "ADMIN";
export type SpaceStatus = "AVAILABLE" | "OCCUPIED" | "CLOSED";
export type BookingStatus = "ACTIVE" | "COMPLETED" | "CANCELLED";

export interface Car {
  id: string;
  name: string;
}

/** Shape returned by POST /auth/register and POST /auth/login. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/** Shape returned by GET /auth/me and PATCH /users/me. */
export interface ProfileUser extends SessionUser {
  createdAt: string;
  car: Car | null;
}

export interface AuthResponse {
  token: string;
  user: SessionUser;
}

export interface SpaceCounts {
  AVAILABLE: number;
  OCCUPIED: number;
  CLOSED: number;
}

export interface Location {
  id: string;
  code: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  isDemo: boolean;
  spaceCounts: SpaceCounts;
  total: number;
}

export interface MapLocation {
  id: string;
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  isDemo: boolean;
  available: number;
  total: number;
}

export interface Space {
  id: string;
  locationId: string;
  spaceCode: string;
  status: SpaceStatus;
}

export interface SpaceWithLocation extends Space {
  location: { id: string; name: string; code: string };
}

export interface Booking {
  id: string;
  status: BookingStatus;
  location: { id: string; name: string };
  space: { id: string; spaceCode: string };
  car: { id: string; name: string };
  startedAt: string;
  endedAt: string | null;
  cancelledAt: string | null;
  elapsedSeconds: number;
  durationSeconds: number | null;
  canCancel: boolean;
  canComplete: boolean;
  secondsUntilCancelExpires: number;
  dailyRateAtBooking: number;
  billableDays: number | null;
  finalCost: number | null;
  estimatedCost: number | null;
  serverTime: string;
}

/** Generic paged list envelope returned by every admin list endpoint. */
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Shape returned by GET /admin/dashboard. */
export interface AdminStats {
  locations: number;
  users: number;
  spaces: SpaceCounts & { total: number };
  bookings: { active: number; completed: number; cancelled: number };
  /** Sum of finalCost over COMPLETED bookings (EGP). Lifecycle/cost record, not payments. */
  totalBilledEgp: number;
  occupancyPercent: number;
}

/** A user row from GET /admin/users (never includes a password hash). */
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  car: Car | null;
  bookingCount: number;
}

/** A car row from GET /admin/cars. */
export interface AdminCar {
  id: string;
  name: string;
  owner: { id: string; name: string; email: string };
}

/** A booking row from GET /admin/bookings (a Booking plus its owner). */
export interface AdminBooking extends Booking {
  user: { id: string; name: string; email: string };
}

/** A row from GET /admin/transactions — a completed/cancelled booking's cost record. */
export interface AdminTransaction {
  bookingId: string;
  user: { id: string; name: string; email: string };
  status: BookingStatus;
  location: string;
  spaceCode: string;
  car: string;
  startedAt: string;
  endedAt: string | null;
  /** Null for CANCELLED bookings: cancellation is free and has no parking duration. */
  durationSeconds: number | null;
  billableDays: number | null;
  dailyRateAtBooking: number;
  finalCost: number | null;
}

/** A row from GET /admin/activity — an operational audit-log entry. */
export interface AdminActivity {
  id: string;
  actorId: string | null;
  actor: { id: string; name: string; email: string } | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

/** Result of PATCH /admin/spaces/:id/close|reopen. */
export interface AdminSpaceResult {
  space: { id: string; locationId: string; spaceCode: string; status: SpaceStatus };
}
