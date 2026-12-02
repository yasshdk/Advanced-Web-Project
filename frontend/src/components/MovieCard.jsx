import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function MovieCard({ movie, category }) {
  const [reminderSaved, setReminderSaved] = useState(false);
  const [reminderMessage, setReminderMessage] = useState("");
  const [savingReminder, setSavingReminder] = useState(false);
  const posterUrl = movie.poster_path
    ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
    : "https://via.placeholder.com/500x750?text=No+Image";

  const isUpcoming = category === "upcoming";
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";

  async function saveReminder() {
    setSavingReminder(true);
    setReminderMessage("");

    try {
      const response = await fetch(`${apiUrl}/api/user/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ movieId: movie.id }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setReminderMessage("Please register yourself to use this facility.");
        return;
      }

      if (!response.ok) {
        throw new Error(data.message || "Could not save your reminder.");
      }

      setReminderSaved(true);
      setReminderMessage("Reminder saved to your account.");
    } catch (error) {
      setReminderMessage(error.message || "Could not save your reminder.");
    } finally {
      setSavingReminder(false);
    }
  }

  const formatReleaseDate = (date) => {
    if (!date) return "Not available";

    const dateOnly = String(date).slice(0, 10);
    const parsedDate = new Date(`${dateOnly}T00:00:00Z`);

    if (Number.isNaN(parsedDate.getTime())) return "Not available";

    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(parsedDate);
  };

  // Finnish age classification
  const certification = String(movie.finnish_certification || "")
    .trim()
    .toUpperCase();

  const ageStyles = {
    S: { color: "#8bd34b", label: "Suitable for all ages" },
    7: { color: "#fff000", label: "Allowed for ages 7+" },
    12: { color: "#ffc400", label: "Allowed for ages 12+" },
    16: { color: "#ffc400", label: "Allowed for ages 16+" },
    18: { color: "#ff1717", label: "Not permitted under 18" },

    "~7": {
      color: "#fff000",
      label: "Estimated equivalent: ages 7+ (US rating)",
    },
    "~12": {
      color: "#ffc400",
      label: "Estimated equivalent: ages 12+ (US rating)",
    },
    "~16": {
      color: "#ffc400",
      label: "Estimated equivalent: ages 16+ (US rating)",
    },
    "~18": {
      color: "#ff1717",
      label: "Estimated equivalent: ages 18+ (US rating)",
    },
  };

  const ageInfo = ageStyles[certification];

  // KAVI content warnings
  const warnings = Array.isArray(movie.kavi_data?.warnings)
    ? movie.kavi_data.warnings
    : [];

  const getWarningText = (warning) => {
    if (typeof warning === "string") return warning;

    return (
      warning?.nameFi ||
      warning?.name ||
      warning?.descriptionFi ||
      warning?.description ||
      warning?.type ||
      ""
    );
  };

  return (
    <div className="card shadow-sm movie-grid-card">
      {/* Poster on the left */}
      <div className="movie-grid-poster">
        <img src={posterUrl} alt={movie.title || "Movie poster"} />
      </div>

      {/* Movie information on the right */}
      <div className="card-body movie-grid-body">
        <h5 className="card-title movie-grid-title">{movie.title}</h5>

        {/* Release date - transparent background */}
        <div className="movie-grid-release">
          <span className="small text-muted">Release date</span>
          <span className="small">{formatReleaseDate(movie.release_date)}</span>
        </div>

        {/* Finnish age classification */}
        <div className="movie-grid-certification">
          <div
            className="movie-grid-age-badge"
            style={{ color: ageInfo ? ageInfo.color : "#adb5bd" }}
            title={ageInfo ? ageInfo.label : "Age classification not available"}
          >
            {ageInfo ? certification : "N/A"}
          </div>

          <span className="movie-grid-age-label">
            {ageInfo ? ageInfo.label : "Age classification not available"}
          </span>
        </div>

        {/* KAVI content information - crystal grey badges */}
        <div className="movie-grid-warnings">
          <div className="movie-grid-warning-heading">Content information</div>

          {warnings.length > 0 ? (
            <div className="d-flex flex-wrap gap-1">
              {warnings.map((warning, index) => {
                const warningText = getWarningText(warning);

                if (!warningText) return null;

                return (
                  <span
                    key={index}
                    className="badge rounded-pill movie-content-badge"
                  >
                    {warningText}
                  </span>
                );
              })}
            </div>
          ) : (
            <span className="small text-muted">Not available</span>
          )}
        </div>

        {/* Movie description */}
        <p className="card-text movie-grid-description">
          {movie.overview
            ? movie.overview.substring(0, 100) +
              (movie.overview.length > 100 ? "..." : "")
            : "No description available."}
        </p>

        {/* Ticket button */}
        {isUpcoming ? (
          <>
            <button
              type="button"
              onClick={saveReminder}
              className="movie-grid-ticket-button"
              disabled={savingReminder || reminderSaved}
              aria-label={`Set a reminder for ${movie.title}`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="14"
                height="14"
                style={{ marginRight: 5, verticalAlign: "-2px" }}
                fill="currentColor"
              >
                <path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6-2-2v-4a5 5 0 0 0-4-4.9V4a1 1 0 1 0-2 0v1.1A5 5 0 0 0 7 10v4l-2 2v2h14Z" />
              </svg>
              {savingReminder
                ? "SAVING..."
                : reminderSaved
                  ? "REMINDER SET"
                  : "REMIND ME"}
            </button>
            {reminderMessage && (
              <small
                role="status"
                style={{
                  display: "block",
                  marginTop: 8,
                  padding: "6px 8px",
                  borderLeft: "2px solid #ffc700",
                  borderRadius: 4,
                  background: "rgba(65, 0, 0, 0.75)",
                  color: "#ffc700",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  lineHeight: 1.4,
                }}
              >
                {reminderMessage}
              </small>
            )}
          </>
        ) : (
          <Link to={`/movies/${movie.id}`} className="movie-grid-ticket-button">
            BUY TICKET
          </Link>
        )}
      </div>
    </div>
  );
}
