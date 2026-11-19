/**
 * @file AdminMasterScheduler.jsx
 * @description Admin Master Cinema Schedule & Timetable dashboard.
 */

import React, { useEffect, useState } from "react";
import AdminNavigation from "./AdminNavigation";
import {
  fetchAdminMasterSchedule,
  fetchSchedulingAuditoriums,
} from "../../../services/api";

const currencyFormatter = new Intl.NumberFormat("fi-FI", {
  style: "currency",
  currency: "EUR",
});

const HOURS = Array.from({ length: 17 }, (_, i) => {
  const hour = i + 8;
  return `${String(hour).padStart(2, "0")}:00`;
});

function getDatePart(value) {
  if (!value) return "";

  const d = new Date(value);

  if (isNaN(d.getTime())) {
    return String(value).slice(0, 10);
  }

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getTimeHour(value) {
  if (!value) return "08:00";
  return String(value).slice(0, 5);
}

function timeToMinutes(timeStr) {
  if (!timeStr) return 480;

  const [h, m] = String(timeStr).slice(0, 5).split(":").map(Number);

  return (h || 0) * 60 + (m || 0);
}

export default function AdminMasterScheduler() {
  const [dateRange, setDateRange] = useState(null);
  const [publicShowtimes, setPublicShowtimes] = useState([]);
  const [privateScreenings, setPrivateScreenings] = useState([]);
  const [systemAuditoriums, setSystemAuditoriums] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedDate, setSelectedDate] = useState("");
  const [showAllDates, setShowAllDates] = useState(false);

  // Load master schedule data
  async function loadMasterData() {
    setLoading(true);
    setError("");

    try {
      const [scheduleData, audData] = await Promise.all([
        fetchAdminMasterSchedule(),
        fetchSchedulingAuditoriums().catch(() => ({
          auditoriums: [],
        })),
      ]);

      setDateRange(scheduleData.dateRange || null);
      setPublicShowtimes(scheduleData.publicShowtimes || []);
      setPrivateScreenings(scheduleData.privateScreenings || []);

      const auds = audData.auditoriums || audData || [];
      setSystemAuditoriums(Array.isArray(auds) ? auds : []);

      if (scheduleData.dateRange?.firstDate) {
        setSelectedDate(
          (current) => current || scheduleData.dateRange.firstDate,
        );
      }
    } catch (err) {
      console.error("Master schedule error:", err);
      setError(err.message || "Failed to load master schedule data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMasterData();
  }, []);

  // Auditorium mapping
  const auditoriumMap = {};

  systemAuditoriums.forEach((aud) => {
    const id = String(aud.id);
    const name = aud.name || aud.auditorium_name || `Auditorium ${aud.id}`;

    auditoriumMap[id] = name;
    auditoriumMap[name] = name;
  });

  function resolveAuditoriumName(audValue) {
    if (!audValue) return "Auditorium 1";

    const key = String(audValue).trim();

    if (auditoriumMap[key]) return auditoriumMap[key];

    if (/^\d+$/.test(key)) return `Auditorium ${key}`;

    return key;
  }

  const configuredAuditoriumNames =
    systemAuditoriums.length > 0
      ? systemAuditoriums.map(
          (a) => a.name || a.auditorium_name || `Auditorium ${a.id}`,
        )
      : ["Auditorium 1", "Auditorium 2", "Auditorium 3", "Auditorium 4"];

  // Normalize public and private events
  const allEvents = [
    ...publicShowtimes.map((item) => {
      const startMin = timeToMinutes(item.start_time);
      const runtime = Number(item.runtime_minutes) || 120;
      const endMin = startMin + runtime;

      return {
        type: "public",
        id: `pub-${item.id}`,
        title: item.movie_title,
        date: getDatePart(item.show_date),
        startTime: getTimeHour(item.start_time),
        endTime: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(
          endMin % 60,
        ).padStart(2, "0")}`,
        startMin,
        endMin,
        auditorium: resolveAuditoriumName(
          item.auditorium_name || item.auditorium_id,
        ),
        price: item.price,
      };
    }),

    ...privateScreenings.map((item) => {
      const startMin = timeToMinutes(item.preferred_start_time);
      const endMin = startMin + 120;

      return {
        type: "private",
        id: `priv-${item.id}`,
        title: `Private: ${item.requested_movie_title} (${item.company_name})`,
        date: getDatePart(item.preferred_date),
        startTime: getTimeHour(item.preferred_start_time),
        endTime: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(
          endMin % 60,
        ).padStart(2, "0")}`,
        startMin,
        endMin,
        auditorium: resolveAuditoriumName(
          item.auditorium_name || item.auditorium_id,
        ),
        guests: item.guest_count,
      };
    }),
  ];

  const auditoriums = Array.from(
    new Set([
      ...configuredAuditoriumNames,
      ...allEvents.map((ev) => ev.auditorium),
    ]),
  )
    .filter(Boolean)
    .sort();

  // Date filtering and statistics
  const activeDates = showAllDates
    ? Array.from(new Set(allEvents.map((ev) => ev.date)))
        .filter(Boolean)
        .sort()
    : [selectedDate];

  const publicCount = publicShowtimes.length;
  const privateCount = privateScreenings.length;
  const totalEvents = publicCount + privateCount;

  return (
    <div className="admin-page">
      <AdminNavigation />

      <main className="admin-page-content">
        <div className="master-scheduler">
          <style>
            {`
            .master-scheduler {
              min-height: 100vh;
              padding: 0 20px 50px;
              background: #121212;
              color: #fff;
              font-family: Arial, sans-serif;
            }

            .master-scheduler * {
              box-sizing: border-box;
            }

            /* Cinema curtain banner */
            .master-scheduler .ms-banner {
              position: relative;
              overflow: hidden;
              margin: 24px 0 30px;
              padding: 38px 24px;
              text-align: center;
              background-color: #610000;
              background-image:
                repeating-linear-gradient(
                  90deg,
                  rgba(0,0,0,.25) 0px,
                  rgba(0,0,0,.25) 30px,
                  transparent 30px,
                  transparent 60px
                ),
                linear-gradient(to bottom, #8b0000, #400000);
              border-top: 3px solid #ffc700;
              border-bottom: 5px solid #ffc700;
              box-shadow: inset 0 10px 15px rgba(0,0,0,.6);
            }

            .master-scheduler .ms-banner h2 {
              color: #ffc700;
              font-size: clamp(1.7rem, 4vw, 2.5rem);
              font-weight: 900;
              letter-spacing: 1px;
              margin: 0 0 10px;
              text-transform: uppercase;
            }

            .master-scheduler .ms-banner p {
              color: #fff;
              margin: 0;
              opacity: .9;
            }

            .master-scheduler .ms-kicker {
              color: #ffc700;
              font-size: .78rem;
              font-weight: 800;
              letter-spacing: 3px;
              text-transform: uppercase;
              margin-bottom: 8px;
            }

            /* Refresh button */
            .master-scheduler .ms-refresh {
              background: #ffc700;
              color: #111;
              border: 1px solid #ffc700;
              border-radius: 4px;
              padding: 10px 18px;
              font-weight: 800;
              transition: .2s;
            }

            .master-scheduler .ms-refresh:hover {
              background: #ffde61;
              border-color: #ffde61;
              transform: translateY(-1px);
            }

            .master-scheduler .ms-panel {
              background: #1a1a1a;
              color: #fff;
              border: 1px solid #383838;
              border-radius: 6px;
              box-shadow: 0 5px 18px rgba(0,0,0,.4);
            }

            /* Statistics */
            .master-scheduler .ms-stat {
              position: relative;
              overflow: hidden;
              min-height: 135px;
              padding: 22px;
              border-left: 5px solid #ffc700;
            }

            .master-scheduler .ms-stat.public {
              border-left-color: #ffc700;
            }

            .master-scheduler .ms-stat.private {
              border-left-color: #8b0000;
            }

            .master-scheduler .ms-stat.total {
              border-left-color: #fff;
            }

            .master-scheduler .ms-stat-label {
              color: #bdbdbd;
              font-size: .78rem;
              font-weight: 800;
              letter-spacing: 1px;
            }

            .master-scheduler .ms-stat-number {
              color: #ffc700;
              font-size: 2.2rem;
              font-weight: 900;
              line-height: 1.2;
              margin: 8px 0 5px;
            }

            .master-scheduler .ms-stat-description {
              color: #aaa;
              font-size: .85rem;
            }

            .master-scheduler .ms-stat-icon {
              color: #ffc700;
              font-size: 30px;
              opacity: .85;
            }

            .master-scheduler .ms-section-title {
              color: #ffc700;
              font-size: 1.15rem;
              font-weight: 800;
              margin: 0;
            }

            .master-scheduler .ms-muted {
              color: #aaa !important;
            }

            /* Date controls */
            .master-scheduler .ms-control-label {
              color: #ffc700;
              font-weight: 700;
              margin-bottom: 8px;
            }

            .master-scheduler .form-control {
              background-color: #121212;
              border: 1px solid #555;
              color: #fff;
              border-radius: 4px;
              color-scheme: dark;
            }

            .master-scheduler .form-control:focus {
              background-color: #121212;
              color: #fff;
              border-color: #ffc700;
              box-shadow: 0 0 0 .2rem rgba(255,199,0,.2);
            }

            .master-scheduler .form-control:disabled {
              background-color: #252525;
              color: #888;
            }

            .master-scheduler .ms-switch-box {
              min-height: 65px;
              padding: 12px 15px;
              background: #121212;
              border: 1px solid #484848;
              border-radius: 4px;
            }

            .master-scheduler .form-check-input {
              background-color: #444;
              border-color: #777;
              cursor: pointer;
            }

            .master-scheduler .form-check-input:checked {
              background-color: #8b0000;
              border-color: #ffc700;
            }

            .master-scheduler .form-check-input:focus {
              box-shadow: 0 0 0 .2rem rgba(255,199,0,.2);
            }

            .master-scheduler .form-check-label {
              color: #fff;
              cursor: pointer;
            }

            /* Legend */
            .master-scheduler .ms-legend {
              display: inline-flex;
              align-items: center;
              gap: 7px;
              padding: 7px 12px;
              border-radius: 4px;
              background: #121212;
              border: 1px solid #444;
              color: #eee;
              font-size: .82rem;
              font-weight: 700;
            }

            .master-scheduler .ms-legend-dot {
              width: 9px;
              height: 9px;
              display: inline-block;
              border-radius: 50%;
            }

            .master-scheduler .ms-legend-dot.public {
              background: #ffc700;
            }

            .master-scheduler .ms-legend-dot.private {
              background: #b00000;
            }

            /* Date header */
            .master-scheduler .ms-date-header {
              padding: 18px 20px;
              background: #0b0b0b;
              border-bottom: 3px solid #ffc700;
            }

            .master-scheduler .ms-date-header h5 {
              color: #ffc700;
              font-weight: 900;
              margin: 0 0 5px;
            }

            .master-scheduler .ms-event-count {
              color: #ffc700;
              background: #29220a;
              border: 1px solid #806400;
              border-radius: 4px;
              padding: 7px 12px;
              font-size: .8rem;
              font-weight: 800;
            }

            /* Timetable */
            .master-scheduler .ms-table-wrap {
              max-height: 70vh;
              overflow: auto;
              background: #121212;
            }

            .master-scheduler .ms-table {
              min-width: 750px;
              width: 100%;
              table-layout: fixed;
              border-collapse: collapse;
              margin: 0;
              color: #fff;
              border-color: #393939;
            }

            .master-scheduler .ms-table th {
              position: sticky;
              top: 0;
              z-index: 5;
              padding: 15px 8px;
              background: #0b0b0b;
              color: #ffc700;
              border: 1px solid #555;
              border-bottom: 2px solid #ffc700;
              font-size: .82rem;
              font-weight: 900;
              letter-spacing: .5px;
              text-align: center;
            }

            .master-scheduler .ms-table th:first-child {
              width: 90px;
            }

            .master-scheduler .ms-table td {
              height: 78px;
              padding: 7px;
              vertical-align: top;
              background: #171717;
              border: 1px solid #393939;
            }

            .master-scheduler .ms-table td.ms-time {
              width: 90px;
              vertical-align: middle;
              text-align: center;
              color: #ffc700;
              background: #0b0b0b;
              font-size: .85rem;
              font-weight: 800;
            }

            .master-scheduler .ms-table td.ms-empty {
              background: #171717;
            }

            /* Event cards */
            .master-scheduler .ms-event {
              padding: 9px;
              margin-bottom: 7px;
              text-align: left;
              border-radius: 4px;
              overflow-wrap: anywhere;
              border: 1px solid #555;
              border-left: 5px solid;
            }

            .master-scheduler .ms-event.public {
              background: linear-gradient(135deg, #3b3000, #211c0c);
              border-color: #806400;
              border-left: 5px solid #ffc700;
            }

            .master-scheduler .ms-event.public .ms-event-type {
              color: #ffc700;
            }

            .master-scheduler .ms-event.private {
              background: linear-gradient(135deg, #350000, #1c1010);
              border-color: #750000;
              border-left: 5px solid #c00000;
            }

            .master-scheduler .ms-event.private .ms-event-type {
              color: #ff7777;
            }

            .master-scheduler .ms-event-title {
              color: #fff;
              font-size: .82rem;
              font-weight: 800;
              line-height: 1.35;
            }

            .master-scheduler .ms-event-details {
              color: #ccc;
              font-size: .73rem;
              margin-top: 6px;
            }

            .master-scheduler .ms-event-type {
              font-size: .7rem;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: .5px;
              margin-top: 7px;
            }

            /* Footer */
            .master-scheduler .ms-footer {
              padding: 13px 18px;
              color: #bbb;
              background: #0b0b0b;
              border-top: 1px solid #444;
              font-size: .8rem;
            }

            .master-scheduler .ms-empty-state {
              padding: 50px 20px;
              text-align: center;
              color: #bbb;
            }

            .master-scheduler .ms-empty-state i {
              color: #ffc700;
              font-size: 42px;
            }

            .master-scheduler .ms-empty-state h5 {
              color: #ffc700;
              font-weight: 800;
              margin-top: 15px;
            }

            .master-scheduler .ms-error {
              padding: 14px 18px;
              color: #ffaaaa;
              background: #350000;
              border: 1px solid #8b0000;
              border-radius: 4px;
            }

            .master-scheduler .ms-loading {
              padding: 55px 20px;
              text-align: center;
              color: #ccc;
            }

            .master-scheduler .ms-spinner {
              width: 42px;
              height: 42px;
              border: 4px solid #444;
              border-top-color: #ffc700;
              border-radius: 50%;
              animation: ms-spin .8s linear infinite;
              margin: 0 auto 18px;
            }

            @keyframes ms-spin {
              to { transform: rotate(360deg); }
            }

            @media (max-width: 640px) {
              .master-scheduler {
                padding: 0 10px 35px;
              }

              .master-scheduler .ms-banner {
                padding: 30px 15px;
                margin-top: 18px;
              }

              .master-scheduler .ms-stat {
                min-height: 115px;
              }

              .master-scheduler .ms-date-header {
                padding: 14px;
              }
            }

            /* Timetable - LIGHT GRAY CALENDAR */
/* Medium-gray calendar */
.master-scheduler .ms-table-wrap {
  background: #999999;
}

.master-scheduler .ms-table {
  color: #222;
  border-color: #777;
}

.master-scheduler .ms-table th {
  background: #777777;
  color: #fff;
  border-color: #666;
  border-bottom: 2px solid #ffc700;
}

.master-scheduler .ms-table td {
  background: #a3a3a3;
  border: 1px solid #777;
}

.master-scheduler .ms-table td.ms-time {
  background: #858585;
  color: #222;
}

.master-scheduler .ms-table td.ms-empty {
  background: #a3a3a3;
}

/* Event cards: slightly lighter than calendar cells */
.master-scheduler .ms-event,
.master-scheduler .ms-event.public,
.master-scheduler .ms-event.private {
  background: #b0b0b0 !important;
  color: #222 !important;
}

.master-scheduler .ms-event-title {
  color: #222 !important;
}

.master-scheduler .ms-event-details {
  color: #333 !important;
}

            
          `}
          </style>

          {/* Page heading and refresh button */}
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
            <h4 className="fw-bold mb-0" style={{ color: "#ffc700" }}>
              <i className="bi bi-camera-reels me-2"></i>
              MASTER SCHEDULER
            </h4>

            <button
              type="button"
              className="ms-refresh"
              onClick={loadMasterData}
              disabled={loading}
            >
              <i className="bi bi-arrow-clockwise me-2"></i>
              Refresh Schedule
            </button>
          </div>

          {/* Theater curtain banner */}
          <section className="ms-banner">
            <div className="ms-kicker">Your cinema at a glance</div>
            <h2>Master Cinema Schedule</h2>
            <p>
              One complete view of public showtimes and private corporate
              screenings.
            </p>
          </section>

          {error && (
            <div className="ms-error mb-4" role="alert">
              <i className="bi bi-exclamation-triangle-fill me-2"></i>
              {error}
            </div>
          )}

          {/* Loading */}
          {loading ? (
            <div className="ms-panel ms-loading">
              <div className="ms-spinner"></div>
              <h5 style={{ color: "#ffc700", fontWeight: 800 }}>
                Loading cinema timetable...
              </h5>
              <p className="ms-muted mb-0">
                Please wait while the schedule is retrieved.
              </p>
            </div>
          ) : (
            <>
              {/* Statistics */}
              <div className="row g-3 mb-4">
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

                <div className="col-12 col-md-4">
                  <div className="ms-panel ms-stat total h-100">
                    <div className="d-flex justify-content-between align-items-start">
                      <div>
                        <div className="ms-stat-label">TOTAL EVENTS</div>
                        <div className="ms-stat-number">{totalEvents}</div>
                        <div className="ms-stat-description">
                          Across {auditoriums.length} auditoriums
                        </div>
                      </div>
                      <i className="bi bi-calendar-week ms-stat-icon"></i>
                    </div>
                  </div>
                </div>
              </div>

              {/* Schedule controls */}
              <div className="ms-panel p-3 p-lg-4 mb-4">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                  <div>
                    <h5 className="ms-section-title">
                      <i className="bi bi-calendar3 me-2"></i>
                      Schedule Overview
                    </h5>
                    <small className="ms-muted">
                      Select a date or display all scheduled dates.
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
                      min={dateRange?.firstDate}
                      max={dateRange?.lastDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                    />
                  </div>

                  <div className="col-12 col-md-7">
                    <div className="ms-switch-box d-flex align-items-center gap-3">
                      <input
                        className="form-check-input ms-0 mt-0"
                        type="checkbox"
                        role="switch"
                        id="showAllToggle"
                        checked={showAllDates}
                        onChange={(e) => setShowAllDates(e.target.checked)}
                        style={{
                          width: "42px",
                          height: "22px",
                          flexShrink: 0,
                        }}
                      />

                      <label
                        className="form-check-label fw-bold"
                        htmlFor="showAllToggle"
                      >
                        View all scheduled dates
                        <span className="d-block ms-muted small fw-normal">
                          Display every date containing scheduled events
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Timetable */}
              {activeDates.length === 0 || !activeDates[0] ? (
                <div className="ms-panel ms-empty-state">
                  <i className="bi bi-calendar-x"></i>
                  <h5>No scheduled events</h5>
                  <p className="mb-0">
                    There are no events available for the selected date.
                  </p>
                </div>
              ) : (
                activeDates.map((dateStr) => {
                  const dateEvents = allEvents.filter(
                    (ev) => ev.date === dateStr,
                  );

                  return (
                    <div
                      key={dateStr}
                      className="ms-panel mb-4 overflow-hidden"
                    >
                      {/* Date heading */}
                      <div className="ms-date-header d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div>
                          <h5>
                            <i className="bi bi-calendar-event me-2"></i>
                            {dateStr}
                          </h5>
                          <small className="ms-muted">
                            Daily cinema timetable
                          </small>
                        </div>

                        <span className="ms-event-count">
                          {dateEvents.length}{" "}
                          {dateEvents.length === 1 ? "EVENT" : "EVENTS"}
                        </span>
                      </div>

                      {/* Timeline table */}
                      <div className="ms-table-wrap">
                        <table className="table ms-table text-center align-middle">
                          <thead>
                            <tr>
                              <th>TIME</th>

                              {auditoriums.map((aud) => (
                                <th key={aud}>
                                  <i className="bi bi-display me-2"></i>
                                  {aud}
                                </th>
                              ))}
                            </tr>
                          </thead>

                          <tbody>
                            {HOURS.map((hourSlot, hourIdx) => {
                              const slotHourMin = (hourIdx + 8) * 60;
                              const slotNextMin = slotHourMin + 60;

                              return (
                                <tr key={hourSlot}>
                                  <td className="ms-time">{hourSlot}</td>

                                  {auditoriums.map((aud) => {
                                    const slotEvents = dateEvents.filter(
                                      (ev) => {
                                        if (ev.auditorium !== aud) return false;

                                        return (
                                          ev.startMin < slotNextMin &&
                                          ev.endMin > slotHourMin
                                        );
                                      },
                                    );

                                    return (
                                      <td
                                        key={aud}
                                        className={
                                          slotEvents.length ? "" : "ms-empty"
                                        }
                                      >
                                        {slotEvents.map((ev) => (
                                          <div
                                            key={ev.id}
                                            className={`ms-event ${ev.type}`}
                                            title={`${ev.title} (${ev.startTime} - ${ev.endTime})`}
                                          >
                                            <div className="ms-event-title">
                                              {ev.title}
                                            </div>

                                            <div className="ms-event-details">
                                              <i className="bi bi-clock me-1"></i>
                                              {ev.startTime}–{ev.endTime}
                                            </div>

                                            <div className="ms-event-type">
                                              {ev.type === "public" ? (
                                                <>
                                                  <i className="bi bi-ticket-perforated me-1"></i>
                                                  {ev.price !== null &&
                                                  ev.price !== undefined
                                                    ? currencyFormatter.format(
                                                        Number(ev.price),
                                                      )
                                                    : "Public screening"}
                                                </>
                                              ) : (
                                                <>
                                                  <i className="bi bi-people me-1"></i>
                                                  Private · {ev.guests} guests
                                                </>
                                              )}
                                            </div>
                                          </div>
                                        ))}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Timetable footer */}
                      <div className="ms-footer">
                        <i className="bi bi-info-circle me-2"></i>
                        <span style={{ color: "#ffc700", fontWeight: 700 }}>
                          Gold
                        </span>{" "}
                        indicates public showtimes.{" "}
                        <span style={{ color: "#ff7777", fontWeight: 700 }}>
                          Red
                        </span>{" "}
                        indicates approved private screenings.
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
