/**
 * @file MasterScheduleHeader.jsx
 * @description Page heading, cinema banner and refresh button.
 */

import React from "react";

export default function MasterScheduleHeader({ onRefresh, loading }) {
  return (
    <>
      {/* Main page heading and refresh action. */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <h4 className="fw-bold mb-0" style={{ color: "#ffc700" }}>
          <i className="bi bi-camera-reels me-2"></i>
          MASTER SCHEDULER
        </h4>

        <button
          type="button"
          className="ms-refresh"
          onClick={onRefresh}
          disabled={loading}
        >
          <i className="bi bi-arrow-clockwise me-2"></i>
          Refresh Schedule
        </button>
      </div>

      {/* Decorative cinema banner. */}
      <section className="ms-banner">
        <div className="ms-kicker">Your cinema at a glance</div>

        <h2>Master Cinema Schedule</h2>

        <p>
          One complete view of public showtimes and private corporate
          screenings.
        </p>
      </section>
    </>
  );
}
