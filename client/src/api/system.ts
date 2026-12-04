import { api } from "../shared/api";

/** Public runtime configuration exposed by `GET /api/health`. */
export interface Health {
  status: string;
  dailyRateEgp: number;
}

export const systemApi = {
  /** Public endpoint: also confirms the backend + database are reachable. */
  health: () => api.get<Health>("/health", { skipSessionClear: true }),
};
