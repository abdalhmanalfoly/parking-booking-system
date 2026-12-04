import { api } from "../shared/api";
import type {
  AdminActivity,
  AdminBooking,
  AdminCar,
  AdminSpaceResult,
  AdminStats,
  AdminTransaction,
  AdminUser,
  Booking,
  BookingStatus,
  Paged,
} from "../shared/types";

export interface AdminBookingQuery {
  status?: BookingStatus;
  userId?: string;
  locationId?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminActivityQuery {
  action?: string;
  entityType?: string;
  actorId?: string;
  page?: number;
  pageSize?: number;
}

/** Build a query string from defined params only (skips undefined/empty). */
function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

/** Admin-only endpoints (server enforces the ADMIN role on every /admin route). */
export const adminApi = {
  dashboard: () => api.get<{ stats: AdminStats }>("/admin/dashboard"),
  parkingActivity: () => api.get<{ activity: Booking[] }>("/admin/parking-activity"),
  bookings: (query: AdminBookingQuery = {}) =>
    api.get<Paged<AdminBooking>>(`/admin/bookings${qs({ ...query })}`),
  transactions: (page = 1, pageSize = 20) =>
    api.get<Paged<AdminTransaction>>(`/admin/transactions${qs({ page, pageSize })}`),
  users: (page = 1, pageSize = 20) => api.get<Paged<AdminUser>>(`/admin/users${qs({ page, pageSize })}`),
  cars: (page = 1, pageSize = 20) => api.get<Paged<AdminCar>>(`/admin/cars${qs({ page, pageSize })}`),
  activity: (query: AdminActivityQuery = {}) =>
    api.get<Paged<AdminActivity>>(`/admin/activity${qs({ ...query })}`),
  closeSpace: (spaceId: string) =>
    api.patch<AdminSpaceResult>(`/admin/spaces/${encodeURIComponent(spaceId)}/close`),
  reopenSpace: (spaceId: string) =>
    api.patch<AdminSpaceResult>(`/admin/spaces/${encodeURIComponent(spaceId)}/reopen`),
};