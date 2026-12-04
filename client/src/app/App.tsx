import { Navigate, Route, Routes } from "react-router-dom";
import { GuestRoute, RoleRoute } from "../guards/RouteGuards";
import { UserLayout } from "../layouts/UserLayout";
import { AdminLayout } from "../layouts/AdminLayout";
import { useAuth } from "../features/auth/AuthContext";
import { LoadingState } from "../shared/ui";
import { LoginPage } from "../pages/LoginPage";
import { RegisterPage } from "../pages/RegisterPage";
import { LocationsPage } from "../pages/LocationsPage";
import { MapPage } from "../pages/MapPage";
import { LocationDetailsPage } from "../pages/LocationDetailsPage";
import { ActiveBookingPage } from "../pages/ActiveBookingPage";
import { MyBookingsPage } from "../pages/MyBookingsPage";
import { ProfilePage } from "../pages/ProfilePage";
import {
  AdminActivity,
  AdminBookings,
  AdminCars,
  AdminOverview,
  AdminSimulation,
  AdminSpaces,
  AdminTransactions,
  AdminUsers,
} from "../features/admin/AdminPages";
import { RealtimeSync } from "../features/realtime/RealtimeSync";

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "ADMIN" ? "/admin" : "/app/locations"} replace />;
}

export function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<RoleRoute role="USER" />}>
        <Route
          path="/app"
          element={
            <>
              <RealtimeSync />
              <UserLayout />
            </>
          }
        >
          <Route index element={<Navigate to="/app/locations" replace />} />
          <Route path="locations" element={<LocationsPage />} />
          <Route path="locations/:locationId" element={<LocationDetailsPage />} />
          <Route path="map" element={<MapPage />} />
          <Route path="active" element={<ActiveBookingPage />} />
          <Route path="bookings" element={<MyBookingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
      </Route>

      {/* All admin dashboards are wired to the real /admin endpoints behind the ADMIN role guard. */}
      <Route element={<RoleRoute role="ADMIN" />}>
        <Route
          path="/admin"
          element={
            <>
              <RealtimeSync />
              <AdminLayout />
            </>
          }
        >
          <Route index element={<AdminOverview />} />
          <Route path="spaces" element={<AdminSpaces />} />
          <Route path="bookings" element={<AdminBookings />} />
          <Route path="activity" element={<AdminActivity />} />
          <Route path="simulation" element={<AdminSimulation />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="cars" element={<AdminCars />} />
          <Route path="transactions" element={<AdminTransactions />} />
        </Route>
      </Route>

      <Route path="/" element={<HomeRedirect />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
