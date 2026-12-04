import { api } from "../shared/api";
import type { Booking, BookingStatus } from "../shared/types";

export const bookingsApi = {
  create: (spaceId: string) => api.post<{ booking: Booking }>("/bookings", { spaceId }),
  list: (status?: BookingStatus) =>
    api.get<{ bookings: Booking[] }>(`/bookings${status ? `?status=${status}` : ""}`),
  get: (id: string) => api.get<{ booking: Booking }>(`/bookings/${encodeURIComponent(id)}`),
  cancel: (id: string) => api.patch<{ booking: Booking }>(`/bookings/${encodeURIComponent(id)}/cancel`),
  complete: (id: string) => api.patch<{ booking: Booking }>(`/bookings/${encodeURIComponent(id)}/complete`),
};
