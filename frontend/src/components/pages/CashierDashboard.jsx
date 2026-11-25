import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { fetchCashierDashboard } from "../../../services/api";

import CashierNavigation from "../Cashier/CashierNavigation";
import CashierStats from "../Cashier/CashierStats";

import CashierSellTickets from "../Cashier/CashierSellTickets";
import CashierManageBookings from "../Cashier/CashierManageBookings";

import "../Cashier/cashier.css";

export default function CashierDashboard() {
  const [cashierData, setCashierData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");

  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        const data = await fetchCashierDashboard();

        if (isMounted) {
          setCashierData(data);
        }
      } catch (err) {
        if (!isMounted) return;

        if (err.status === 401) {
          navigate("/login", { replace: true });
        } else if (err.status === 403) {
          setError("Access denied: Cashier or Admin permissions required.");
        } else {
          setError("Failed to load cashier dashboard.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  if (loading) {
    return <div className="state-message">Loading cashier dashboard...</div>;
  }

  if (error) {
    return <div className="state-message error">{error}</div>;
  }

  if (!cashierData) {
    return <div className="state-message">No dashboard data available.</div>;
  }

  return (
    <div className="cashier-layout">
      <aside className="cashier-sidebar">
        <CashierNavigation activeTab={activeTab} onTabChange={setActiveTab} />
      </aside>

      <main className="cashier-main">
        {/* Dashboard */}
        {activeTab === "dashboard" && (
          <>
            <CashierStats stats={cashierData.stats || {}} />

            <section className="cashier-welcome">
              <h2>Box Office Overview</h2>
              <p>
                Manage ticket sales, showtimes, customer bookings and payments
                from your cashier workspace.
              </p>
            </section>
          </>
        )}

        {/* Sell Tickets */}
        {activeTab === "sell-tickets" && <CashierSellTickets />}

        {/* Manage Bookings */}
        {activeTab === "bookings" && <CashierManageBookings />}
      </main>
    </div>
  );
}
