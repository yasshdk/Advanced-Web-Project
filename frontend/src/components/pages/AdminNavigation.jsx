import React from "react";
import { NavLink } from "react-router-dom";

const links = [
  { to: "/admin/dashboard", label: "Dashboard" },
  { to: "/admin/movies/import", label: "Import Movies" },
  { to: "/admin/movies/manage", label: "Manage Movies" },
  { to: "/admin/showtimes", label: "Schedule Showtimes" },
  { to: "/admin/private-screenings", label: "Private Screenings" },
  { to: "/admin/master-schedule", label: "Master Time Line" },
];

export default function AdminNavigation() {
  return (
    <div className="admin-shared-header">
      <div className="admin-shared-header-inner">
        <div className="admin-brand">
          <span className="admin-brand-icon" aria-hidden="true">
            🎬
          </span>
          <h2>Cinema Administration</h2>
        </div>

        <nav className="admin-navigation" aria-label="Admin navigation">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end
              className={({ isActive }) =>
                `admin-navigation-link${isActive ? " active" : ""}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
