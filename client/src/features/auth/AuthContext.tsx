import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth";
import { connectSocket, disconnectSocket } from "../../lib/socket";
import { queryClient } from "../../lib/query";
import { ApiError, setUnauthorizedHandler, tokenStore } from "../../shared/api";
import type { AuthResponse, ProfileUser } from "../../shared/types";

export interface AuthState {
  user: ProfileUser | null;
  loading: boolean;
  /** True when a request with an existing token was rejected or the stored session is gone. */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<ProfileUser>;
  register: (name: string, email: string, password: string) => Promise<ProfileUser>;
  logout: () => Promise<void>;
  /** Keep the context in sync after a profile edit. */
  updateUser: (user: ProfileUser) => void;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

const clearLocalSession = () => {
  tokenStore.clear();
  disconnectSocket();
  queryClient.clear();
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const navigate = useNavigate();

  // A 401 on any authenticated request means the token is no longer usable.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearLocalSession();
      setUser(null);
      setSessionExpired(true);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Restore the session after a refresh: token -> /auth/me.
  useEffect(() => {
    if (!tokenStore.has()) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const token = tokenStore.get()!;
    authApi
      .me()
      .then(({ user: profile }) => {
        if (cancelled) return;
        setUser(profile);
        connectSocket(token);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Keep the token on a network error (offline reload); only a rejected token expires the session.
        if (error instanceof ApiError && error.status === 401) {
          tokenStore.clear();
          setSessionExpired(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const finish = useCallback(async (response: AuthResponse) => {
    tokenStore.set(response.token);
    connectSocket(response.token);
    const { user: profile } = await authApi.me();
    setUser(profile);
    setSessionExpired(false);
    queryClient.clear();
    return profile;
  }, []);

  const login = useCallback(
    async (email: string, password: string) => finish(await authApi.login({ email, password })),
    [finish]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => finish(await authApi.register({ name, email, password })),
    [finish]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // The token may already be expired; local state must still be cleared.
    }
    clearLocalSession();
    setUser(null);
    setSessionExpired(false);
    navigate("/login", { replace: true });
  }, [navigate]);

  const updateUser = useCallback((profile: ProfileUser) => setUser(profile), []);

  return (
    <AuthContext.Provider value={{ user, loading, sessionExpired, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}
