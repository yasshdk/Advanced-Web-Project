// src/components/ShowtimeSelector.jsx
import React from "react";

export default function ShowtimeSelector({
  showtimes = [],
  loading,
  onSelectShowtime,
  selectedShowtimeId,
}) {
  const formatReadableDate = (dateString) => {
    if (!dateString) return "";
    const parts = dateString.split("-");
    if (parts.length !== 3) return dateString;

    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);

    const dateObj = new Date(year, month, day);
    if (isNaN(dateObj.getTime())) return dateString;

    const options = {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    };
    return dateObj.toLocaleDateString("en-US", options);
  };

  return (
    <div className="mb-5 p-4 bg-dark rounded shadow border border-secondary">
      <h3 className="mb-3 text-light">Select Showtime & Tickets</h3>

      {loading ? (
        <p className="text-muted mb-0">Loading showtimes...</p>
      ) : showtimes.length === 0 ? (
        <p className="text-muted mb-0">
          No showtimes available for this theater right now.
        </p>
      ) : (
        <div className="d-flex gap-3 flex-wrap">
          {showtimes.map((slot) => {
            const isSelected = selectedShowtimeId === slot.id;
            return (
              <button
                key={slot.id}
                onClick={() => onSelectShowtime(slot)}
                className={`btn text-start text-decoration-none shadow-sm position-relative showtime-card-btn ${
                  isSelected
                    ? "showtime-card-selected"
                    : "showtime-card-default"
                }`}
              >
                <div className="small text-warning fw-bold mb-1">
                  📅 {formatReadableDate(slot.show_date)}
                </div>
                <div className="fs-4 fw-bold text-light my-1">
                  ⏰ {slot.start_time.slice(0, 5)}
                </div>
                <div className="small text-light opacity-75 text-truncate">
                  📍 {slot.auditorium_name} {isSelected && " ✓ (Selected)"}
                </div>
                <div className="small text-info fw-bold mt-2">
                  💶 €{Number(slot.price || 0).toFixed(2)}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
