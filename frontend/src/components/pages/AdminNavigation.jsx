import React, { useState, useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import { fetchAdminPrivateScreenings } from "../../../services/api";
import "./AdminNavigation.css";

const links = [
  { to: "/admin/dashboard", label: "Dashboard" },
  { to: "/admin/movies/import", label: "Import Movies" },
  { to: "/admin/movies/manage", label: "Manage Movies" },
  { to: "/admin/showtimes", label: "Schedule Showtimes" },
  { to: "/admin/private-screenings", label: "Private Screenings" },
  { to: "/admin/master-schedule", label: "Master Time Line" },
  { to: "/admin/business-rules", label: "Business Rules" },
];

export default function AdminNavigation() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // load the numbers of pending requests

  useEffect(() => {
    let cancelled = false;

    async function loadPendingCount() {
      try {
        const requests = await fetchAdminPrivateScreenings();

        if (!cancelled) {
          const pending = requests.filter(
            (request) => request.status === "pending",
          );

          setPendingCount(pending.length);
        }
      } catch (error) {
        console.error("Could not load pending screening count:", error);
      }
    }

    loadPendingCount();

    const interval = setInterval(loadPendingCount, 30000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return (
    <div className="admin-shared-header" ref={menuRef}>
      <div className="admin-shared-header-inner">
        <div className="admin-brand">
          <span className="admin-brand-icon" aria-hidden="true">
            🎬
          </span>
          <h2>Cinema Administration</h2>
        </div>

        <button
          type="button"
          className="admin-menu-toggle"
          aria-label={menuOpen ? "Close admin menu" : "Open admin menu"}
          aria-expanded={menuOpen}
          aria-controls="admin-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <nav
          id="admin-navigation"
          className={`admin-navigation${menuOpen ? " admin-navigation-open" : ""}`}
          aria-label="Admin navigation"
        >
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `admin-navigation-link${isActive ? " active" : ""}`
              }
            >
              {link.label}

              {link.to === "/admin/private-screenings" && pendingCount > 0 && (
                <span className="admin-pending-count">{pendingCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
