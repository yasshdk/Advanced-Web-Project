import React from "react";
import "./cashier.css";

const links = [
  { id: "dashboard", label: "Dashboard", icon: "▦" },
  { id: "sell-tickets", label: "Sell tickets", icon: "▣" },
  { id: "showtimes", label: "Showtimes", icon: "◷" },
  { id: "bookings", label: "Manage bookings", icon: "⌕" },
  { id: "payments", label: "Payment history", icon: "€" },
  { id: "reports", label: "Daily report", icon: "▤" },
];

export default function CashierNavigation({ activeTab, onTabChange }) {
  return (
    <nav className="cashier-nav" aria-label="Cashier navigation">
      <div className="cashier-nav__brand">
        RIO CINEMA <span>BOX OFFICE</span>
      </div>

      <div className="cashier-nav__links">
        {links.map((link) => (
          <button
            key={link.id}
            type="button"
            onClick={() => onTabChange(link.id)}
            className={`cashier-nav__link ${
              activeTab === link.id ? "is-active" : ""
            }`}
          >
            <span aria-hidden="true">{link.icon}</span>
            {link.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
