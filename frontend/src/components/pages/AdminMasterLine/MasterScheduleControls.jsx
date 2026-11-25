/**
 * @file MasterScheduleControls.jsx
 * @description Date selection and timetable display controls.
 */

import React from "react";

export default function MasterScheduleControls({
  selectedDate,
  setSelectedDate,
  showAllDates,
  setShowAllDates,
  minDate,
  maxDate,
}) {
  return (
    <div className="ms-panel p-3 p-lg-4 mb-4">
      {/* Section heading and screening legend. */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h5 className="ms-section-title">
            <i className="bi bi-calendar3 me-2"></i>
            Schedule Overview
          </h5>

          <small className="ms-muted">
            Browse the next 14 days or display all scheduled dates.
          </small>
        </div>

        <div className="d-flex flex-wrap gap-2">
          <span className="ms-legend">
            <span className="ms-legend-dot public"></span>
            Public
          </span>

          <span className="ms-legend">
            <span className="ms-legend-dot private"></span>
            Private
          </span>
        </div>
      </div>

      <div className="row g-3 align-items-end">
        {/* Date picker. Selecting a date jumps the timetable to that day. */}
        <div className="col-12 col-md-5">
          <label
            htmlFor="master-date-picker"
            className="form-label ms-control-label"
          >
            <i className="bi bi-calendar-event me-2"></i>
            Calendar Date
          </label>

          <input
            id="master-date-picker"
            type="date"
            className="form-control"
            value={selectedDate}
            disabled={showAllDates}
            min={minDate || undefined}
            max={maxDate || undefined}
            onChange={(event) => setSelectedDate(event.target.value)}
          />
        </div>

        {/* Toggle between the default two-week view and all scheduled dates. */}
        <div className="col-12 col-md-7">
          <div className="ms-switch-box d-flex align-items-center gap-3">
            <input
              className="form-check-input ms-0 mt-0"
              type="checkbox"
              role="switch"
              id="showAllToggle"
              checked={showAllDates}
              onChange={(event) => setShowAllDates(event.target.checked)}
              style={{
                width: "42px",
                height: "22px",
                flexShrink: 0,
              }}
            />

            <label className="form-check-label fw-bold" htmlFor="showAllToggle">
              View all scheduled dates
              <span className="d-block ms-muted small fw-normal">
                Display every date containing scheduled events
              </span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
