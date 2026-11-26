import React from "react";
import { Link } from "react-router-dom";
import UpcomingMovieReminderButton from "./UpcomingMovieReminderButton";

export default function MovieCard({ movie, category }) {
  const posterUrl = movie.poster_path
    ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
    : "https://via.placeholder.com/500x750?text=No+Image";

  const isUpcoming = category === "upcoming";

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
    <div className="col">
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
            <span className="small">
              {formatReleaseDate(movie.release_date)}
            </span>
          </div>

          {/* Finnish age classification */}
          <div className="movie-grid-certification">
            <div
              className="movie-grid-age-badge"
              style={{ color: ageInfo ? ageInfo.color : "#adb5bd" }}
              title={
                ageInfo ? ageInfo.label : "Age classification not available"
              }
            >
              {ageInfo ? certification : "N/A"}
            </div>

            <span className="movie-grid-age-label">
              {ageInfo ? ageInfo.label : "Age classification not available"}
            </span>
          </div>

          {/* KAVI content information - crystal grey badges */}
          <div className="movie-grid-warnings">
            <div className="movie-grid-warning-heading">
              Content information
            </div>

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
            <UpcomingMovieReminderButton
              movieId={movie.tmdb_id || movie.id}
              className="movie-grid-ticket-button"
            />
          ) : (
            <Link
              to={`/movies/${movie.tmdb_id || movie.id}`}
              className="movie-grid-ticket-button"
            >
              BUY TICKET
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
