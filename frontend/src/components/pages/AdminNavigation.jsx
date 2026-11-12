import React from "react";
import { NavLink } from "react-router-dom";

const links = [
  { to: "/admin/dashboard", label: "Dashboard" },
  { to: "/admin/movies/import", label: "Import Movies" },
  { to: "/admin/movies/manage", label: "Manage Movies" },
  { to: "/admin/showtimes", label: "Schedule Showtimes" },
  { to: "/admin/private-screenings", label: "Private Screenings" },
  { to: "/admin/master-schedule", label: "Master Time Line" }, // <-- Added here
];

export default function AdminNavigation() {
  return (
    <nav
      aria-label="Admin navigation"
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "10px",
        margin: "24px 0",
        paddingBottom: "16px",
        borderBottom: "1px solid #ddd",
      }}
    >
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          style={({ isActive }) => ({
            display: "inline-block",
            padding: "10px 16px",
            borderRadius: "6px",
            textDecoration: "none",
            fontWeight: 600,
            background: isActive ? "#222" : "#eee",
            color: isActive ? "#fff" : "#222",
          })}
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
