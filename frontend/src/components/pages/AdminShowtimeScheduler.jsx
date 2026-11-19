/**
 * @file AdminShowtimeScheduler.jsx
 * @description Admin Showtime Scheduler component. Allows administrators to create public
 * movie showtimes within the allowed calendar range and view existing showtimes with date filtering.
 */

import React, { useEffect, useState } from "react";
import AdminNavigation from "./AdminNavigation";

import {
  fetchSchedulingMovies,
  fetchSchedulingAuditoriums,
  fetchAdminShowtimeCalendar,
  createAdminShowtime,
  deleteAdminShowtime,
} from "../../../services/api";

const currencyFormatter = new Intl.NumberFormat("fi-FI", {
  style: "currency",
  currency: "EUR",
});

function calculateDisplayPrice(movie) {
  if (!movie) return null;

  const originalPrice = Number(movie.original_price);

  if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
    return null;
  }

  const originalCents = Math.round(originalPrice * 100);
  const increaseEnabled = movie.price_increase_enabled === true;

  const finalCents = increaseEnabled
    ? Math.round((originalCents * 115) / 100)
    : originalCents;

  return {
    original: originalCents / 100,
    final: finalCents / 100,
    increaseEnabled,
  };
}

function getDatePart(value) {
  return String(value).slice(0, 10);
}

function getTimePart(value) {
  return String(value).slice(0, 5);
}

function formatEndTime(value) {
  if (!value) return "";

  const match = String(value).match(/(\d{2}):(\d{2})(?::\d{2})?$/);

  return match ? `${match[1]}:${match[2]}` : "";
}

function formatDateHeading(dateString) {
  const date = new Date(`${dateString}T12:00:00`);

  if (Number.isNaN(date.getTime())) {
    return dateString;
  }

  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function AdminShowtimeScheduler() {
  const [movies, setMovies] = useState([]);
  const [auditoriums, setAuditoriums] = useState([]);
  const [showtimes, setShowtimes] = useState([]);
  const [dateRange, setDateRange] = useState(null);

  const [movieId, setMovieId] = useState("");
  const [auditoriumId, setAuditoriumId] = useState("");
  const [showDate, setShowDate] = useState("");
  const [startTime, setStartTime] = useState("18:00");

  // "all" means that all scheduled dates are displayed.
  const [calendarDate, setCalendarDate] = useState("all");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadSchedulerData() {
    setLoading(true);
    setError("");

    try {
      const [movieData, auditoriumData, calendarData] = await Promise.all([
        fetchSchedulingMovies(),
        fetchSchedulingAuditoriums(),
        fetchAdminShowtimeCalendar(),
      ]);

      const loadedMovies = movieData.movies || [];
      const loadedAuditoriums = auditoriumData.auditoriums || [];

      setMovies(loadedMovies);
      setAuditoriums(loadedAuditoriums);
      setShowtimes(calendarData.showtimes || []);
      setDateRange(calendarData.dateRange || null);

      if (loadedMovies.length > 0) {
        setMovieId((current) => {
          const stillAvailable = loadedMovies.some(
            (movie) => String(movie.tmdb_id) === current,
          );

          return stillAvailable ? current : String(loadedMovies[0].tmdb_id);
        });
      } else {
        setMovieId("");
      }

      if (loadedAuditoriums.length > 0) {
        setAuditoriumId((current) => {
          const stillAvailable = loadedAuditoriums.some(
            (auditorium) => auditorium.id === current,
          );

          return stillAvailable ? current : loadedAuditoriums[0].id;
        });
      } else {
        setAuditoriumId("");
      }

      if (calendarData.dateRange?.firstDate) {
        setShowDate((current) => {
          const firstDate = calendarData.dateRange.firstDate;
          const lastDate = calendarData.dateRange.lastDate;

          if (!current || current < firstDate || current > lastDate) {
            return firstDate;
          }

          return current;
        });
      }
    } catch (err) {
      console.error("Scheduler loading error:", err);
      setError(err.message || "Failed to load scheduling information.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSchedulerData();
  }, []);

  const selectedMovie = movies.find(
    (movie) => String(movie.tmdb_id) === movieId,
  );

  const selectedPrice = calculateDisplayPrice(selectedMovie);

  // Sort all showtimes by date and start time.
  const sortedShowtimes = [...showtimes].sort((a, b) => {
    const dateComparison = getDatePart(a.show_date).localeCompare(
      getDatePart(b.show_date),
    );

    if (dateComparison !== 0) return dateComparison;

    return String(a.start_time).localeCompare(String(b.start_time));
  });

  // Show every date by default, or only the selected date.
  const visibleShowtimes =
    calendarDate === "all"
      ? sortedShowtimes
      : sortedShowtimes.filter(
          (showtime) => getDatePart(showtime.show_date) === calendarDate,
        );

  // Group visible showtimes by screening date.
  const groupedShowtimes = visibleShowtimes.reduce((groups, showtime) => {
    const date = getDatePart(showtime.show_date);

    if (!groups[date]) {
      groups[date] = [];
    }

    groups[date].push(showtime);

    return groups;
  }, {});

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!movieId || !auditoriumId || !showDate || !startTime) {
      setError("Please complete all scheduling fields.");
      return;
    }

    if (
      dateRange &&
      (showDate < dateRange.firstDate || showDate > dateRange.lastDate)
    ) {
      setError("Please choose a date within the allowed scheduling period.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await createAdminShowtime({
        movieId: Number(movieId),
        auditoriumId,
        showDate,
        startTime,
      });

      setSuccess(result.message || "Showtime created successfully.");

      // Refresh the showtime list after creation.
      await loadSchedulerData();

      // Keep the All Dates view active.
      setCalendarDate("all");
    } catch (err) {
      console.error("Showtime creation error:", err);

      if (err.status === 409) {
        setError(
          "This auditorium already has a showtime during that period. Please choose another time or auditorium.",
        );
      } else {
        setError(err.message || "Failed to create showtime.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  /**
   * Delete a scheduled showtime.
   *
   * @param {number} showtimeId - ID of the showtime to delete.
   */
  async function handleDeleteShowtime(showtimeId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this showtime? This action cannot be undone.",
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeletingId(showtimeId);

    try {
      const result = await deleteAdminShowtime(showtimeId);

      setSuccess(result.message || "Showtime deleted successfully.");

      // Refresh the calendar after deletion.
      await loadSchedulerData();
    } catch (err) {
      console.error("Showtime deletion error:", err);

      if (err.status === 409) {
        setError(
          "This showtime cannot be deleted because it has existing bookings.",
        );
      } else {
        setError(err.message || "Failed to delete showtime.");
      }
    } finally {
      setDeletingId(null);
    }
  }

  // Loading screen uses the same shared admin navigation.
  if (loading) {
    return (
      <div className="admin-page">
        <AdminNavigation />

        <main className="admin-page-content">
          <h1 className="page-title admin-title">Schedule Showtimes</h1>

          <div className="state-message">Loading showtime scheduler...</div>
        </main>
      </div>
    );
  }

  return (
    <div className="admin-page">
      {/* Shared admin heading and navigation */}
      <AdminNavigation />

      {/* Page-specific scheduler content */}
      <main className="admin-page-content">
        <h1 className="page-title admin-title">Schedule Showtimes</h1>

        <p className="page-subtitle">
          Schedule public movie screenings during the next 14 days. Corporate
          bookings are handled separately.
        </p>

        {error && (
          <div className="state-message error" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div
            className="state-message"
            role="status"
            style={{
              backgroundColor: "#d1e7dd",
              color: "#0f5132",
              borderColor: "#badbcc",
            }}
          >
            {success}
          </div>
        )}

        {!dateRange && (
          <div
            className="card-panel"
            style={{
              color: "#856404",
              backgroundColor: "#fff3cd",
              borderColor: "#ffeeba",
              marginBottom: "20px",
            }}
          >
            The scheduling date range could not be loaded.
          </div>
        )}

        {movies.length === 0 && (
          <div
            className="card-panel"
            style={{
              color: "#856404",
              backgroundColor: "#fff3cd",
              borderColor: "#ffeeba",
              marginBottom: "20px",
            }}
          >
            There are currently no enabled movies available for scheduling.
            Import and enable a movie before creating showtimes.
          </div>
        )}

        {movies.length > 0 && dateRange && (
          <div
            className="row g-4"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "24px",
              margin: 0,
            }}
          >
            {/* CREATE SHOWTIME */}
            <div style={{ flex: "1 1 350px", minWidth: "300px" }}>
              <section
                className="card-panel"
                style={{ height: "100%", marginBottom: 0 }}
              >
                <h2
                  className="h4 mb-3"
                  style={{
                    fontSize: "1.25rem",
                    fontWeight: "bold",
                    marginBottom: "16px",
                  }}
                >
                  Create a Showtime
                </h2>

                <form onSubmit={handleSubmit}>
                  <div className="mb-3" style={{ marginBottom: "16px" }}>
                    <label
                      htmlFor="scheduler-movie"
                      className="form-label"
                      style={{
                        display: "block",
                        marginBottom: "6px",
                        fontWeight: "500",
                      }}
                    >
                      Movie
                    </label>

                    <select
                      id="scheduler-movie"
                      className="form-select"
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        borderRadius: "4px",
                        border: "1px solid #ced4da",
                      }}
                      value={movieId}
                      onChange={(event) => setMovieId(event.target.value)}
                      required
                    >
                      {movies.map((movie) => (
                        <option key={movie.tmdb_id} value={movie.tmdb_id}>
                          {movie.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mb-3" style={{ marginBottom: "16px" }}>
                    <label
                      htmlFor="scheduler-date"
                      className="form-label"
                      style={{
                        display: "block",
                        marginBottom: "6px",
                        fontWeight: "500",
                      }}
                    >
                      Screening date
                    </label>

                    <input
                      id="scheduler-date"
                      type="date"
                      className="form-control"
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        borderRadius: "4px",
                        border: "1px solid #ced4da",
                      }}
                      value={showDate}
                      min={dateRange.firstDate}
                      max={dateRange.lastDate}
                      onChange={(event) => setShowDate(event.target.value)}
                      required
                    />

                    <small
                      className="text-muted"
                      style={{
                        display: "block",
                        marginTop: "4px",
                        fontSize: "0.85rem",
                        color: "#6c757d",
                      }}
                    >
                      Allowed dates: {dateRange.firstDate} to{" "}
                      {dateRange.lastDate}
                    </small>
                  </div>

                  <div className="mb-3" style={{ marginBottom: "16px" }}>
                    <label
                      htmlFor="scheduler-time"
                      className="form-label"
                      style={{
                        display: "block",
                        marginBottom: "6px",
                        fontWeight: "500",
                      }}
                    >
                      Start time
                    </label>

                    <input
                      id="scheduler-time"
                      type="time"
                      className="form-control"
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        borderRadius: "4px",
                        border: "1px solid #ced4da",
                      }}
                      value={startTime}
                      onChange={(event) => setStartTime(event.target.value)}
                      required
                    />
                  </div>

                  <div className="mb-3" style={{ marginBottom: "16px" }}>
                    <label
                      htmlFor="scheduler-auditorium"
                      className="form-label"
                      style={{
                        display: "block",
                        marginBottom: "6px",
                        fontWeight: "500",
                      }}
                    >
                      Auditorium
                    </label>

                    <select
                      id="scheduler-auditorium"
                      className="form-select"
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        borderRadius: "4px",
                        border: "1px solid #ced4da",
                      }}
                      value={auditoriumId}
                      onChange={(event) => setAuditoriumId(event.target.value)}
                      required
                    >
                      {auditoriums.map((auditorium) => (
                        <option key={auditorium.id} value={auditorium.id}>
                          {auditorium.name} ({auditorium.capacity} seats)
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedMovie && selectedPrice && (
                    <div
                      className="border rounded p-3 mb-3"
                      style={{
                        border: "1px solid #dee2e6",
                        borderRadius: "6px",
                        padding: "12px",
                        marginBottom: "16px",
                        backgroundColor: "#f8f9fa",
                      }}
                    >
                      <h3
                        className="h6"
                        style={{
                          fontSize: "1rem",
                          fontWeight: "bold",
                          marginBottom: "8px",
                        }}
                      >
                        Ticket price
                      </h3>

                      <p className="mb-1" style={{ marginBottom: "4px" }}>
                        Original price:{" "}
                        {currencyFormatter.format(selectedPrice.original)}
                      </p>

                      <p className="mb-1" style={{ marginBottom: "4px" }}>
                        15% increase:{" "}
                        {selectedPrice.increaseEnabled ? "Enabled" : "Disabled"}
                      </p>

                      <strong style={{ display: "block", marginTop: "6px" }}>
                        Final price:{" "}
                        {currencyFormatter.format(selectedPrice.final)}
                      </strong>

                      <small
                        className="d-block text-muted mt-2"
                        style={{
                          display: "block",
                          marginTop: "6px",
                          fontSize: "0.8rem",
                          color: "#6c757d",
                        }}
                      >
                        The backend calculates and saves the authoritative
                        price.
                      </small>
                    </div>
                  )}

                  {selectedMovie?.runtime_minutes && (
                    <p
                      className="text-muted"
                      style={{
                        fontSize: "0.85rem",
                        color: "#6c757d",
                        marginBottom: "16px",
                      }}
                    >
                      Movie runtime: {selectedMovie.runtime_minutes} minutes.
                      The auditorium is reserved for an additional 15 minutes
                      after the movie.
                    </p>
                  )}

                  <button
                    type="submit"
                    className="btn btn-primary w-100"
                    style={{
                      width: "100%",
                      padding: "10px",
                      backgroundColor: "#0d6efd",
                      color: "white",
                      border: "none",
                      borderRadius: "4px",
                      fontWeight: "bold",
                      cursor: "pointer",
                    }}
                    disabled={
                      submitting ||
                      !movieId ||
                      !auditoriumId ||
                      !showDate ||
                      !startTime
                    }
                  >
                    {submitting ? "Creating..." : "Create Showtime"}
                  </button>
                </form>
              </section>
            </div>

            {/* EXISTING SHOWTIMES */}
            <div style={{ flex: "1.4 1 400px", minWidth: "300px" }}>
              <section
                className="card-panel"
                style={{ height: "100%", marginBottom: 0 }}
              >
                <h2
                  className="h4 mb-3"
                  style={{
                    fontSize: "1.25rem",
                    fontWeight: "bold",
                    marginBottom: "16px",
                  }}
                >
                  Existing Showtimes
                </h2>

                <div className="mb-3" style={{ marginBottom: "16px" }}>
                  <label
                    htmlFor="calendar-date"
                    className="form-label"
                    style={{
                      display: "block",
                      marginBottom: "6px",
                      fontWeight: "500",
                    }}
                  >
                    Filter by date
                  </label>

                  <div
                    className="d-flex gap-2 align-items-center"
                    style={{
                      display: "flex",
                      gap: "10px",
                      alignItems: "center",
                    }}
                  >
                    <button
                      type="button"
                      className={`btn ${
                        calendarDate === "all"
                          ? "btn-primary"
                          : "btn-outline-primary"
                      }`}
                      style={{
                        padding: "8px 16px",
                        borderRadius: "4px",
                        fontWeight: "500",
                        cursor: "pointer",
                        backgroundColor:
                          calendarDate === "all" ? "#0d6efd" : "transparent",
                        color: calendarDate === "all" ? "white" : "#0d6efd",
                        border: "1px solid #0d6efd",
                      }}
                      onClick={() => setCalendarDate("all")}
                    >
                      All Dates
                    </button>

                    <input
                      id="calendar-date"
                      type="date"
                      className="form-control"
                      style={{
                        flex: 1,
                        padding: "8px 12px",
                        borderRadius: "4px",
                        border: "1px solid #ced4da",
                      }}
                      value={calendarDate === "all" ? "" : calendarDate}
                      min={dateRange.firstDate}
                      max={dateRange.lastDate}
                      onChange={(event) =>
                        setCalendarDate(event.target.value || "all")
                      }
                    />
                  </div>
                </div>

                <p
                  className="text-muted"
                  style={{ color: "#6c757d", marginBottom: "16px" }}
                >
                  Showing {visibleShowtimes.length} of {showtimes.length}{" "}
                  scheduled showtimes.
                </p>

                {visibleShowtimes.length === 0 ? (
                  <p className="text-muted" style={{ color: "#6c757d" }}>
                    No showtimes have been scheduled for this period.
                  </p>
                ) : (
                  Object.entries(groupedShowtimes).map(
                    ([date, dateShowtimes]) => (
                      <div
                        key={date}
                        className="mb-4"
                        style={{ marginBottom: "20px" }}
                      >
                        <h3
                          className="h5 border-bottom pb-2 mb-3"
                          style={{
                            fontSize: "1.1rem",
                            fontWeight: "bold",
                            borderBottom: "1px solid #dee2e6",
                            paddingBottom: "8px",
                            marginBottom: "12px",
                          }}
                        >
                          {formatDateHeading(date)}
                        </h3>

                        <div
                          className="list-group"
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "8px",
                          }}
                        >
                          {dateShowtimes.map((showtime) => (
                            <div
                              className="list-group-item"
                              key={showtime.id}
                              style={{
                                padding: "12px",
                                borderRadius: "6px",
                                border: "1px solid #dee2e6",
                                backgroundColor: "#fff",
                              }}
                            >
                              <div
                                className="d-flex justify-content-between flex-wrap gap-2"
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                }}
                              >
                                <strong style={{ fontSize: "0.95rem" }}>
                                  {showtime.movie_title}
                                </strong>

                                <span
                                  style={{
                                    fontWeight: "600",
                                    color: "#198754",
                                  }}
                                >
                                  {currencyFormatter.format(
                                    Number(showtime.price),
                                  )}
                                </span>
                              </div>

                              <div
                                className="small text-muted mt-2"
                                style={{
                                  fontSize: "0.85rem",
                                  color: "#6c757d",
                                  marginTop: "4px",
                                }}
                              >
                                {showtime.auditorium_name}
                              </div>

                              <div
                                className="small mt-1"
                                style={{
                                  fontSize: "0.85rem",
                                  marginTop: "4px",
                                }}
                              >
                                {getTimePart(showtime.start_time)}
                                {showtime.ends_at && (
                                  <>
                                    {" – "}
                                    {formatEndTime(showtime.ends_at)}
                                  </>
                                )}
                              </div>

                              <div
                                style={{
                                  marginTop: "12px",
                                  textAlign: "right",
                                }}
                              >
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  style={{
                                    padding: "6px 12px",
                                    backgroundColor: "#dc3545",
                                    color: "white",
                                    border: "none",
                                    borderRadius: "4px",
                                    cursor:
                                      deletingId === showtime.id
                                        ? "not-allowed"
                                        : "pointer",
                                    opacity:
                                      deletingId === showtime.id ? 0.65 : 1,
                                  }}
                                  onClick={() =>
                                    handleDeleteShowtime(showtime.id)
                                  }
                                  disabled={deletingId !== null}
                                >
                                  {deletingId === showtime.id
                                    ? "Deleting..."
                                    : "Delete Showtime"}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ),
                  )
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
