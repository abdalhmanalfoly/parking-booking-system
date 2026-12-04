import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";
import { Button } from "../shared/ui";
import { Icon } from "../shared/icons";
import type { IconName } from "../shared/icon-names";

const NAV_ITEMS: { to: string; label: string; icon: IconName }[] = [
  { to: "/app/locations", label: "Locations", icon: "locations" },
  { to: "/app/map", label: "Map", icon: "map" },
  { to: "/app/active", label: "Active", icon: "active" },
  { to: "/app/bookings", label: "Bookings", icon: "bookings" },
  { to: "/app/profile", label: "Profile", icon: "profile" },
];

export function UserLayout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const section = NAV_ITEMS.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))?.label ?? "Parking";
  const initial = (user?.name ?? "?").trim().charAt(0).toUpperCase();
  return (
    <div className="user-shell">
      <aside className="user-sidebar" aria-label="Primary">
        <span className="user-header__brand"><Icon name="pin" /><span>Parking</span></span>
        <nav className="side-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} className="side-nav__link">
              <Icon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="user-header__actions">
          <span className="user-header__car">{user?.car?.name ?? user?.name ?? ""}</span>
          <Button variant="ghost" icon="logout" onClick={() => void logout()} aria-label="Log out">
            Log out
          </Button>
        </div>
      </aside>
      <header className="user-header user-header--mobile">
        <span className="user-header__brand"><Icon name="pin" /><span>Parking</span></span>
        <div className="user-header__actions">
          <span className="user-header__car">{user?.car?.name ?? user?.name ?? ""}</span>
        </div>
      </header>
      <header className="user-header user-header--desktop">
        <nav className="topbar__crumbs" aria-label="Breadcrumb">
          <span>Parking</span>
          <span aria-hidden="true">/</span>
          <strong aria-current="page">{section}</strong>
        </nav>
        <div className="topbar__user">
          <span className="topbar__avatar" aria-hidden="true">{initial}</span>
          <span>{user?.name ?? ""}</span>
        </div>
      </header>
      <main className="user-main">
        <Outlet />
      </main>
      <nav className="bottom-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} className="bottom-nav__link">
            <Icon name={item.icon} />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
