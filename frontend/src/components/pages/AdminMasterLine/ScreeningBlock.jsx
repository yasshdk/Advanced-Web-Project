/**
 * @file ScreeningBlock.jsx
 * @description Displays an individual public or private screening.
 */

import React from "react";
import { minutesToTime } from "./masterTimelineHelpers";

const currencyFormatter = new Intl.NumberFormat("fi-FI", {
  style: "currency",
  currency: "EUR",
});

export default function ScreeningBlock({ event, position }) {
  // Do not render the card if it has no visible position.
  if (!position) return null;

  // A screening can extend past midnight, so calculate its displayed
  // finishing time using its original start time and duration.
  const endTime = minutesToTime(event.startMin + event.durationMinutes);

  return (
    <div
      className={`ms-event ${event.type}`}
      style={{
        left: `${position.left}px`,
        width: `${position.width}px`,
      }}
      title={`${event.title} (${event.startTime} - ${endTime})`}
    >
      {/* Movie title or private screening description. */}
      <div className="ms-event-title">{event.title}</div>

      {/* Screening start and finish times. */}
      <div className="ms-event-details">
        <i className="bi bi-clock me-1"></i>
        {event.startTime} – {endTime}
      </div>

      {/* Different information for public and private screenings. */}
      <div className="ms-event-type">
        {event.type === "public" ? (
          <>
            <i className="bi bi-ticket-perforated me-1"></i>

            {event.price !== null && event.price !== undefined
              ? currencyFormatter.format(Number(event.price))
              : "Public screening"}
          </>
        ) : (
          <>
            <i className="bi bi-people me-1"></i>
            Private · {event.guests ?? 0} guests
          </>
        )}
      </div>
    </div>
  );
}
