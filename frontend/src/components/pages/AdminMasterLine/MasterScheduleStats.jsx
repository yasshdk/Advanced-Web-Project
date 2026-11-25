/**
 * @file MasterScheduleStats.jsx
 * @description Displays public, private and total screening statistics.
 */

import React from "react";

export default function MasterScheduleStats({
  publicCount,
  privateCount,
  totalEvents,
  auditoriumCount,
}) {
  return (
    <div className="row g-3 mb-4">
      {/* Public screening count. */}
      <div className="col-12 col-md-4">
        <div className="ms-panel ms-stat public h-100">
          <div className="d-flex justify-content-between align-items-start">
            <div>
              <div className="ms-stat-label">PUBLIC SHOWTIMES</div>

              <div className="ms-stat-number">{publicCount}</div>

              <div className="ms-stat-description">
                Scheduled movie screenings
              </div>
            </div>

            <i className="bi bi-film ms-stat-icon"></i>
          </div>
        </div>
      </div>

      {/* Private screening count. */}
      <div className="col-12 col-md-4">
        <div className="ms-panel ms-stat private h-100">
          <div className="d-flex justify-content-between align-items-start">
            <div>
              <div className="ms-stat-label">PRIVATE SCREENINGS</div>

              <div className="ms-stat-number">{privateCount}</div>

              <div className="ms-stat-description">
                Approved corporate bookings
              </div>
            </div>

            <i className="bi bi-building ms-stat-icon"></i>
          </div>
        </div>
      </div>

      {/* Total number of events. */}
      <div className="col-12 col-md-4">
        <div className="ms-panel ms-stat total h-100">
          <div className="d-flex justify-content-between align-items-start">
            <div>
              <div className="ms-stat-label">TOTAL EVENTS</div>

              <div className="ms-stat-number">{totalEvents}</div>

              <div className="ms-stat-description">
                Across {auditoriumCount} auditoriums
              </div>
            </div>

            <i className="bi bi-calendar-week ms-stat-icon"></i>
          </div>
        </div>
      </div>
    </div>
  );
}
