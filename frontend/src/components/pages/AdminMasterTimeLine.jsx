/**
 * @file AdminMasterScheduler.jsx
 * @description Admin Master Cinema Schedule & Timetable dashboard component.
 * Provides a 24-hour, multi-auditorium timeline grid spanning a 30-day window,
 * dynamically unifying standard public showtimes (blue) and approved corporate
 * private screening requests (red). Features an optimized "in-between" wide layout
 * with comfortable side margins.
 */

import React, { useEffect, useState } from "react";
import AdminNavigation from "./AdminNavigation";
import {
  fetchAdminMasterSchedule,
  fetchSchedulingAuditoriums,
} from "../../../services/api";

// Formatter for standard Finnish currency display on public showtimes
const currencyFormatter = new Intl.NumberFormat("fi-FI", {
  style: "currency",
  currency: "EUR",
});

// 24-hour timetable rows starting from 08:00 AM to midnight
const HOURS = Array.from({ length: 17 }, (_, i) => {
  const hour = i + 8;
  return `${hour < 10 ? "0" : ""}${hour}:00`;
});

/**
 * Safely extracts the ISO date portion (YYYY-MM-DD) from date strings or Date objects,
 * preventing local timezone shift bugs.
 * @param {string|Date} value - Raw date input
 * @returns {string} Formatted date string
 */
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

/**
 * Extracts HH:MM time format from raw time stamps.
 * @param {string} value - Raw time string
 * @returns {string} Short time string
 */
function getTimeHour(value) {
  if (!value) return "08:00";
  return String(value).slice(0, 5);
}

/**
 * Converts a time string (HH:MM) into total minutes from midnight for collision calculation.
 * @param {string} timeStr - Time string
 * @returns {number} Total minutes
 */
function timeToMinutes(timeStr) {
  if (!timeStr) return 480;
  const [h, m] = String(timeStr).slice(0, 5).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default function AdminMasterScheduler() {
  // ---------------------------------------------------------------------------
  // State Management
  // ---------------------------------------------------------------------------
  const [dateRange, setDateRange] = useState(null);
  const [publicShowtimes, setPublicShowtimes] = useState([]);
  const [privateScreenings, setPrivateScreenings] = useState([]);
  const [systemAuditoriums, setSystemAuditoriums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedDate, setSelectedDate] = useState("");
  const [showAllDates, setShowAllDates] = useState(false);

  /**
   * Loads unified master schedule data and auditorium configuration from the backend.
   */
  async function loadMasterData() {
    setLoading(true);
    setError("");
    try {
      const [scheduleData, audData] = await Promise.all([
        fetchAdminMasterSchedule(),
        fetchSchedulingAuditoriums().catch(() => ({ auditoriums: [] })),
      ]);

      setDateRange(scheduleData.dateRange || null);
      setPublicShowtimes(scheduleData.publicShowtimes || []);
      setPrivateScreenings(scheduleData.privateScreenings || []);

      const auds = audData.auditoriums || audData || [];
      setSystemAuditoriums(Array.isArray(auds) ? auds : []);

      if (scheduleData.dateRange?.firstDate) {
        setSelectedDate(scheduleData.dateRange.firstDate);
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

  // ---------------------------------------------------------------------------
  // Auditorium Normalization & Mapping
  // ---------------------------------------------------------------------------
  const auditoriumMap = {};
  systemAuditoriums.forEach((aud) => {
    const id = String(aud.id);
    const name = aud.name || aud.auditorium_name || `Auditorium ${aud.id}`;
    auditoriumMap[id] = name;
    auditoriumMap[name] = name;
  });

  /**
   * Resolves raw auditorium identifiers (IDs or names) to their official configured names.
   */
  function resolveAuditoriumName(audValue) {
    if (!audValue) return "Auditorium 1";
    const key = String(audValue).trim();
    if (auditoriumMap[key]) {
      return auditoriumMap[key];
    }
    if (/^\d+$/.test(key)) {
      return `Auditorium ${key}`;
    }
    return key;
  }

  const configuredAuditoriumNames =
    systemAuditoriums.length > 0
      ? systemAuditoriums.map(
          (a) => a.name || a.auditorium_name || `Auditorium ${a.id}`,
        )
      : ["Auditorium 1", "Auditorium 2", "Auditorium 3", "Auditorium 4"];

  // ---------------------------------------------------------------------------
  // Event Normalization (Public Showtimes & Private Screenings)
  // ---------------------------------------------------------------------------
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
        endTime: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`,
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
      const endMin = startMin + 120; // Default 2-hour duration for private events

      return {
        type: "private",
        id: `priv-${item.id}`,
        title: `Private: ${item.requested_movie_title} (${item.company_name})`,
        date: getDatePart(item.preferred_date),
        startTime: getTimeHour(item.preferred_start_time),
        endTime: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`,
        startMin,
        endMin,
        auditorium: resolveAuditoriumName(
          item.auditorium_name || item.auditorium_id,
        ),
        guests: item.guest_count,
      };
    }),
  ];

  // Ensure all configured columns and active event columns are present without dropping out
  const auditoriums = Array.from(
    new Set([
      ...configuredAuditoriumNames,
      ...allEvents.map((ev) => ev.auditorium),
    ]),
  )
    .filter(Boolean)
    .sort();

  // Determine date filtering mode (single selected date vs sequential monthly view)
  const activeDates = showAllDates
    ? Array.from(new Set(allEvents.map((ev) => ev.date))).sort()
    : [selectedDate];

  if (loading) {
    return (
      <div
        className="page-container"
        style={{ maxWidth: "1400px", width: "95%", margin: "0 auto" }}
      >
        <h1 className="page-title admin-title">
          Master Cinema Schedule & Timetable
        </h1>
        <AdminNavigation />
        <div className="state-message">
          Loading master schedule timetable...
        </div>
      </div>
    );
  }

  return (
    <div
      className="page-container"
      style={{ maxWidth: "1400px", width: "95%", margin: "0 auto" }}
    >
      <h1 className="page-title admin-title">
        Master Cinema Schedule & Timetable
      </h1>

      <p className="page-subtitle">
        Scrollable 24-hour timeline grid showing public showtimes and approved
        private corporate bookings.
      </p>

      <AdminNavigation />

      {error && (
        <div className="state-message error" role="alert">
          {error}
        </div>
      )}

      {/* Control Bar: Date Picker & Sequential Multi-Date Toggle */}
      <div
        className="card-panel"
        style={{ marginBottom: "24px", width: "100%" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "16px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <label
              htmlFor="master-date-picker"
              style={{ fontWeight: "bold", marginBottom: 0 }}
            >
              Calendar Date:
            </label>
            <input
              id="master-date-picker"
              type="date"
              className="form-control"
              style={{ width: "auto" }}
              value={selectedDate}
              disabled={showAllDates}
              min={dateRange?.firstDate}
              max={dateRange?.lastDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div
            className="form-check form-switch"
            style={{ display: "flex", alignItems: "center", gap: "8px" }}
          >
            <input
              className="form-check-input"
              type="checkbox"
              id="showAllToggle"
              checked={showAllDates}
              onChange={(e) => setShowAllDates(e.target.checked)}
            />
            <label
              className="form-check-label"
              htmlFor="showAllToggle"
              style={{ fontWeight: "bold", cursor: "pointer" }}
            >
              View All Scheduled Dates Sequentially ({allEvents.length} total
              events)
            </label>
          </div>
        </div>
      </div>

      {/* Timetable Grids Rendered Day-by-Day with a spacious, centered max-width */}
      {activeDates.length === 0 || !activeDates[0] ? (
        <div
          className="card-panel"
          style={{ textAlign: "center", padding: "40px", width: "100%" }}
        >
          No scheduled events found for this date.
        </div>
      ) : (
        activeDates.map((dateStr) => {
          const dateEvents = allEvents.filter((ev) => ev.date === dateStr);

          return (
            <div
              key={dateStr}
              className="card-panel"
              style={{
                marginBottom: "24px",
                padding: 0,
                overflow: "hidden",
                width: "100%",
              }}
            >
              {/* Date Header Banner */}
              <div
                style={{
                  background: "#6c757d",
                  color: "white",
                  padding: "12px 20px",
                  fontWeight: "bold",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span>📅 Date: {dateStr}</span>
                <span
                  className="badge bg-light text-dark"
                  style={{
                    padding: "6px 12px",
                    borderRadius: "4px",
                    background: "#f8f9fa",
                    color: "#212529",
                  }}
                >
                  {dateEvents.length}{" "}
                  {dateEvents.length === 1 ? "event" : "events"} scheduled
                </span>
              </div>

              {/* Responsive Scrollable Timeline Table */}
              <div
                className="table-responsive"
                style={{ maxHeight: "65vh", overflowY: "auto", width: "100%" }}
              >
                <table
                  className="table table-bordered text-center align-middle mb-0"
                  style={{ width: "100%", tableLayout: "fixed", margin: 0 }}
                >
                  <thead
                    className="table-dark sticky-top"
                    style={{ position: "sticky", top: 0, zIndex: 1000 }}
                  >
                    <tr>
                      <th
                        style={{
                          width: "90px",
                          background: "#212529",
                          color: "white",
                        }}
                      >
                        Time
                      </th>
                      {auditoriums.map((aud) => (
                        <th
                          key={aud}
                          className="text-capitalize"
                          style={{ background: "#212529", color: "white" }}
                        >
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
                          <td
                            style={{
                              fontWeight: "bold",
                              background: "#f8f9fa",
                              color: "#6c757d",
                              width: "90px",
                            }}
                          >
                            {hourSlot}
                          </td>
                          {auditoriums.map((aud) => {
                            const slotEvents = dateEvents.filter((ev) => {
                              if (ev.auditorium !== aud) return false;
                              return (
                                ev.startMin < slotNextMin &&
                                ev.endMin > slotHourMin
                              );
                            });

                            return (
                              <td
                                key={aud}
                                style={{
                                  position: "relative",
                                  padding: "8px",
                                  height: "70px",
                                  verticalAlign: "top",
                                  overflow: "hidden",
                                }}
                              >
                                {slotEvents.map((ev) => (
                                  <div
                                    key={ev.id}
                                    style={{
                                      padding: "8px",
                                      borderRadius: "6px",
                                      color: "white",
                                      textAlign: "left",
                                      marginBottom: "4px",
                                      backgroundColor:
                                        ev.type === "public"
                                          ? "#0d6efd"
                                          : "#dc3545", // Blue for public, Red for private
                                      fontSize: "0.85rem",
                                      cursor: "pointer",
                                      boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                                      overflow: "hidden",
                                    }}
                                    title={`${ev.title} (${ev.startTime} - ${ev.endTime})`}
                                  >
                                    <div
                                      style={{
                                        fontWeight: "bold",
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      }}
                                    >
                                      {ev.title}
                                    </div>
                                    <div
                                      style={{
                                        fontSize: "0.75rem",
                                        opacity: 0.85,
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      }}
                                    >
                                      {ev.startTime}–{ev.endTime}{" "}
                                      {ev.price
                                        ? `• ${currencyFormatter.format(Number(ev.price))}`
                                        : `• Private (${ev.guests} guests)`}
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
            </div>
          );
        })
      )}
    </div>
  );
}
