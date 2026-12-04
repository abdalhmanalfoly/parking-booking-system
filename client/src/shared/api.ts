const TOKEN_KEY = "parking_token";

/**
 * Backend origin for REST `/api` + Socket.IO.
 * Default `""` = same origin as the app (works via the Vite dev proxy in dev or a
 * reverse proxy in production). Set `VITE_API_URL` to an absolute origin to point
 * the frontend at a separate backend host (the backend must allow this origin via CORS).
 */
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

/** The implemented auth strategy is a bearer JWT kept in localStorage (see docs/phase3/CONTRACTS.md). */
export const tokenStore = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string): void => localStorage.setItem(TOKEN_KEY, token),
  clear: (): void => localStorage.removeItem(TOKEN_KEY),
  has: (): boolean => localStorage.getItem(TOKEN_KEY) !== null,
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** AuthProvider registers this so a 401 on an authenticated request clears the session once. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

interface RequestOptions {
  /** Do not clear the session on 401 (used by login/register/bootstrap). */
  skipSessionClear?: boolean;
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  options: RequestOptions = {}
): Promise<T> {
  const token = tokenStore.get();
  let response: Response;
  try {
    response = await fetch(`${API_ORIGIN}/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach the server. Check your connection and try again.");
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const envelope = data as { error?: { code?: string; message?: string } } | null;
    const code = envelope?.error?.code ?? "ERROR";
    const message = envelope?.error?.message ?? `Request failed (${response.status})`;
    if (response.status === 401 && token && !options.skipSessionClear) {
      tokenStore.clear();
      unauthorizedHandler?.();
    }
    throw new ApiError(response.status, code, message);
  }

  return (data ?? undefined) as T;
}

/** Single place that attaches auth and normalises backend errors. Never call raw fetch elsewhere. */
export const api = {
  get: <T>(path: string, options?: RequestOptions): Promise<T> => request<T>("GET", path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> =>
    request<T>("POST", path, body, options),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> =>
    request<T>("PATCH", path, body, options),
  del: <T>(path: string, options?: RequestOptions): Promise<T> => request<T>("DELETE", path, undefined, options),
};

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
