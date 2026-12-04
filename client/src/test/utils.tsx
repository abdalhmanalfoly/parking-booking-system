import type { ReactElement, ReactNode } from "react";
import { render, type RenderResult } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { AuthContext, type AuthState } from "../features/auth/AuthContext";
import type { Booking, ProfileUser } from "../shared/types";

export function makeTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

interface ProviderOptions {
  route?: string;
  queryClient?: QueryClient;
}

interface RenderWithProvidersResult extends RenderResult {
  queryClient: QueryClient;
}

export function renderWithProviders(
  ui: ReactElement,
  { route = "/", queryClient = makeTestQueryClient() }: ProviderOptions = {}
): RenderWithProvidersResult {
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
  return { ...result, queryClient };
}

export const testUser: ProfileUser = {
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  role: "USER",
  createdAt: "2026-01-01T00:00:00.000Z",
  car: { id: "car-1", name: "Test's Car" },
};

export function makeAuthState(overrides: Partial<AuthState> = {}): AuthState {
  return {
    user: testUser,
    loading: false,
    sessionExpired: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    ...overrides,
  };
}

/** Renders inside a Router + QueryClient with an already-authenticated auth context. */
export function renderWithAuth(
  ui: ReactElement,
  { route = "/", auth = makeAuthState(), ...options }: ProviderOptions & { auth?: AuthState } = {}
) {
  return renderWithProviders(
    <AuthContext.Provider value={auth}>{ui}</AuthContext.Provider>,
    { route, ...options }
  );
}

export function withAuthProvider(auth: AuthState, children: ReactNode) {
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type FetchHandler = (url: string, init?: RequestInit) => Response | Promise<Response>;

export function mockFetch(handler: FetchHandler) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : (input as Request).url;
    return handler(url, init);
  });
}

export function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: "booking-1",
    status: "ACTIVE",
    location: { id: "loc-1", name: "Demo Garage – Downtown" },
    space: { id: "space-1", spaceCode: "S01" },
    car: { id: "car-1", name: "Test's Car" },
    startedAt: "2026-01-01T10:00:00.000Z",
    endedAt: null,
    cancelledAt: null,
    elapsedSeconds: 30,
    durationSeconds: null,
    canCancel: true,
    canComplete: false,
    secondsUntilCancelExpires: 30,
    dailyRateAtBooking: 10,
    billableDays: null,
    finalCost: null,
    estimatedCost: 10,
    serverTime: "2026-01-01T10:00:30.000Z",
    ...overrides,
  };
}

