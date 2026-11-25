import React from "react";
import "./cashier.css";

export default function CashierPaymentHistory({
  payments = [],
  loading = false,
  currency = "EUR",
}) {
  const money = (amount) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency }).format(
      Number(amount || 0),
    );
  if (loading) return <p className="cashier-muted">Loading payments…</p>;
  if (!payments.length)
    return <p className="cashier-empty">No payment records found.</p>;

  return (
    <section className="cashier-panel">
      <h2>Payment history</h2>
      <div className="cashier-table-wrap">
        <table className="cashier-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Reference</th>
              <th>Method</th>
              <th>Status</th>
              <th className="numeric">Amount</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((payment) => (
              <tr key={payment.id || payment.reference}>
                <td>
                  {payment.createdAt
                    ? new Date(payment.createdAt).toLocaleString()
                    : payment.created_at
                      ? new Date(payment.created_at).toLocaleString()
                      : "—"}
                </td>
                <td>{payment.reference || payment.bookingReference || "—"}</td>
                <td>
                  {payment.method ||
                    payment.paymentMethod ||
                    payment.payment_method ||
                    "—"}
                </td>
                <td>{payment.status || "—"}</td>
                <td className="numeric">{money(payment.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
