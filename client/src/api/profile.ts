import { api } from "../shared/api";
import type { Car, ProfileUser } from "../shared/types";

export const profileApi = {
  getMe: () => api.get<{ user: ProfileUser }>("/users/me"),
  updateName: (name: string) => api.patch<{ user: ProfileUser }>("/users/me", { name }),
  getCar: () => api.get<{ car: Car }>("/cars/me"),
  renameCar: (name: string) => api.patch<{ car: Car }>("/cars/me", { name }),
};
