import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfilePage } from "./ProfilePage";
import { jsonResponse, makeAuthState, mockFetch, renderWithAuth } from "../test/utils";
import type { Car, ProfileUser } from "../shared/types";

afterEach(() => {
  vi.restoreAllMocks();
});

const CAR: Car = { id: "car-1", name: "Ada's Car" };

function makeProfile(overrides: Partial<ProfileUser> = {}): ProfileUser {
  return {
    id: "user-1",
    name: "Ada Lovelace",
    email: "ada@example.com",
    role: "USER",
    createdAt: "2026-01-01T00:00:00.000Z",
    car: CAR,
    ...overrides,
  };
}

describe("ProfilePage", () => {
  it("renders name, email, role and exactly one car name; no ids/password/token", async () => {
    const me = makeProfile();
    mockFetch((url) => {
      if (url.endsWith("/users/me")) return jsonResponse({ user: me });
      return jsonResponse({ car: me.car });
    });

    renderWithAuth(<ProfilePage />, { auth: makeAuthState({ user: me }) });

    expect(await screen.findByText("Ada Lovelace")).toBeVisible();
    expect(screen.getByText("ada@example.com")).toBeVisible();
    expect(screen.getByText("USER")).toBeVisible();
    expect(screen.getAllByText("Ada's Car")).toHaveLength(1); // exactly one car name rendered

    // No ids or sensitive data exposed.
    expect(screen.queryByText("user-1")).not.toBeInTheDocument();
    expect(screen.queryByText("car-1")).not.toBeInTheDocument();
    expect(screen.queryByText(/password/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/token/i)).not.toBeInTheDocument();
  });

  it("shows loading while fetching", () => {
    mockFetch(() => new Promise<Response>(() => undefined));
    renderWithAuth(<ProfilePage />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("shows error + Retry and recovers on retry", async () => {
    const user = userEvent.setup();
    const me = makeProfile();
    let fail = true;
    mockFetch(() => {
      if (fail) return jsonResponse({ error: { code: "INTERNAL", message: "boom" } }, 500);
      return jsonResponse({ user: me });
    });

    renderWithAuth(<ProfilePage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();

    fail = false;
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("Ada Lovelace")).toBeVisible();
  });
});

describe("ProfilePage name editing", () => {
  it("PATCH /users/me, updates UI after server responds, calls updateUser", async () => {
    const user = userEvent.setup();
    let current = makeProfile();
    const patchCalls: { body: unknown }[] = [];

    mockFetch((url, init) => {
      const method = init?.method ?? "GET";
      if (url.endsWith("/users/me") && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { name: string };
        patchCalls.push({ body });
        current = { ...current, name: body.name };
        return jsonResponse({ user: current });
      }
      if (url.endsWith("/users/me")) return jsonResponse({ user: current });
      if (url.endsWith("/cars/me")) return jsonResponse({ car: current.car });
      return jsonResponse({});
    });

    const updateUser = vi.fn();
    renderWithAuth(<ProfilePage />, { auth: makeAuthState({ user: current, updateUser }) });

    // Profile name field in the edit form.
    const nameField = await screen.findByLabelText("Name");
    expect(nameField).toHaveValue("Ada Lovelace");

    await user.clear(nameField);
    await user.type(nameField, "Grace Hopper");
    await user.click(screen.getByRole("button", { name: /save name/i }));

    // Server-returned value shows in UI after server responds.
    await waitFor(() => expect(screen.getAllByText("Grace Hopper").length).toBeGreaterThan(0));

    // PATCH /users/me with {name} strictly.
    expect(patchCalls.length).toBe(1);
    expect(patchCalls[0].body).toEqual({ name: "Grace Hopper" });

    // Auth context updated with the server-returned user.
    expect(updateUser).toHaveBeenCalled();
    expect(updateUser).toHaveBeenCalledWith(expect.objectContaining({ name: "Grace Hopper" }));
  });

  it("disables the submit while pending", async () => {
    const user = userEvent.setup();
    const me = makeProfile();
    let releasePatch!: () => void;
    const patchGate = new Promise<void>((resolve) => {
      releasePatch = resolve;
    });

    mockFetch(async (url, init) => {
      const method = init?.method ?? "GET";
      if (url.endsWith("/users/me") && method === "PATCH") {
        await patchGate;
        return jsonResponse({ user: { ...me, name: "Grace Hopper" } });
      }
      if (url.endsWith("/users/me")) return jsonResponse({ user: me });
      return jsonResponse({});
    });

    renderWithAuth(<ProfilePage />);
    const nameField = await screen.findByLabelText("Name");
    await user.clear(nameField);
    await user.type(nameField, "Grace Hopper");

    const submit = screen.getByRole("button", { name: /save name/i });
    await user.click(submit);

    await waitFor(() => expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled());
    releasePatch();
    await waitFor(() => expect(screen.getByRole("button", { name: /save name/i })).toBeEnabled());
  });
});

describe("ProfilePage car renaming", () => {
  it("PATCH /cars/me and updates UI after server responds", async () => {
    const user = userEvent.setup();
    let current = makeProfile();
    const patchCalls: { body: unknown }[] = [];

    mockFetch((url, init) => {
      const method = init?.method ?? "GET";
      if (url.endsWith("/cars/me") && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { name: string };
        patchCalls.push({ body });
        current = { ...current, car: { ...CAR, name: body.name } };
        return jsonResponse({ car: current.car });
      }
      if (url.endsWith("/users/me")) return jsonResponse({ user: current });
      if (url.endsWith("/cars/me")) return jsonResponse({ car: current.car });
      return jsonResponse({});
    });

    renderWithAuth(<ProfilePage />);

    const carField = await screen.findByLabelText("Car name");
    expect(carField).toHaveValue("Ada's Car");

    await user.clear(carField);
    await user.type(carField, "Blue Van");
    await user.click(screen.getByRole("button", { name: /save car name/i }));

    // Server-returned car name shows in UI after server responds.
    await waitFor(() => expect(screen.getAllByText("Blue Van").length).toBeGreaterThan(0));
    expect(screen.queryByText("Ada's Car")).not.toBeInTheDocument();

    // PATCH /cars/me with {name} strictly.
    expect(patchCalls.length).toBe(1);
    expect(patchCalls[0].body).toEqual({ name: "Blue Van" });
  });
});

describe("ProfilePage logout", () => {
  it("calls useAuth().logout", async () => {
    const user = userEvent.setup();
    const me = makeProfile();
    mockFetch((url) => {
      if (url.endsWith("/users/me")) return jsonResponse({ user: me });
      return jsonResponse({});
    });

    const logout = vi.fn().mockResolvedValue(undefined);
    renderWithAuth(<ProfilePage />, { auth: makeAuthState({ user: me, logout }) });

    await screen.findByText("Ada Lovelace");
    await user.click(screen.getByRole("button", { name: /logout/i }));

    expect(logout).toHaveBeenCalledTimes(1);
  });
});
