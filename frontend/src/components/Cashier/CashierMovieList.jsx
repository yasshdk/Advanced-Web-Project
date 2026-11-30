import React from "react";

const IMAGE_BASE_URL = "https://image.tmdb.org/t/p/w185";

export default function CashierMovieList({
  movies = [],
  loading = false,
  error = false,
  onSelectMovie,
  selectedMovieId,
  selectedContent,
}) {
  if (loading) {
    return <p>Loading movies...</p>;
  }

  if (error) {
    return <p>Could not load movies. Please try again.</p>;
  }

  if (!movies.length) {
    return <p>No movies are currently showing.</p>;
  }

  return (
    <div className="cashier-movie-list">
      {movies.map((movie) => {
        const poster = movie.poster || movie.poster_path;

        const posterUrl = poster
          ? poster.startsWith("http")
            ? poster
            : `${IMAGE_BASE_URL}${poster}`
          : null;

        const movieId = movie.tmdbId ?? movie.tmdb_id ?? movie.id;

        const isSelected =
          selectedMovieId != null &&
          String(movieId) === String(selectedMovieId);

        return (
          <div
            className={`cashier-movie-wrapper ${isSelected ? "selected" : ""}`}
            key={movie.id}
          >
            <button
              type="button"
              className={`cashier-movie-item ${isSelected ? "active" : ""}`}
              onClick={() => onSelectMovie(movie)}
              aria-expanded={isSelected}
            >
              {posterUrl ? (
                <img
                  src={posterUrl}
                  alt={movie.title}
                  className="cashier-movie-poster"
                />
              ) : (
                <div className="cashier-movie-poster cashier-movie-no-poster">
                  No image
                </div>
              )}

              <div className="cashier-movie-info">
                <h3>{movie.title}</h3>
                <span>Now Showing</span>
              </div>

              <span className="cashier-movie-action">
                {isSelected ? "Selected" : "Select"}
              </span>
            </button>

            {isSelected && selectedContent && (
              <div className="cashier-movie-expanded">{selectedContent}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
