import React, { useState } from "react";
import "./cashier.css";

export default function CashierBookingSearch({ onSearch, loading = false }) {
  const [query, setQuery] = useState("");

  function submit(event) {
    event.preventDefault();
    onSearch?.(query.trim());
  }

  return (
    <form className="cashier-search" onSubmit={submit}>
      <label htmlFor="cashier-booking-query">Find a booking</label>
      <div>
        <input
          id="cashier-booking-query"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Booking reference, name, email or phone"
        />
        <button
          className="cashier-button"
          type="submit"
          disabled={loading || !query.trim()}
        >
          {loading ? "Searching…" : "Search"}
        </button>
      </div>
    </form>
  );
}
