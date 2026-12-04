import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";
import { Icon } from "../shared/icons";

export function AdminLayout() {
  const { user, logout } = useAuth();
  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <h2>Admin</h2>
        <NavLink to="/admin" end><Icon name="overview" />Overview</NavLink>
        <NavLink to="/admin/spaces"><Icon name="spaces" />Spaces</NavLink>
        <NavLink to="/admin/bookings"><Icon name="bookings" />Bookings</NavLink>
        <NavLink to="/admin/activity"><Icon name="activity" />Activity</NavLink>
        <NavLink to="/admin/users"><Icon name="users" />Users</NavLink>
        <NavLink to="/admin/cars"><Icon name="car" />Cars</NavLink>
        <NavLink to="/admin/transactions"><Icon name="transactions" />Transactions</NavLink>
        <NavLink to="/admin/simulation"><Icon name="simulation" />Simulation</NavLink>
        <button onClick={logout}><Icon name="logout" /> Logout ({user?.name})</button>
      </aside>
      <main className="admin-main"><Outlet /></main>
    </div>
  );
}
