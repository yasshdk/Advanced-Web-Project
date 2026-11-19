import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  fetchAdminImportedMovies,
  updateAdminMovieStatus,
  deleteAdminMovie,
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

  async function handleDeleteMovie(movie) {
    const tmdbId = Number(movie.tmdb_id ?? movie.id);

    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      setError("This movie has an invalid TMDB ID.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${movie.title}"? This action cannot be undone.`,
    );

    if (!confirmed) return;

    setUpdatingId(tmdbId);
    setError("");
    setNotice("");

    try {
      await deleteAdminMovie(tmdbId);

      setMovies((previous) =>
        previous.filter((item) => Number(item.tmdb_id ?? item.id) !== tmdbId),
      );

      setNotice(`"${movie.title}" has been deleted.`);
    } catch (err) {
      console.error("Delete movie error:", err);

      if (err.status === 401) {
        navigate("/login");
        return;
      }

      if (err.status === 403) {
        setError("Access denied. Administrator access is required.");
      } else if (err.status === 409) {
        setError(
          err.message ||
            "Cannot delete this movie because it has ongoing or scheduled showtimes.",
        );
      } else {
        setError(err.message || "Could not delete movie.");
      }
    } finally {
      setUpdatingId(null);
    }
  }
  return (
    <div className="admin-page">
      {/* Shared admin heading and navigation */}
      <AdminNavigation />

      {/* Page-specific content */}
      <main className="admin-page-content">
        <h1 className="page-title admin-title">Movie Management</h1>

        <p className="page-subtitle">
          Manage which imported movies are available on the public cinema
          website. Disabling a movie does not delete it or its existing
          bookings.
        </p>

        {/* Error message */}
        {error && (
          <div
            className="alert alert-danger alert-dismissible fade show shadow-lg rounded-3 mt-4"
            role="alert"
          >
            <div className="d-flex align-items-center">
              <i className="bi bi-exclamation-triangle-fill fs-4 me-3"></i>
              <div>
                <strong className="d-block mb-1">Something went wrong</strong>
                {error}
              </div>
            </div>

            <button
              type="button"
              className="btn-close"
              aria-label="Close"
              onClick={() => setError("")}
            ></button>
          </div>
        )}

        {/* Success message */}
        {notice && (
          <div
            className="alert alert-success alert-dismissible fade show shadow-lg rounded-3 mt-4"
            role="status"
          >
            <div className="d-flex align-items-center">
              <i className="bi bi-check-circle-fill fs-4 me-3"></i>
              <div>
                <strong className="d-block mb-1">Success!</strong>
                {notice}
              </div>
            </div>

            <button
              type="button"
              className="btn-close"
              aria-label="Close"
              onClick={() => setNotice("")}
            ></button>
          </div>
        )}

        {/* Loading state */}
        {loading ? (
          <div className="alert alert-info mt-4 rounded-3" role="status">
            <div className="d-flex align-items-center">
              <div
                className="spinner-border spinner-border-sm me-3"
                role="status"
              >
                <span className="visually-hidden">Loading...</span>
              </div>
              Loading imported movies...
            </div>
          </div>
        ) : movies.length === 0 ? (
          <div className="alert alert-secondary mt-4 rounded-3" role="status">
            <i className="bi bi-film fs-4 me-2"></i>
            No imported movies were found. Import movies before managing them.
          </div>
        ) : (
          <div
            className="movie-management-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: "20px",
            }}
          >
            {movies.map((movie) => {
              const tmdbId = Number(movie.tmdb_id ?? movie.id);
              const active = isMovieActive(movie);
              const isUpdating = updatingId === tmdbId;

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
                    Status:{" "}
                    <span
                      className={`badge ${
                        active ? "bg-success" : "bg-secondary"
                      }`}
                    >
                      {active ? "Enabled" : "Disabled"}
                    </span>
                  </p>

                  {movie.original_price != null && (
                    <p>
                      Original ticket price: €
                      {Number(movie.original_price).toFixed(2)}
                    </p>
                  )}

                  <div className="d-grid gap-2 mt-auto">
                    <button
                      type="button"
                      className={
                        active ? "btn btn-secondary" : "btn btn-success"
                      }
                      onClick={() => handleStatusChange(movie)}
                      disabled={isUpdating}
                    >
                      {isUpdating ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2"></span>
                          Updating...
                        </>
                      ) : active ? (
                        "Disable Movie"
                      ) : (
                        "Enable Movie"
                      )}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => handleDeleteMovie(movie)}
                      disabled={isUpdating}
                    >
                      {isUpdating ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2"></span>
                          Processing...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-trash3-fill me-2"></i>
                          Delete Movie
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
