import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import logo from "../../../assets/logo.png";
import {
  fetchNowPlayingMovies,
  fetchUpcomingMovies,
  fetchMovieShowtimes,
} from "../../../../services/api";

export default function SearchContent() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showtimesByMovie, setShowtimesByMovie] = useState({});
  const navigate = useNavigate();

  function formatDate(value) {
    const dateOnly = String(value || "").slice(0, 10);
    const date = new Date(`${dateOnly}T00:00:00`);
    return Number.isNaN(date.getTime())
      ? dateOnly
      : date.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "long",
          year: "numeric",
        });
  }

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    //fetching now playing and upcoming movies from api.js in array//
    Promise.all([fetchNowPlayingMovies(), fetchUpcomingMovies()])
      .then(([onScreen, upcoming]) => {
        if (!cancelled) {
          setMovies([
            ...onScreen.map((movie) => ({ ...movie, category: "on-screen" })),
            ...upcoming.map((movie) => ({ ...movie, category: "upcoming" })),
          ]);
        }
      })

      .catch(() => {
        if (!cancelled)
          setError("Movies could not be loaded. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") closeSearch();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  //movie filetr with query seach paramenters//
  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term
      ? movies.filter((movie) => movie.title?.toLowerCase().includes(term))
      : [];
  }, [movies, query]);

  useEffect(() => {
    const missingShowtimes = results.filter(
      (movie) =>
        movie.category === "on-screen" &&
        !Object.prototype.hasOwnProperty.call(showtimesByMovie, movie.id),
    );
    if (!missingShowtimes.length) return;

    let cancelled = false;
    Promise.all(
      missingShowtimes.map(async (movie) => [
        movie.id,
        await fetchMovieShowtimes(movie.id),
      ]),
    ).then((entries) => {
      if (!cancelled) {
        setShowtimesByMovie((current) => ({
          ...current,
          ...Object.fromEntries(entries),
        }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [results, showtimesByMovie]);

  function closeSearch() {
    setOpen(false);
    setQuery("");
  }

  function openMovie(movie) {
    navigate("/movies/" + movie.id, {
      state: { fromUpcoming: movie.category === "upcoming" },
    });
    closeSearch();
  }

  return (
    <>
      <button
        type="button"
        className="user-menu-icon-btn"
        onClick={() => setOpen(true)}
        title="Search movies"
        aria-label="Search movies"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="#ffc700"
          aria-hidden="true"
        >
          <path d="M10 2a8 8 0 0 1 5.292 13.712l4.95 4.95-1.414 1.414-4.95-4.95A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" />
        </svg>
      </button>

      {open && (
        <div
          className="movie-search-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeSearch();
          }}
        >
          <section
            className="movie-search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Search movies"
          >
            <div className="movie-search-heading">
              <img src={logo} alt="Rio Cinema" />
              <button
                type="button"
                onClick={closeSearch}
                aria-label="Close search"
              >
                &times;
              </button>
            </div>

            <div className="movie-search-input-wrap">
              <svg
                className="movie-search-input-icon"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="10.8"
                  cy="10.8"
                  r="6.8"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path
                  d="m16 16 5 5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search on-screen and upcoming movies"
                aria-label="Search on-screen and upcoming movies"
              />
            </div>

            {loading ? (
              <p className="movie-search-message">Loading movies...</p>
            ) : error ? (
              <p className="movie-search-message">{error}</p>
            ) : query.trim() ? (
              results.length ? (
                <div className="movie-search-grid">
                  {results.map((movie) => (
                    <button
                      type="button"
                      className="movie-search-result"
                      key={movie.id + movie.category}
                      onClick={() => openMovie(movie)}
                    >
                      {movie.poster_path ? (
                        <img
                          className="movie-search-poster"
                          src={
                            "https://image.tmdb.org/t/p/w342" +
                            movie.poster_path
                          }
                          alt={movie.title + " poster"}
                          loading="lazy"
                        />
                      ) : (
                        <div className="movie-search-poster movie-search-no-poster">
                          Poster unavailable
                        </div>
                      )}
                      <span className="movie-search-title">{movie.title}</span>
                      <span
                        className={"movie-search-category " + movie.category}
                      >
                        {movie.category === "upcoming"
                          ? "Upcoming"
                          : "On-screen"}
                      </span>
                      {movie.release_date && (
                        <span className="movie-search-meta">
                          Release date: {formatDate(movie.release_date)}
                        </span>
                      )}
                      {movie.category === "on-screen" && (
                        <span className="movie-search-meta">
                          {showtimesByMovie[movie.id] === undefined
                            ? "Loading showtimes..."
                            : showtimesByMovie[movie.id].length
                              ? `Showtimes: ${showtimesByMovie[movie.id]
                                  .map(
                                    (slot) =>
                                      `${formatDate(slot.show_date)} ${slot.start_time?.slice(0, 5)}`,
                                  )
                                  .join(", ")}`
                              : "No showtimes currently available"}
                        </span>
                      )}
                      {movie.runtime_minutes > 0 && (
                        <span className="movie-search-meta">
                          {movie.runtime_minutes} min
                        </span>
                      )}
                      {movie.overview && (
                        <span className="movie-search-overview">
                          {movie.overview}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="movie-search-message">
                  No matching movies found.
                </p>
              )
            ) : (
              <p className="movie-search-message">
                Search by title across On-screen and Upcoming movies.
              </p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
