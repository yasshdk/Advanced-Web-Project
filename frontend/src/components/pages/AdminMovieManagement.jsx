import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  fetchAdminImportedMovies,
  updateAdminMovieStatus,
} from "../../../services/api";

import AdminNavigation from "./AdminNavigation";

function isMovieActive(movie) {
  return movie.is_active ?? movie.isActive ?? true;
}

export default function AdminMovieManagement() {
  const navigate = useNavigate();

  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadMovies() {
    try {
      setError("");

      const result = await fetchAdminImportedMovies();

      const movieList = Array.isArray(result) ? result : result?.movies || [];

      setMovies(movieList);
    } catch (err) {
      if (err.status === 401) {
        navigate("/login");
        return;
      }

      if (err.status === 403) {
        setError("Access denied. Administrator access is required.");
        return;
      }

      setError(err.message || "Could not load imported movies.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMovies();
  }, []);

  async function handleStatusChange(movie) {
    const tmdbId = Number(movie.tmdb_id ?? movie.id);

    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      setError("This movie has an invalid TMDB ID.");
      return;
    }

    const currentlyActive = isMovieActive(movie);
    const nextStatus = !currentlyActive;

    const action = nextStatus ? "enable" : "disable";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${movie.title}"?`,
    );

    if (!confirmed) return;

    setUpdatingId(tmdbId);
    setError("");
    setNotice("");

    try {
      await updateAdminMovieStatus(tmdbId, nextStatus);

      setMovies((previous) =>
        previous.map((item) => {
          const itemId = Number(item.tmdb_id ?? item.id);

          if (itemId !== tmdbId) return item;

          return {
            ...item,
            is_active: nextStatus,
            isActive: nextStatus,
          };
        }),
      );

      setNotice(
        `"${movie.title}" has been ${nextStatus ? "enabled" : "disabled"}.`,
      );
    } catch (err) {
      if (err.status === 401) {
        navigate("/login");
        return;
      }

      if (err.status === 403) {
        setError("Access denied. Administrator access is required.");
      } else {
        setError(err.message || "Could not update movie status.");
      }
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="page-container">
      <h1 className="page-title admin-title">Movie Management</h1>

      <p className="page-subtitle">
        Manage which imported movies are available on the public cinema website.
        Disabling a movie does not delete it or its existing bookings.
      </p>

      <AdminNavigation />

      {error && (
        <div className="state-message error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="state-message" role="status">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="state-message">Loading imported movies...</div>
      ) : movies.length === 0 ? (
        <div className="state-message">
          No imported movies were found. Import movies before managing them.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "20px",
          }}
        >
          {movies.map((movie) => {
            const tmdbId = Number(movie.tmdb_id ?? movie.id);
            const active = isMovieActive(movie);
            const posterUrl = movie.poster_path
              ? `https://image.tmdb.org/t/p/w342${movie.poster_path}`
              : null;

            return (
              <article
                key={tmdbId}
                className="card-panel"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  opacity: active ? 1 : 0.7,
                }}
              >
                {posterUrl ? (
                  <img
                    src={posterUrl}
                    alt={`${movie.title} poster`}
                    loading="lazy"
                    style={{
                      width: "100%",
                      maxWidth: "200px",
                      alignSelf: "center",
                      borderRadius: "8px",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      minHeight: "120px",
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    No poster available
                  </div>
                )}

                <h2 style={{ margin: 0 }}>{movie.title}</h2>

                <p>TMDB ID: {tmdbId}</p>

                <p>
                  Category:{" "}
                  {movie.catalogue_category ||
                    movie.category ||
                    "Not specified"}
                </p>

                <p>
                  Status: <strong>{active ? "Enabled" : "Disabled"}</strong>
                </p>

                {movie.original_price != null && (
                  <p>
                    Original ticket price: €
                    {Number(movie.original_price).toFixed(2)}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => handleStatusChange(movie)}
                  disabled={updatingId === tmdbId}
                >
                  {updatingId === tmdbId
                    ? "Updating..."
                    : active
                      ? "Disable Movie"
                      : "Enable Movie"}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
