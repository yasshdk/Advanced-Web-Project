import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fetchAdminDashboard } from "../../../services/api";

export default function AdminDashboard() {
  const [adminData, setAdminData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    async function loadData() {
      try {
        const data = await fetchAdminDashboard();
        setAdminData(data);
      } catch (err) {
        if (err.status === 401) {
          navigate("/login");
        } else if (err.status === 403) {
          setError(
            "Access Denied: You must be an administrator to view this page.",
          );
        } else {
          setError("Failed to load admin data.");
        }
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [navigate]);

  if (loading)
    return <div className="state-message">Loading admin portal...</div>;
  if (error) return <div className="state-message error">{error}</div>;

  return (
    <div className="page-container">
      <h1 className="page-title admin-title">🛡️ Admin Management Dashboard</h1>
      <p className="page-subtitle">{adminData?.message}</p>

      <div className="card-panel">
        <h3>System Statistics</h3>
        <p>
          <strong>Total Registered Users:</strong>{" "}
          {adminData?.stats?.totalUsers}
        </p>
        <p>
          <strong>Active Administrator:</strong> {adminData?.stats?.activeAdmin}
        </p>
      </div>
    </div>
  );
}
