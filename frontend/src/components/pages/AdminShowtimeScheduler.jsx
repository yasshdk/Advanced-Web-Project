/**
 * Admin Showtime Scheduler
 * Allows administrators to create, view, filter and delete public showtimes.
 */

import React, { useEffect, useState } from "react";
import AdminNavigation from "./AdminNavigation";
import "./AdminShowtimeScheduler.css";
import AdminMasterScheduler from "./AdminMasterTimeLine";

// Import the separate reusable pagination component.
import Pagination from "../Pagination";

// Import the existing helper functions for prices, dates and times.
import {
  calculateDisplayPrice,
  getDatePart,
  getTimePart,
  formatEndTime,
  formatDateHeading,
} from "./helpers/showtimeHelpers";

// Import the existing API functions. These are unchanged.
import {
  fetchSchedulingMovies,
  fetchSchedulingAuditoriums,
  fetchAdminShowtimeCalendar,
  fetchEligibleEarlyPrivateScreeningRequests,
  createAdminShowtime,
  deleteAdminShowtime,
} from "../../../services/api";

// Format ticket prices using the Finnish locale and euros.
const currencyFormatter = new Intl.NumberFormat("fi-FI", {
  style: "currency",
  currency: "EUR",
});

export default function AdminShowtimeScheduler() {
  // Store the movies available for scheduling.
  const [movies, setMovies] = useState([]);

  // Store the available auditoriums.
  const [auditoriums, setAuditoriums] = useState([]);

  // Store all showtimes returned by the backend.
  const [showtimes, setShowtimes] = useState([]);

  // Store the allowed date range for scheduling.
  const [dateRange, setDateRange] = useState(null);

  // Store the selected movie in the create-showtime form.
  const [movieId, setMovieId] = useState("");

  const [isMovieDropdownOpen, setIsMovieDropdownOpen] = useState(false);
  // Store the selected auditorium in the create-showtime form.
  const [auditoriumId, setAuditoriumId] = useState("");

  // Store the selected screening date.
  const [showDate, setShowDate] = useState("");

  // Store the selected screening start time.
  const [startTime, setStartTime] = useState("10:00");

  const [isPrivate, setIsPrivate] = useState(false);

  // Store the selected date filter. "all" means show every date.
  const [calendarDate, setCalendarDate] = useState("all");

  // Store whether the scheduler is currently loading data.
  const [loading, setLoading] = useState(true);

  // Store whether a new showtime is currently being submitted.
  const [submitting, setSubmitting] = useState(false);

  // Store the ID of the showtime currently being deleted.
  const [deletingId, setDeletingId] = useState(null);

  // Store any error message that should be displayed.
  const [error, setError] = useState("");

  // Store any success message that should be displayed.
  const [success, setSuccess] = useState("");

  // Store the currently selected pagination page.
  const [currentPage, setCurrentPage] = useState(1);

  // Display a maximum of five showtimes on each page.
  const showtimesPerPage = 5;
  // Controls whether the Master Time Line is expanded.
  const [showMasterTimeline, setShowMasterTimeline] = useState(false);

  // Remembers whether the timeline has been opened before.
  const [hasOpenedMasterTimeline, setHasOpenedMasterTimeline] = useState(false);

  const [eligibleEarlyRequests, setEligibleEarlyRequests] = useState([]);
  const [
    selectedPrivateScreeningRequestId,
    setSelectedPrivateScreeningRequestId,
  ] = useState("");

  const [timelineRefreshKey, setTimelineRefreshKey] = useState(0);

  const [showSmartScheduleMessage, setShowSmartScheduleMessage] =
    useState(false);

  // Load movies, auditoriums and showtimes from the backend.
  async function loadSchedulerData() {
    setLoading(true);
    setError("");

    try {
      // Fetch all three sets of data at the same time.
      const [movieData, auditoriumData, calendarData, earlyRequestData] =
        await Promise.all([
          fetchSchedulingMovies(),
          fetchSchedulingAuditoriums(),
          fetchAdminShowtimeCalendar(),
          fetchEligibleEarlyPrivateScreeningRequests(),
        ]);

      // Use empty arrays if the API does not return these properties.
      const loadedMovies = movieData.movies || [];
      const loadedAuditoriums = auditoriumData.auditoriums || [];
      console.log("Loaded movies:", loadedMovies);

      // Update the component state with the data from the backend.
      setMovies(loadedMovies);
      setAuditoriums(loadedAuditoriums);
      setShowtimes(calendarData.showtimes || []);
      setDateRange(calendarData.dateRange || null);
      setEligibleEarlyRequests(earlyRequestData.requests || []);

      // Keep the selected movie if it is still available.
      if (loadedMovies.length > 0) {
        setMovieId((current) => {
          const stillAvailable = loadedMovies.some(
            (movie) => String(movie.tmdb_id) === current,
          );

          // Otherwise, select the first available movie.
          return stillAvailable ? current : String(loadedMovies[0].tmdb_id);
        });
      } else {
        // Clear the selected movie if there are no available movies.
        setMovieId("");
      }

      // Keep the selected auditorium if it is still available.
      if (loadedAuditoriums.length > 0) {
        setAuditoriumId((current) => {
          const stillAvailable = loadedAuditoriums.some(
            (auditorium) => auditorium.id === current,
          );

          // Otherwise, select the first available auditorium.
          return stillAvailable ? current : loadedAuditoriums[0].id;
        });
      } else {
        // Clear the selected auditorium if none are available.
        setAuditoriumId("");
      }

      // Set the screening date to the first allowed date when necessary.
      if (calendarData.dateRange?.firstDate) {
        setShowDate((current) => {
          const { firstDate, lastDate } = calendarData.dateRange;

          // Keep the current date if it is still within the allowed range.
          return !current || current < firstDate || current > lastDate
            ? firstDate
            : current;
        });
      }
    } catch (err) {
      // Log the error for debugging.
      console.error("Scheduler loading error:", err);

      // Display an error message to the administrator.
      setError(err.message || "Failed to load scheduling information.");
    } finally {
      // Stop displaying the loading state, even if the request failed.
      setLoading(false);
    }
  }

  // Load scheduler data once when the component first appears.
  useEffect(() => {
    loadSchedulerData();
  }, []);

  // Find the movie currently selected in the create-showtime form.
  const selectedMovie = movies.find(
    (movie) => String(movie.tmdb_id) === movieId,
  );

  // Calculate the display price for the selected movie.
  const selectedPrice = calculateDisplayPrice(selectedMovie);

  // Sort all showtimes by screening date and then start time.
  const sortedShowtimes = [...showtimes].sort((a, b) => {
    const dateComparison = getDatePart(a.show_date).localeCompare(
      getDatePart(b.show_date),
    );

    // If the dates differ, sort by date.
    if (dateComparison !== 0) return dateComparison;

    // If the dates are the same, sort by start time.
    return String(a.start_time).localeCompare(String(b.start_time));
  });

  // Apply the selected date filter to the sorted showtimes.
  const visibleShowtimes =
    calendarDate === "all"
      ? sortedShowtimes
      : sortedShowtimes.filter(
          (showtime) => getDatePart(showtime.show_date) === calendarDate,
        );

  // Calculate how many pages are needed for the filtered showtimes.
  const totalPages = Math.ceil(visibleShowtimes.length / showtimesPerPage);

  // Keep the page number within the available page range.
  // Math.max ensures that the minimum page number is always 1.
  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1));

  // Calculate the index of the first showtime on the current page.
  const startIndex = (safeCurrentPage - 1) * showtimesPerPage;

  // Select only the showtimes that belong on the current page.
  const paginatedShowtimes = visibleShowtimes.slice(
    startIndex,
    startIndex + showtimesPerPage,
  );

  // Calculate the first and last displayed showtime numbers.
  const firstDisplayedShowtime =
    visibleShowtimes.length === 0 ? 0 : startIndex + 1;

  const lastDisplayedShowtime = Math.min(
    startIndex + showtimesPerPage,
    visibleShowtimes.length,
  );

  // Group only the showtimes on the current page by screening date.
  // This preserves the date headings without displaying more than five cards.
  const groupedShowtimes = paginatedShowtimes.reduce((groups, showtime) => {
    const date = getDatePart(showtime.show_date);

    // Create a new date group if one does not already exist.
    if (!groups[date]) groups[date] = [];

    // Add this showtime to its date group.
    groups[date].push(showtime);

    return groups;
  }, {});

  // If filtering or deleting reduces the number of pages,
  // move the administrator back to the last available page.
  useEffect(() => {
    if (currentPage !== safeCurrentPage) {
      setCurrentPage(safeCurrentPage);
    }
  }, [currentPage, safeCurrentPage]);

  // Handle the creation of a new showtime.
  async function handleSubmit(event) {
    // Refresh only the Master Timeline.

    // Prevent the browser from refreshing the page when the form is submitted.
    event.preventDefault();

    // Clear previous messages.
    setError("");
    setSuccess("");

    // Check that all required fields have been completed.
    if (!movieId || !auditoriumId || !showDate || !startTime) {
      setError("Please complete all scheduling fields.");
      return;
    }

    // Check that the selected date is within the allowed scheduling period.
    if (
      dateRange &&
      (showDate < dateRange.firstDate || showDate > dateRange.lastDate)
    ) {
      setError("Please choose a date within the allowed scheduling period.");
      return;
    }

    // Check that a request is selected for private screenings.
    if (isPrivate && !selectedPrivateScreeningRequestId) {
      setError("Please select a paid early-date private screening request.");
      return;
    }

    // Indicate that the form is being submitted.
    setSubmitting(true);

    try {
      // Send the new showtime details to the backend.

      const result = await createAdminShowtime({
        movieId: Number(movieId),
        auditoriumId,
        showDate,
        startTime,
        isPrivate,
        privateScreeningRequestId:
          isPrivate && selectedPrivateScreeningRequestId
            ? Number(selectedPrivateScreeningRequestId)
            : null,
      });
      // Display the success message returned by the backend.
      setSuccess(result.message || "Showtime created successfully.");

      // Refresh only the Master Timeline.
      setTimelineRefreshKey((prev) => prev + 1);

      setCalendarDate("all");
      setCurrentPage(1);

      // Reload the scheduler so the new showtime appears.
      await loadSchedulerData();

      // Show all dates after successfully creating a showtime.
      setCalendarDate("all");

      // Return to the first page so the administrator starts at the beginning.
      setCurrentPage(1);
    } catch (err) {
      // Log the error for debugging.
      console.error("Showtime creation error:", err);

      // Handle auditorium scheduling conflicts separately.
      if (err.status === 409) {
        setError(
          "This auditorium already has a showtime during that period. Please choose another time or auditorium.",
        );
      } else {
        // Display other errors returned by the backend.
        setError(err.message || "Failed to create showtime.");
      }
    } finally {
      // Allow the form to be submitted again.
      setSubmitting(false);
    }
  }

  // Handle the deletion of an existing showtime.
  async function handleDeleteShowtime(showtimeId) {
    // Ask the administrator to confirm the deletion.
    const confirmed = window.confirm(
      "Are you sure you want to delete this showtime? This action cannot be undone.",
    );

    // Stop if the administrator cancels the confirmation.
    if (!confirmed) return;

    // Clear previous messages.
    setError("");
    setSuccess("");

    // Store the ID of the showtime currently being deleted.
    setDeletingId(showtimeId);

    try {
      // Send the deletion request to the backend.
      const result = await deleteAdminShowtime(showtimeId);

      // Display the success message returned by the backend.
      setSuccess(result.message || "Showtime deleted successfully.");

      // Reload the showtimes after deletion.
      // The pagination effect above will correct the page if necessary.
      await loadSchedulerData();
    } catch (err) {
      // Log the error for debugging.
      console.error("Showtime deletion error:", err);

      // Handle showtimes with existing bookings separately.
      if (err.status === 409) {
        setError(
          "This showtime cannot be deleted because it has existing bookings.",
        );
      } else {
        // Display any other deletion error.
        setError(err.message || "Failed to delete showtime.");
      }
    } finally {
      // Clear the deleting state.
      setDeletingId(null);
    }
  }

  const toggleMasterTimeline = () => {
    setShowMasterTimeline((current) => !current);
    setHasOpenedMasterTimeline(true);
  };

  const masterTimelineSection = (
    <section className="master-timeline-section">
      <button
        type="button"
        className="master-timeline-toggle"
        onClick={toggleMasterTimeline}
        aria-expanded={showMasterTimeline}
        aria-controls="master-schedule-panel"
      >
        <span>Master Time Line</span>
        <span>{showMasterTimeline ? "Hide ▲" : "Show ▼"}</span>
      </button>

      {hasOpenedMasterTimeline && (
        <div
          id="master-schedule-panel"
          className="master-timeline-content"
          hidden={!showMasterTimeline}
        >
          <AdminMasterScheduler embedded refreshKey={timelineRefreshKey} />
        </div>
      )}
    </section>
  );

  // Display a loading message while the scheduler data is being fetched.
  if (loading) {
    return (
      <div className="admin-page">
        <AdminNavigation />

        <main className="admin-page-content">
          <h1 className="page-title admin-title">Schedule Showtimes</h1>
          {masterTimelineSection}

          <div className="state-message">Loading showtime scheduler...</div>
        </main>
      </div>
    );
  }

  // Render the scheduler after the data has finished loading.
  return (
    <div className="admin-page">
      <AdminNavigation />

      <main className="admin-page-content">
        <h1 className="page-title admin-title">Schedule Showtimes</h1>

        {masterTimelineSection}

        <p className="page-subtitle">
          Schedule public movie screenings during the next 14 days. Corporate
          bookings are handled separately.
        </p>

        {/* Display an error message when an operation fails. */}
        {error && (
          <div className="state-message error" role="alert">
            {error}
          </div>
        )}

        {/* Display a success message when an operation succeeds. */}
        {success && (
          <div className="state-message success" role="status">
            {success}
          </div>
        )}

        {/* Warn the administrator if the scheduling date range is unavailable. */}
        {!dateRange && (
          <div className="card-panel warning-panel">
            The scheduling date range could not be loaded.
          </div>
        )}

        {/* Warn the administrator if there are no movies available. */}
        {movies.length === 0 && (
          <div className="card-panel warning-panel">
            There are currently no enabled movies available for scheduling.
            Import and enable a movie before creating showtimes.
          </div>
        )}

        {/* Display the two-column scheduler when movies and date range are available. */}
        {movies.length > 0 && dateRange && (
          <div className="scheduler-layout">
            {/* LEFT COLUMN: Create a new showtime. */}
            <div className="scheduler-create-column">
              <section className="card-panel scheduler-panel">
                <div className="scheduler-title-row">
                  <h2 className="scheduler-heading">Create a Showtime</h2>

                  <button
                    type="button"
                    className="smart-auto-schedule-button"
                    onClick={() => setShowSmartScheduleMessage(true)}
                  >
                    ✦ AI Smart Auto Schedule
                  </button>
                </div>

                {showSmartScheduleMessage && (
                  <p className="smart-auto-schedule-message">Coming Soon</p>
                )}

                <form onSubmit={handleSubmit}>
                  {/* Movie selection field with posters inside dropdown. */}
                  <div className="scheduler-field">
                    <label>Movie</label>

                    <div className="movie-dropdown">
                      <button
                        type="button"
                        className="movie-dropdown-toggle"
                        onClick={() => setIsMovieDropdownOpen((open) => !open)}
                      >
                        {selectedMovie?.poster_path && (
                          <img
                            src={`https://image.tmdb.org/t/p/w185${selectedMovie.poster_path}`}
                            alt=""
                            className="movie-dropdown-poster"
                          />
                        )}

                        <span>
                          {selectedMovie
                            ? `${selectedMovie.title} (${selectedMovie.runtime_minutes} min)`
                            : "Select a movie"}
                        </span>

                        <span className="movie-dropdown-arrow">
                          {isMovieDropdownOpen ? "▲" : "▼"}
                        </span>
                      </button>

                      {isMovieDropdownOpen && (
                        <div className="movie-dropdown-options">
                          {movies.map((movie) => (
                            <button
                              type="button"
                              key={movie.tmdb_id}
                              className={`movie-dropdown-option ${
                                String(movie.tmdb_id) === movieId
                                  ? "selected"
                                  : ""
                              }`}
                              onClick={() => {
                                setMovieId(String(movie.tmdb_id));
                                setIsMovieDropdownOpen(false);
                              }}
                            >
                              {movie.poster_path && (
                                <img
                                  src={`https://image.tmdb.org/t/p/w185${movie.poster_path}`}
                                  alt=""
                                  className="movie-dropdown-poster"
                                />
                              )}

                              <span>
                                <strong>{movie.title}</strong>
                                <small>{movie.runtime_minutes} minutes</small>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Screening date field. */}
                  <div className="scheduler-field">
                    <label htmlFor="scheduler-date">Screening date</label>

                    <input
                      id="scheduler-date"
                      type="date"
                      className="scheduler-control"
                      value={showDate}
                      min={dateRange.firstDate}
                      max={dateRange.lastDate}
                      onChange={(event) => setShowDate(event.target.value)}
                      required
                    />

                    <small className="scheduler-help">
                      Allowed dates: {dateRange.firstDate} to{" "}
                      {dateRange.lastDate}
                    </small>
                  </div>

                  {/* Screening start time field. */}
                  <div className="scheduler-field">
                    <label htmlFor="scheduler-time">Start time</label>

                    <input
                      id="scheduler-time"
                      type="time"
                      className="scheduler-control"
                      value={startTime}
                      onChange={(event) => setStartTime(event.target.value)}
                      required
                    />
                  </div>

                  {/* Auditorium selection field. */}
                  <div className="scheduler-field">
                    <label htmlFor="scheduler-auditorium">Auditorium</label>

                    <select
                      id="scheduler-auditorium"
                      className="scheduler-control"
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

                  {/* Private screening option. */}
                  <div className="private-screening-option">
                    <input
                      id="scheduler-private"
                      type="checkbox"
                      checked={isPrivate}
                      onChange={(event) => {
                        setIsPrivate(event.target.checked);
                        setSelectedPrivateScreeningRequestId("");
                      }}
                    />
                    <label htmlFor="scheduler-private">Private screening</label>
                  </div>

                  {isPrivate && (
                    <div className="scheduler-field">
                      <label htmlFor="scheduler-private-request">
                        Select paid early-date request
                      </label>

                      <select
                        id="scheduler-private-request"
                        value={selectedPrivateScreeningRequestId}
                        onChange={(event) =>
                          setSelectedPrivateScreeningRequestId(
                            event.target.value,
                          )
                        }
                        required
                      >
                        <option value="">Choose a request</option>

                        {eligibleEarlyRequests.map((request) => (
                          <option key={request.id} value={request.id}>
                            #{request.id} – {request.company_name} –{" "}
                            {request.requested_movie_title} –{" "}
                            {request.screening_date} {request.screening_time}
                          </option>
                        ))}
                      </select>

                      {eligibleEarlyRequests.length === 0 && (
                        <p>No paid early-date requests are available.</p>
                      )}
                    </div>
                  )}

                  {/* Display the selected movie's ticket price information. */}
                  {selectedMovie && selectedPrice && (
                    <div className="price-preview">
                      <h3>Ticket price</h3>

                      <p>
                        Original price:{" "}
                        {currencyFormatter.format(selectedPrice.original)}
                      </p>

                      <p>
                        15% increase:{" "}
                        {selectedPrice.increaseEnabled ? "Enabled" : "Disabled"}
                      </p>

                      <strong>
                        Final price:{" "}
                        {currencyFormatter.format(selectedPrice.final)}
                      </strong>

                      <small>
                        The backend calculates and saves the authoritative
                        price.
                      </small>
                    </div>
                  )}

                  {/* Display the movie runtime when it is available. */}
                  {selectedMovie?.runtime_minutes && (
                    <p className="scheduler-runtime">
                      Movie runtime: {selectedMovie.runtime_minutes} minutes.
                      The auditorium is reserved for an additional 15 minutes
                      after the movie.
                    </p>
                  )}

                  {/* Submit button for creating a showtime. */}
                  <button
                    type="submit"
                    className="scheduler-submit"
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

            {/* RIGHT COLUMN: View, filter and delete existing showtimes. */}
            <div className="scheduler-list-column">
              <section className="card-panel scheduler-panel">
                <h2 className="scheduler-heading">Existing Showtimes</h2>

                {/* Date filter for the existing showtimes. */}
                <div className="scheduler-field">
                  <label htmlFor="calendar-date">Filter by date</label>

                  <div className="date-filter-row">
                    {/* Selecting All Dates resets the filter and pagination. */}
                    <button
                      type="button"
                      className={`date-filter-button ${
                        calendarDate === "all" ? "active" : ""
                      }`}
                      onClick={() => {
                        setCalendarDate("all");
                        setCurrentPage(1);
                      }}
                    >
                      All Dates
                    </button>

                    {/* Selecting a date filters showtimes to that date. */}
                    <input
                      id="calendar-date"
                      type="date"
                      className="scheduler-control date-filter-input"
                      value={calendarDate === "all" ? "" : calendarDate}
                      min={dateRange.firstDate}
                      max={dateRange.lastDate}
                      onChange={(event) => {
                        setCalendarDate(event.target.value || "all");

                        // Always return to page 1 after changing the filter.
                        setCurrentPage(1);
                      }}
                    />
                  </div>
                </div>

                {/* Display how many showtimes are visible on this page. */}
                <p className="scheduler-count">
                  Showing {firstDisplayedShowtime}-{lastDisplayedShowtime} of{" "}
                  {visibleShowtimes.length} filtered showtimes (
                  {showtimes.length} scheduled in total).
                </p>

                {/* Display an empty-state message when no showtimes match the filter. */}
                {visibleShowtimes.length === 0 ? (
                  <p className="scheduler-empty">
                    No showtimes have been scheduled for this period.
                  </p>
                ) : (
                  <>
                    {/* Render only the showtimes belonging to the current page. */}
                    {Object.entries(groupedShowtimes).map(
                      ([date, dateShowtimes]) => (
                        <div className="scheduler-date-group" key={date}>
                          {/* Display the date heading for this group. */}
                          <h3 className="scheduler-date-heading">
                            {formatDateHeading(date)}
                          </h3>

                          <div className="scheduler-showtime-list">
                            {/* Render the showtime cards for this date. */}
                            {dateShowtimes.map((showtime) => (
                              <div
                                className="scheduler-showtime-card"
                                key={showtime.id}
                                style={{
                                  backgroundColor: "#e5e7eb",
                                  backgroundImage: showtime.poster_url
                                    ? `url("${showtime.poster_url}")`
                                    : "none",
                                  backgroundSize: "auto 85%",
                                  backgroundPosition: "center",
                                  backgroundRepeat: "no-repeat",
                                }}
                              >
                                {/* Movie title and ticket price. */}
                                <div className="showtime-card-topline">
                                  <strong>{showtime.movie_title}</strong>

                                  <span className="showtime-price">
                                    {currencyFormatter.format(
                                      Number(showtime.price),
                                    )}
                                  </span>
                                </div>

                                {/* Auditorium name. */}
                                <div className="showtime-auditorium">
                                  {showtime.auditorium_name}
                                </div>

                                {/* Screening start and end times. */}

                                <div className="showtime-time">
                                  {getTimePart(showtime.start_time)}
                                  {showtime.ends_at && (
                                    <> – {formatEndTime(showtime.ends_at)}</>
                                  )}
                                </div>

                                <div className="showtime-runtime">
                                  Runtime:{" "}
                                  {showtime.runtime_minutes
                                    ? `${showtime.runtime_minutes} minutes`
                                    : "Not available"}
                                </div>

                                {/* Delete button for this showtime. */}
                                <div className="showtime-delete-row">
                                  <button
                                    type="button"
                                    className="showtime-delete-button"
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
                    )}

                    {/* Show pagination only when there is more than one page. */}
                    <Pagination
                      currentPage={safeCurrentPage}
                      totalPages={totalPages}
                      onPageChange={setCurrentPage}
                    />
                  </>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
