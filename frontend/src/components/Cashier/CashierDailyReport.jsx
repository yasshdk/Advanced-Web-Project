import React from "react";
import "./cashier.css";

export default function CashierDailyReport({
  report = {},
  date,
  loading = false,
  currency = "EUR",
}) {
  if (loading) return <p className="cashier-muted">Loading daily report…</p>;
  const money = (value) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency }).format(
      Number(value || 0),
    );

  return (
    <section className="cashier-panel">
      <div className="cashier-panel__heading">
        <h2>Daily sales report</h2>
        <span>{date || report.date || "Selected day"}</span>
      </div>
      <div className="cashier-report-grid">
        <div>
          <span>Total sales</span>
          <strong>{money(report.totalSales)}</strong>
        </div>
        <div>
          <span>Cash received</span>
          <strong>{money(report.cashSales)}</strong>
        </div>
        <div>
          <span>Card received</span>
          <strong>{money(report.cardSales)}</strong>
        </div>
        <div>
          <span>Tickets sold</span>
          <strong>{Number(report.ticketsSold || 0)}</strong>
        </div>
        <div>
          <span>Bookings</span>
          <strong>{Number(report.bookingCount || 0)}</strong>
        </div>
        <div>
          <span>Refunds</span>
          <strong>{money(report.refunds)}</strong>
        </div>
      </div>
      <p className="cashier-help">
        Report values should come from completed payment records and approved
        refunds returned by the backend.
      </p>
    </section>
  );
}
