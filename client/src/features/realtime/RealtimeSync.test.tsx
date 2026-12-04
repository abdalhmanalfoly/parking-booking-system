import { StrictMode } from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, render } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RealtimeSync } from "./RealtimeSync";
import { AuthContext } from "../auth/AuthContext";
import { makeAuthState, makeTestQueryClient } from "../../test/utils";

const socketMock = vi.hoisted(() => {
  const handlers = new Map<string, Set<(payload: unknown) => void>>();
  const connectHandlers = new Set<() => void>();
  const statusListeners = new Set<(status: string) => void>();
  let unsubscribed = 0;

  return {
    handlers,
    connectHandlers,
    statusListeners,
    get unsubscribed() {
      return unsubscribed;
    },
    reset() {
      handlers.clear();
      connectHandlers.clear();
      statusListeners.clear();
      unsubscribed = 0;
    },
    onSocket(event: string, handler: (payload: unknown) => void) {
      const set = handlers.get(event) ?? new Set();
      set.add(handler);
      handlers.set(event, set);
      return () => {
        set.delete(handler);
        unsubscribed += 1;
      };
    },
    onSocketConnect(handler: () => void) {
      connectHandlers.add(handler);
      return () => {
        connectHandlers.delete(handler);
        unsubscribed += 1;
      };
    },
    onSocketStatus(listener: (status: string) => void) {
      statusListeners.add(listener);
      listener("connected");
      return () => {
        statusListeners.delete(listener);
        unsubscribed += 1;
      };
    },
    emit(event: string, payload: unknown) {
      handlers.get(event)?.forEach((handler) => handler(payload));
    },
    emitConnect() {
      connectHandlers.forEach((handler) => handler());
    },
  };
});

vi.mock("../../lib/socket", () => ({
  onSocket: socketMock.onSocket,
  onSocketConnect: socketMock.onSocketConnect,
  onSocketStatus: socketMock.onSocketStatus,
}));

const EVENT_PREFIXES: Record<string, string[]> = {
  "booking:created": ["admin", "bookings", "locations"],
  "booking:cancelled": ["admin", "bookings", "locations"],
  "booking:completed": ["admin", "bookings", "locations"],
  "parking:space-status-updated": ["admin", "locations"],
  "parking:space-closed": ["admin", "locations"],
  "parking:space-reopened": ["admin", "locations"],
};

function renderSync(user = makeAuthState().user) {
  const queryClient = makeTestQueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const result = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={makeAuthState({ user })}>
        <RealtimeSync />
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  return { ...result, queryClient, invalidate };
}

function flushDebounce() {
  act(() => {
    vi.advanceTimersByTime(150);
  });
}

function invalidatedPrefixes(spy: { mock: { calls: unknown[][] } }): string[] {
  return spy.mock.calls.map((call) => {
    const arg = call[0] as { queryKey?: unknown[] } | undefined;
    return String(arg?.queryKey?.[0]);
  });
}

describe("RealtimeSync", () => {
  beforeEach(() => {
    socketMock.reset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(Object.keys(EVENT_PREFIXES))("invalidates the right queries for %s", (event) => {
    const { invalidate } = renderSync();

    act(() => socketMock.emit(event, { ignored: true }));
    flushDebounce();

    expect(invalidatedPrefixes(invalidate).sort()).toEqual(EVENT_PREFIXES[event].sort());
  });

  it("coalesces duplicate bursts into one invalidation per prefix", () => {
    const { invalidate } = renderSync();

    act(() => {
      socketMock.emit("booking:created", {});
      socketMock.emit("booking:created", {});
      socketMock.emit("parking:space-closed", {});
    });
    flushDebounce();

    expect(invalidate).toHaveBeenCalledTimes(3);
    expect(invalidatedPrefixes(invalidate).sort()).toEqual(["admin", "bookings", "locations"]);
  });

  it("refreshes locations, bookings, admin and the profile after a reconnect", () => {
    const { invalidate } = renderSync();

    act(() => socketMock.emitConnect());
    flushDebounce();

    expect(invalidatedPrefixes(invalidate).sort()).toEqual(["admin", "bookings", "locations", "me"]);
  });

  it("unsubscribes on logout and ignores later events", () => {
    const { invalidate, rerender, queryClient } = renderSync();
    const before = socketMock.unsubscribed;

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={makeAuthState({ user: null })}>
          <RealtimeSync />
        </AuthContext.Provider>
      </QueryClientProvider>
    );
    expect(socketMock.unsubscribed).toBeGreaterThan(before);

    act(() => socketMock.emit("booking:created", {}));
    flushDebounce();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("never renders or caches socket payloads", () => {
    const { queryClient } = renderSync();

    act(() =>
      socketMock.emit("booking:created", {
        booking: { owner: "another-user", finalCost: 999 },
      })
    );
    flushDebounce();

    expect(document.body.textContent).not.toContain("another-user");
    expect(document.body.textContent).not.toContain("999");
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it("does not duplicate subscriptions under StrictMode", () => {
    const queryClient = makeTestQueryClient();
    render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={makeAuthState()}>
            <RealtimeSync />
          </AuthContext.Provider>
        </QueryClientProvider>
      </StrictMode>
    );

    expect(socketMock.handlers.get("booking:created")?.size).toBe(1);
    expect(socketMock.handlers.get("parking:space-closed")?.size).toBe(1);
    expect(socketMock.connectHandlers.size).toBe(1);
  });
});
