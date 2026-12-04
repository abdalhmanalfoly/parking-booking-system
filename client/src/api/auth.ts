import { api } from "../shared/api";
import type { AuthResponse, ProfileUser } from "../shared/types";

export const authApi = {
  register: (input: { name: string; email: string; password: string }) =>
    api.post<AuthResponse>("/auth/register", input, { skipSessionClear: true }),
  login: (input: { email: string; password: string }) =>
    api.post<AuthResponse>("/auth/login", input, { skipSessionClear: true }),
  me: () => api.get<{ user: ProfileUser }>("/auth/me", { skipSessionClear: true }),
  logout: () => api.post<void>("/auth/logout"),
};
