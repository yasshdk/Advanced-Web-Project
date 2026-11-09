import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fetchCashierDashboard } from "../../../services/api";

export default function CashierDashboard() {
  const [cashierData, setCashierData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    async function loadData() {
      try {
        const data = await fetchCashierDashboard();
        setCashierData(data);
      } catch (err) {
        if (err.status === 401) {
          navigate("/login");
        } else if (err.status === 403) {
          setError("Access Denied: Staff permissions required.");
        } else {
          setError("Failed to load cashier data.");
        }
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [navigate]);

  if (loading)
    return <div className="state-message">Loading POS interface...</div>;
  if (error) return <div className="state-message error">{error}</div>;

  return (
    <div className="page-container">
      <h1 className="page-title cashier-title">🎟️ Cashier Box Office / POS</h1>
      <p className="page-subtitle">{cashierData?.message}</p>
    </div>
  );
}
