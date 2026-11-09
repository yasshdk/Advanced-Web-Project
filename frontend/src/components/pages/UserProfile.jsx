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
      navigate("/login");
    } catch (err) {
      console.error("Logout failed", err);
    }
  };

  if (loading) return null;

  const username = user?.email ? user.email.split("@")[0] : "";

  return (
    <div className="user-menu-container">
      {user ? (
        // --- VIEW WHEN LOGGED IN ---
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
        // --- VIEW WHEN LOGGED OUT (Completely new icons: Search + Theater Entrance Door) ---
        <div
          className="user-menu-logged-out"
          style={{ display: "flex", alignItems: "center", gap: "16px" }}
        >
          {/* Search Movies Icon */}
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
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <circle
                cx="10"
                cy="10"
                r="7"
                stroke="#ffc700"
                strokeWidth="2.5"
              />
              <line
                x1="15"
                y1="15"
                x2="21"
                y2="21"
                stroke="#ffc700"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </button>

          {/* Login Icon: Replaced with a clean Theater Entrance / Door icon */}
          <button
            type="button"
            className="user-menu-icon-btn"
            onClick={() => navigate("/login")}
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
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              {/* Door frame */}
              <rect
                x="5"
                y="3"
                width="10"
                height="18"
                rx="1"
                stroke="#ffc700"
                strokeWidth="2"
              />
              {/* Entry arrow pointing inside */}
              <path
                d="M10 12h9m-3-3l3 3-3 3"
                stroke="#ffc700"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
