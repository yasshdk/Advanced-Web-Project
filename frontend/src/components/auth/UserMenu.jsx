import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import SearchContent from "./searchContent/SearchContent.jsx";
import { checkAuthStatus, logoutUser } from "../../../services/api";

export default function UserMenu() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    async function getAuth() {
      try {
        const data = await checkAuthStatus();
        setUser(data.isAuthenticated ? data.user : null);
      } catch {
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
    } catch (err) {
      console.error("Logout failed", err);
    } finally {
      setUser(null);
      window.location.href = "/";
    }
  };

  if (loading) return null;

  const username = user?.email ? user.email.split("@")[0].slice(0, 8) : "";

  return (
    <div className="user-menu-container">
      <SearchContent />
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
        <div className="user-menu-logged-out">
          <button
            type="button"
            className="user-menu-icon-btn"
            onClick={() => {
              sessionStorage.setItem(
                "redirectAfterLogin",
                window.location.pathname + window.location.search,
              );
              navigate("/login");
            }}
            title="Login"
            aria-label="Login"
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
