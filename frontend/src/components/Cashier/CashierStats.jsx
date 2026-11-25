import React from "react";
import "./cashier.css";

const cards = [
  ["Today's sales", "todaySales", "currency"],
  ["Tickets sold", "ticketsSold", "number"],
  ["Upcoming showtimes", "upcomingShowtimes", "number"],
  ["Available seats", "availableSeats", "number"],
];

export default function CashierStats({ stats = {}, currency = "EUR" }) {
  const money = (value) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency }).format(
      Number(value || 0),
    );

  return (
    <section className="cashier-stats" aria-label="Cashier statistics">
      {cards.map(([label, key, type]) => (
        <article className="cashier-stat-card" key={key}>
          <p>{label}</p>
          <strong>
            {type === "currency"
              ? money(stats[key])
              : Number(stats[key] || 0).toLocaleString()}
          </strong>
        </article>
      ))}
    </section>
  );
}
