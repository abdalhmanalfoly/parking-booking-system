import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";
import { LoadingState } from "../shared/ui";
import type { Role } from "../shared/types";

const homeFor = (role: Role) => (role === "ADMIN" ? "/admin" : "/app/locations");

/** Requires an authenticated user with the given role; a wrong role is redirected home. */
export function RoleRoute({ role }: { role: Role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingState label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.role !== role) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}

/** Login/register are only for guests; authenticated users go to their home. */
export function GuestRoute() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Checking your session…" />;
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}
