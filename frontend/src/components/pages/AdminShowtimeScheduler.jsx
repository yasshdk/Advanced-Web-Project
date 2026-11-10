import React, { useEffect, useState } from "react";

import AdminNavigation from "./AdminNavigation";

import {
  fetchSchedulingMovies,
  fetchSchedulingAuditoriums,
  fetchAdminShowtimeCalendar,
  createAdminShowtime,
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

  if (loading) {
    return (
      <main className="container py-4">
        <p>Loading showtime scheduler...</p>
      </main>
    );
  }

  return (
    <main className="container py-4">
      <h1>Schedule Showtimes</h1>

      <AdminNavigation />

      <p>
        Schedule public movie screenings during the next 14 days. Corporate
        bookings are handled separately.
      </p>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="alert alert-success" role="status">
          {success}
        </div>
      )}

      {!dateRange && (
        <div className="alert alert-warning">
          The scheduling date range could not be loaded.
        </div>
      )}

      {movies.length === 0 && (
        <div className="alert alert-warning">
          There are currently no enabled movies available for scheduling. Import
          and enable a movie before creating showtimes.
        </div>
      )}

      {movies.length > 0 && dateRange && (
        <div className="row g-4">
          {/* CREATE SHOWTIME */}
          <div className="col-lg-5">
            <section className="card p-3">
              <h2 className="h4 mb-3">Create a Showtime</h2>

              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label htmlFor="scheduler-movie" className="form-label">
                    Movie
                  </label>

                  <select
                    id="scheduler-movie"
                    className="form-select"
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

                <div className="mb-3">
                  <label htmlFor="scheduler-date" className="form-label">
                    Screening date
                  </label>

                  <input
                    id="scheduler-date"
                    type="date"
                    className="form-control"
                    value={showDate}
                    min={dateRange.firstDate}
                    max={dateRange.lastDate}
                    onChange={(event) => setShowDate(event.target.value)}
                    required
                  />

                  <small className="text-muted">
                    Allowed dates: {dateRange.firstDate} to {dateRange.lastDate}
                  </small>
                </div>

                <div className="mb-3">
                  <label htmlFor="scheduler-time" className="form-label">
                    Start time
                  </label>

                  <input
                    id="scheduler-time"
                    type="time"
                    className="form-control"
                    value={startTime}
                    onChange={(event) => setStartTime(event.target.value)}
                    required
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="scheduler-auditorium" className="form-label">
                    Auditorium
                  </label>

                  <select
                    id="scheduler-auditorium"
                    className="form-select"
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
                  <div className="border rounded p-3 mb-3">
                    <h3 className="h6">Ticket price</h3>

                    <p className="mb-1">
                      Original price:{" "}
                      {currencyFormatter.format(selectedPrice.original)}
                    </p>

                    <p className="mb-1">
                      15% increase:{" "}
                      {selectedPrice.increaseEnabled ? "Enabled" : "Disabled"}
                    </p>

                    <strong>
                      Final price:{" "}
                      {currencyFormatter.format(selectedPrice.final)}
                    </strong>

                    <small className="d-block text-muted mt-2">
                      The backend calculates and saves the authoritative price.
                    </small>
                  </div>
                )}

                {selectedMovie?.runtime_minutes && (
                  <p className="text-muted">
                    Movie runtime: {selectedMovie.runtime_minutes} minutes. The
                    auditorium is reserved for an additional 15 minutes after
                    the movie.
                  </p>
                )}

                <button
                  type="submit"
                  className="btn btn-primary w-100"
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
          <div className="col-lg-7">
            <section className="card p-3">
              <h2 className="h4 mb-3">Existing Showtimes</h2>

              <div className="mb-3">
                <label htmlFor="calendar-date" className="form-label">
                  Filter by date
                </label>

                <div className="d-flex gap-2 align-items-center">
                  <button
                    type="button"
                    className={`btn ${
                      calendarDate === "all"
                        ? "btn-primary"
                        : "btn-outline-primary"
                    }`}
                    onClick={() => setCalendarDate("all")}
                  >
                    All Dates
                  </button>

                  <input
                    id="calendar-date"
                    type="date"
                    className="form-control"
                    value={calendarDate === "all" ? "" : calendarDate}
                    min={dateRange.firstDate}
                    max={dateRange.lastDate}
                    onChange={(event) =>
                      setCalendarDate(event.target.value || "all")
                    }
                  />
                </div>
              </div>

              <p className="text-muted">
                Showing {visibleShowtimes.length} of {showtimes.length}{" "}
                scheduled showtimes.
              </p>

              {visibleShowtimes.length === 0 ? (
                <p className="text-muted">
                  No showtimes have been scheduled for this period.
                </p>
              ) : (
                Object.entries(groupedShowtimes).map(
                  ([date, dateShowtimes]) => (
                    <div key={date} className="mb-4">
                      <h3 className="h5 border-bottom pb-2 mb-3">
                        {formatDateHeading(date)}
                      </h3>

                      <div className="list-group">
                        {dateShowtimes.map((showtime) => (
                          <div className="list-group-item" key={showtime.id}>
                            <div className="d-flex justify-content-between flex-wrap gap-2">
                              <strong>{showtime.movie_title}</strong>

                              <span>
                                {currencyFormatter.format(
                                  Number(showtime.price),
                                )}
                              </span>
                            </div>

                            <div className="small text-muted mt-2">
                              {showtime.auditorium_name}
                            </div>

                            <div className="small mt-1">
                              {getTimePart(showtime.start_time)}
                              {showtime.ends_at && (
                                <>
                                  {" – "}
                                  {formatEndTime(showtime.ends_at)}
                                </>
                              )}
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
  );
}
