/**
 * @file AuditoriumRow.jsx
 * @description Displays one auditorium and all its screening blocks.
 */

import React from "react";
import ScreeningBlock from "./ScreeningBlock";

export default function AuditoriumRow({
  auditorium,
  events,
  getPosition,
  timelineWidth,
  showCurrentTime,
  currentTimeLabel,
}) {
  return (
    <div className="ms-auditorium-row">
      {/* Sticky auditorium name column. */}
      <div className="ms-auditorium-name">
        <i className="bi bi-display me-2"></i>
        {auditorium}
      </div>

      {/* Horizontal track containing the auditorium's screenings. */}
      <div
        className="ms-auditorium-track"
        style={{
          width: `${timelineWidth}px`,
        }}
      >
        {/* Red marker indicates the current time on today's timeline. */}
        {showCurrentTime && (
          <div className="ms-current-time" style={{ left: "0px" }}>
            <span className="ms-current-time-label">{currentTimeLabel}</span>
          </div>
        )}

        {/* Render each screening at its calculated horizontal position. */}
        {events.map((event) => (
          <ScreeningBlock
            key={event.id}
            event={event}
            position={getPosition(event)}
          />
        ))}
      </div>
    </div>
  );
}
