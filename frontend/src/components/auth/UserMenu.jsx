import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { checkAuthStatus, logoutUser } from "../../../services/api";

export default function UserMenu() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    async function getAuth() {
      try {
        const data = await checkAuthStatus();
        if (data.isAuthenticated) {
          setUser(data.user);
        } else {
          setUser(null);
        }
      } catch (err) {
        setUser(null);
      } finally {
        setLoading(false);
      }
    }
    getAuth();
  }, []);

  const handleLogout = async () => {
    try {
      await logoutUser();
      setUser(null);
      // Use hard browser navigation to avoid router/guard traps
      window.location.href = "/";
    } catch (err) {
      console.error("Logout failed", err);
      window.location.href = "/";
    }
  };

  if (loading) return null;

  const username = user?.email ? user.email.split("@")[0].slice(0, 8) : "";

  return (
    <div className="user-menu-container">
      {user ? (
        <>
          <span className="user-menu-info">Hi, {username}</span>

          {user.role === "admin" && (
            <button
              className="user-menu-dashboard-btn"
              onClick={() => navigate("/admin/dashboard")}
            >
              Admin
            </button>
          )}

          {user.role === "cashier" && (
            <button
              className="user-menu-dashboard-btn"
              onClick={() => navigate("/cashier/dashboard")}
            >
              POS
            </button>
          )}

          {user.role === "registered_user" && (
            <button
              className="user-menu-dashboard-btn"
              onClick={() => navigate("/profile")}
            >
              Profile
            </button>
          )}

          <button className="user-menu-logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </>
      ) : (
        <div
          className="user-menu-logged-out"
          style={{ display: "flex", alignItems: "center", gap: "16px" }}
        >
          {/* Search Icon (Pure Vector SVG - Gold) */}
          <button
            type="button"
            className="user-menu-icon-btn"
            onClick={() => console.log("Search clicked")}
            title="Search Movies"
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "4px",
              display: "flex",
              alignItems: "center",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#ffc700">
              <path d="M10 2a8 8 0 0 1 5.292 13.712l4.95 4.95-1.414 1.414-4.95-4.95A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" />
            </svg>
          </button>

          {/* Login Icon (Pure Vector SVG - Gold) */}
          <button
            type="button"
            className="user-menu-icon-btn"
            onClick={() => {
              // 1. Save the current page before heading to login
              sessionStorage.setItem(
                "redirectAfterLogin",
                window.location.pathname + window.location.search,
              );
              // 2. Navigate to login
              navigate("/login");
            }}
            title="Login"
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "4px",
              display: "flex",
              alignItems: "center",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#ffc700">
              <path d="M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 12c5.33 0 8 2.67 8 4v2H4v-2c0-1.33 2.67-4 8-4z" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
