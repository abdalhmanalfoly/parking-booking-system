import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./AuthContext";
import type { AuthState } from "./AuthContext";
import { LoginPage } from "../../pages/LoginPage";
import { RegisterPage } from "../../pages/RegisterPage";
import { RoleRoute } from "../../guards/RouteGuards";
import { UserLayout } from "../../layouts/UserLayout";
import { ApiError } from "../../shared/api";
import {
  jsonResponse,
  makeAuthState,
  makeTestQueryClient,
  mockFetch,
  renderWithAuth,
  testUser,
} from "../../test/utils";

const socketMocks = vi.hoisted(() => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
}));

vi.mock("../../lib/socket", () => socketMocks);

function renderLogin(authOverrides = {}) {
  const auth = makeAuthState(authOverrides);
  const result = renderWithAuth(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/app/locations" element={<p>Locations home</p>} />
      <Route path="/admin" element={<p>Admin home</p>} />
    </Routes>,
    { route: "/login", auth }
  );
  return { ...result, auth };
}

describe("LoginPage", () => {
  it("submits credentials and routes a USER to /app/locations", async () => {
    const user = userEvent.setup();
    const { auth } = renderLogin({ login: vi.fn().mockResolvedValue(testUser) });

    await user.type(screen.getByLabelText("Email"), "test@example.com");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(auth.login).toHaveBeenCalledWith("test@example.com", "secret123");
    expect(await screen.findByText("Locations home")).toBeVisible();
  });

  it("routes an ADMIN to /admin", async () => {
    const user = userEvent.setup();
    const admin = { ...testUser, role: "ADMIN" as const };
    renderLogin({ login: vi.fn().mockResolvedValue(admin) });

    await user.type(screen.getByLabelText("Email"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText("Admin home")).toBeVisible();
  });

  it("shows the server rejection for invalid credentials", async () => {
    const user = userEvent.setup();
    renderLogin({
      login: vi.fn().mockRejectedValue(new ApiError(401, "UNAUTHORIZED", "Invalid email or password")),
    });

    await user.type(screen.getByLabelText("Email"), "bad@example.com");
    await user.type(screen.getByLabelText("Password"), "wrongpass");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
  });

  it("shows the session-expired notice", () => {
    renderLogin({ sessionExpired: true });
    expect(screen.getByText(/session has expired/i)).toBeVisible();
  });
});

describe("RegisterPage", () => {
  function renderRegister(register = vi.fn().mockResolvedValue(testUser)) {
    renderWithAuth(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/app/locations" element={<p>Locations home</p>} />
      </Routes>,
      { route: "/register", auth: makeAuthState({ register }) }
    );
    return register;
  }

  it("registers name/email/password without sending a role", async () => {
    const user = userEvent.setup();
    const register = renderRegister();

    await user.type(screen.getByLabelText("Name"), "New User");
    await user.type(screen.getByLabelText("Email"), "new@example.com");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(register).toHaveBeenCalledWith("New User", "new@example.com", "secret123");
    expect((register.mock.calls[0] as unknown[]).length).toBe(3);
    expect(await screen.findByText("Locations home")).toBeVisible();
  });

  it("blocks short passwords before calling the API", async () => {
    const user = userEvent.setup();
    const register = renderRegister();

    await user.type(screen.getByLabelText("Name"), "New User");
    await user.type(screen.getByLabelText("Email"), "new@example.com");
    await user.type(screen.getByLabelText("Password"), "short");

    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    expect(register).not.toHaveBeenCalled();
  });

  it("shows a duplicate-email rejection", async () => {
    const user = userEvent.setup();
    renderRegister(vi.fn().mockRejectedValue(new ApiError(409, "EMAIL_TAKEN", "Email already registered")));

    await user.type(screen.getByLabelText("Name"), "New User");
    await user.type(screen.getByLabelText("Email"), "taken@example.com");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Email already registered");
  });
});

describe("AuthProvider session lifecycle", () => {
  function renderApp(initialPath: string) {
    return render(
      <QueryClientProvider client={makeTestQueryClient()}>
        <MemoryRouter initialEntries={[initialPath]}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RoleRoute role="USER" />}>
                <Route path="/app" element={<UserLayout />}>
                  <Route path="locations" element={<p>Locations screen</p>} />
                </Route>
              </Route>
              <Route element={<RoleRoute role="ADMIN" />}>
                <Route path="/admin" element={<p>Admin screen</p>} />
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  it("restores a stored session and renders the protected route", async () => {
    localStorage.setItem("parking_token", "stored-token");
    mockFetch((url) =>
      url.endsWith("/api/auth/me") ? jsonResponse({ user: testUser }) : jsonResponse({}, 404)
    );

    renderApp("/app/locations");

    expect(await screen.findByText("Locations screen")).toBeVisible();
    expect(socketMocks.connectSocket).toHaveBeenCalledWith("stored-token");
  });

  it("redirects a guest to /login", async () => {
    mockFetch(() => jsonResponse({}, 401));
    renderApp("/app/locations");
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeVisible();
  });

  it("treats a rejected stored token as an expired session", async () => {
    localStorage.setItem("parking_token", "expired-token");
    mockFetch(() =>
      jsonResponse({ error: { code: "UNAUTHORIZED", message: "Invalid token" } }, 401)
    );

    renderApp("/app/locations");

    expect(await screen.findByText(/session has expired/i)).toBeVisible();
    expect(localStorage.getItem("parking_token")).toBeNull();
  });

  it("blocks a USER from the admin area", async () => {
    localStorage.setItem("parking_token", "user-token");
    mockFetch((url) =>
      url.endsWith("/api/auth/me") ? jsonResponse({ user: testUser }) : jsonResponse({}, 404)
    );

    renderApp("/admin");

    expect(await screen.findByText("Locations screen")).toBeVisible();
    expect(screen.queryByText("Admin screen")).not.toBeInTheDocument();
  });

  it("logs out: clears the token, disconnects the socket and returns to /login", async () => {
    localStorage.setItem("parking_token", "user-token");
    mockFetch((url) => {
      if (url.endsWith("/api/auth/me")) return jsonResponse({ user: testUser });
      if (url.endsWith("/api/auth/logout")) return jsonResponse(undefined, 204);
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderApp("/app/locations");

    await user.click(await screen.findByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeVisible();
    expect(localStorage.getItem("parking_token")).toBeNull();
    expect(socketMocks.disconnectSocket).toHaveBeenCalled();
  });

  it("exposes updateUser so profile edits reach the layout", async () => {
    const probeRef: { current: AuthState | null } = { current: null };
    function Probe() {
      probeRef.current = useAuth();
      return <p>Probe</p>;
    }
    localStorage.setItem("parking_token", "probe-token");
    mockFetch((url) =>
      url.endsWith("/api/auth/me") ? jsonResponse({ user: testUser }) : jsonResponse({}, 404)
    );

    render(
      <QueryClientProvider client={makeTestQueryClient()}>
        <MemoryRouter>
          <AuthProvider>
            <Probe />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => expect(probeRef.current?.user).not.toBeNull());
    act(() => probeRef.current?.updateUser({ ...testUser, name: "Renamed" }));
    await waitFor(() => expect(probeRef.current?.user?.name).toBe("Renamed"));
  });
});
