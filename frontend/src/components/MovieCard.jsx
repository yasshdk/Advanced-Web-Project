import React from "react";
import { Link } from "react-router-dom";

export default function MovieCard({ movie, category }) {
  const posterUrl = movie.poster_path
    ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
    : "https://via.placeholder.com/500x750?text=No+Image";

  const isUpcoming = category === "upcoming";

  // Format release date as DD Month YYYY
  const formatReleaseDate = (date) => {
    if (!date) return "Not available";

    const dateOnly = String(date).slice(0, 10);
    const parsedDate = new Date(`${dateOnly}T00:00:00Z`);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Not available";
    }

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

  // Different colors for different content categories
  const getWarningStyle = (warningText) => {
    const text = warningText.toLowerCase();

    if (/violence|väkivalta|violent|fight/.test(text)) {
      return {
        backgroundColor: "#dc3545",
        color: "#ffffff",
        icon: "👊",
      };
    }

    if (/anxiety|ahdistus|fear|frightening|pelottav/.test(text)) {
      return {
        backgroundColor: "#6f42c1",
        color: "#ffffff",
        icon: "🕷️",
      };
    }

    if (/comedy|humour|humor|komedia|hauska/.test(text)) {
      return {
        backgroundColor: "#ffc107",
        color: "#212529",
        icon: "😄",
      };
    }

    if (/sex|sexual|seksi|nudity|alastom/.test(text)) {
      return {
        backgroundColor: "#d63384",
        color: "#ffffff",
        icon: "⚧",
      };
    }

    if (/drug|substance|päihde|huume|alcohol|alkohol/.test(text)) {
      return {
        backgroundColor: "#fd7e14",
        color: "#212529",
        icon: "💉",
      };
    }

    return {
      backgroundColor: "#0dcaf0",
      color: "#212529",
      icon: "⚠️",
    };
  };

  return (
    <div className="col">
      <div
        className="card h-100 shadow-sm"
        style={{
          width: "100%",
          maxWidth: "300px",
          margin: "0 auto",
        }}
      >
        {/* Movie poster */}
        <div
          style={{
            width: "100%",
            aspectRatio: "2 / 3",
            maxHeight: "450px",
            backgroundColor: "#f5f5f5",
            overflow: "hidden",
          }}
        >
          <img
            src={posterUrl}
            className="card-img-top"
            alt={movie.title || "Movie poster"}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              display: "block",
            }}
          />
        </div>

        <div className="card-body d-flex flex-column">
          <h5 className="card-title">{movie.title}</h5>

          {/* Release date */}
          <p className="card-text text-muted small mb-3">
            Release Date: {formatReleaseDate(movie.release_date)}
          </p>

          {/* Finnish age classification */}
          <div
            className="d-flex align-items-center gap-2 mb-3"
            title={ageInfo ? ageInfo.label : "Age classification not available"}
          >
            <div
              style={{
                width: "58px",
                height: "58px",
                minWidth: "58px",
                borderRadius: "50%",
                backgroundColor: "#303030",
                border: "2px solid #111",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: ageInfo ? ageInfo.color : "#adb5bd",
                fontSize:
                  certification === "12" || certification === "16"
                    ? "27px"
                    : "24px",
                fontWeight: "bold",
                lineHeight: 1,
              }}
            >
              {ageInfo ? certification : "N/A"}
            </div>

            <span className="small text-muted">
              {ageInfo ? ageInfo.label : "Age classification not available"}
            </span>
          </div>

          {/* Content information */}
          <div className="mb-3">
            <div
              className="small fw-bold mb-2"
              style={{
                color: "#ffc700",
                fontWeight: "bold",
                fontSize: "0.9rem",
              }}
            >
              Content information
            </div>

            {warnings.length > 0 ? (
              <div className="d-flex flex-wrap gap-2">
                {warnings.map((warning, index) => {
                  const warningText = getWarningText(warning);

                  if (!warningText) return null;

                  const warningStyle = getWarningStyle(warningText);

                  return (
                    <span
                      key={index}
                      className="badge rounded-pill"
                      style={{
                        backgroundColor: warningStyle.backgroundColor,
                        color: warningStyle.color,
                        fontSize: "0.8rem",
                        padding: "7px 11px",
                        fontWeight: "600",
                        whiteSpace: "normal",
                      }}
                    >
                      {warningStyle.icon} {warningText}
                    </span>
                  );
                })}
              </div>
            ) : (
              <span className="small text-muted">Not available</span>
            )}
          </div>

          {/* Movie description */}
          <p className="card-text flex-grow-1">
            {movie.overview
              ? movie.overview.substring(0, 100) + "..."
              : "No description available."}
          </p>

          {/* Movie button */}
          <Link
            to={isUpcoming ? "#" : `/movies/${movie.id}`}
            onClick={(e) => {
              if (isUpcoming) {
                e.preventDefault();
              }
            }}
            className="mt-auto text-center text-decoration-none fw-bold fs-6 py-2 px-3 rounded shadow-sm"
            style={{
              backgroundColor: "#ffc700",
              color: "#000000",
              border: "none",
              display: "block",
              width: "100%",
              textTransform: "uppercase",
            }}
          >
            {isUpcoming ? "REMIND ME" : "BUY TICKET"}
          </Link>
        </div>
      </div>
    </div>
  );
}
