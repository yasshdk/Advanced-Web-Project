import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { fetchAdminDashboard } from "../../../services/api";
import AdminNavigation from "./AdminNavigation";

export default function AdminDashboard() {
  const [adminData, setAdminData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        const data = await fetchAdminDashboard();

        if (!cancelled) {
          setAdminData(data);
        }
      } catch (err) {
        if (cancelled) return;

        if (err.status === 401) {
          navigate("/login");
        } else if (err.status === 403) {
          setError("Access denied. Administrator access is required.");
        } else {
          setError(err.message || "Failed to load admin data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="admin-page">
      <AdminNavigation />

      <main className="admin-page-content">
        {loading ? (
          <div className="state-message">Loading admin portal...</div>
        ) : error ? (
          <div className="state-message error" role="alert">
            {error}
          </div>
        ) : (
          <>
            <h1 className="page-title admin-title">
              Admin Management Dashboard
            </h1>

            <p className="page-subtitle">
              {adminData?.message || "Manage your cinema."}
            </p>

            <div className="card-panel">
              <h2>System Statistics</h2>

              <p>
                <strong>Total Registered Users:</strong>{" "}
                {adminData?.stats?.totalUsers ?? 0}
              </p>

              <p>
                <strong>Active Administrator:</strong>{" "}
                {adminData?.stats?.activeAdmin ?? "Not available"}
              </p>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
