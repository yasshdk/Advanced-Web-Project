import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import UpcomingMovieReminderButton from "./UpcomingMovieReminderButton";
import {
  fetchCarouselMovies,
  fetchUpcomingMovies,
  fetchMovieArtwork,
} from "../../services/api";

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

function uniqueById(movies) {
  const seen = new Set();

  return movies.filter((movie) => {
    const id = String(movie.tmdb_id || movie.id);

    if (seen.has(id)) return false;

    seen.add(id);
    return true;
  });
}

// Finnish age classifications
const ageStyles = {
  S: { color: "#8bd34b", label: "Suitable for all ages" },
  7: { color: "#fff000", label: "Allowed for ages 7+" },
  12: { color: "#ffc400", label: "Allowed for ages 12+" },
  16: { color: "#ffc400", label: "Allowed for ages 16+" },
  18: { color: "#ff1717", label: "Not permitted under 18" },
};

// Get KAVI warning text
function getWarningText(warning) {
  if (typeof warning === "string") return warning;

  return (
    warning?.nameFi ||
    warning?.name ||
    warning?.descriptionFi ||
    warning?.description ||
    warning?.type ||
    ""
  );
}

// Fetch artwork for a movie
async function addMovieArtwork(movie) {
  const tmdbId = movie.tmdb_id || movie.id;

  if (!tmdbId) return movie;

  try {
    const artwork = await fetchMovieArtwork(tmdbId);

    const backdropPath =
      artwork?.backdrops?.[0]?.file_path || movie.backdrop_path || null;

    const posterPath =
      movie.poster_path || artwork?.posters?.[0]?.file_path || null;

    return {
      ...movie,
      backdrop_path: backdropPath,
      poster_path: posterPath,
      artwork,
    };
  } catch (error) {
    console.error(
      `Failed to load artwork for ${movie.title || tmdbId}:`,
      error,
    );

    return movie;
  }
}

export default function MovieCarousel({ category }) {
  const [movies, setMovies] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  // Load movies and their artwork
  useEffect(() => {
    let active = true;

    async function loadCarouselData() {
      try {
        let combinedMovies = [];

        if (category === "upcoming") {
          const upcomingData = await fetchUpcomingMovies();

          const upcoming = uniqueById(
            Array.isArray(upcomingData) ? upcomingData : [],
          )
            .slice(0, 5)
            .map((movie) => ({
              ...movie,
              carouselCategory: "upcoming",
            }));

          combinedMovies = upcoming;
        } else {
          const [onScreenData, upcomingData] = await Promise.all([
            fetchCarouselMovies(),
            fetchUpcomingMovies(),
          ]);

          const onScreen = uniqueById(
            Array.isArray(onScreenData) ? onScreenData : [],
          )
            .slice(0, 4)
            .map((movie) => ({
              ...movie,
              carouselCategory: "on-screen",
            }));

          const onScreenIds = new Set(
            onScreen.map((movie) => String(movie.tmdb_id || movie.id)),
          );

          const upcoming = uniqueById(
            Array.isArray(upcomingData) ? upcomingData : [],
          )
            .filter(
              (movie) => !onScreenIds.has(String(movie.tmdb_id || movie.id)),
            )
            .slice(0, 2)
            .map((movie) => ({
              ...movie,
              carouselCategory: "upcoming",
            }));

          combinedMovies = [...onScreen, ...upcoming];
        }

        const moviesWithArtwork = await Promise.all(
          combinedMovies.map((movie) => addMovieArtwork(movie)),
        );

        if (!active) return;

        setMovies(moviesWithArtwork);
        setActiveIndex(0);
      } catch (error) {
        console.error("Failed to load carousel movies:", error);

        if (active) {
          setMovies([]);
        }
      }
    }

    loadCarouselData();

    return () => {
      active = false;
    };
  }, [category]);

  // Reset carousel when movies change
  useEffect(() => {
    setActiveIndex(0);
  }, [movies.length]);

  // Automatic sliding
  useEffect(() => {
    if (movies.length < 2) return undefined;

    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % movies.length);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [movies.length]);

  if (!movies.length) return null;

  const movie = movies[activeIndex];

  const moveTo = (index) => {
    setActiveIndex((index + movies.length) % movies.length);
  };

  // Age classification
  const certification = String(movie.finnish_certification || "")
    .trim()
    .toUpperCase();

  const ageInfo = ageStyles[certification];

  // KAVI content warnings
  const warnings = Array.isArray(movie.kavi_data?.warnings)
    ? movie.kavi_data.warnings
    : [];

  const backdropUrl = movie.backdrop_path
    ? `${TMDB_IMAGE_BASE}/w1280${movie.backdrop_path}`
    : null;

  const posterUrl = movie.poster_path
    ? `${TMDB_IMAGE_BASE}/w500${movie.poster_path}`
    : null;

  return (
    <section className="home-movie-carousel" aria-label="Featured movies">
      {/* Landscape backdrop */}
      {backdropUrl ? (
        <img
          key={`${movie.id}-backdrop`}
          className="home-carousel-image"
          src={backdropUrl}
          alt={movie.title || "Featured movie"}
        />
      ) : posterUrl ? (
        <div className="home-carousel-poster-fallback">
          <img className="home-carousel-poster-blur" src={posterUrl} alt="" />

          <img
            className="home-carousel-poster-main"
            src={posterUrl}
            alt={movie.title || "Movie poster"}
          />
        </div>
      ) : (
        <div className="home-carousel-image home-carousel-no-image" />
      )}

      {/* Dark overlay */}
      <div className="home-carousel-shade" />

      {/* Movie information */}
      <div className="home-carousel-copy" aria-live="polite">
        <p className="home-carousel-kicker">FEATURED AT RIO CINEMA</p>

        <span className={`home-carousel-category ${movie.carouselCategory}`}>
          {movie.carouselCategory === "upcoming" ? "UPCOMING" : "ON SCREEN"}
        </span>

        <h1>{movie.title || movie.original_title}</h1>

        <p className="home-carousel-overview">
          {movie.overview || "Discover this movie at Rio Cinema."}
        </p>

        {/* Finnish age classification */}
        <div
          className="home-carousel-age"
          title={ageInfo ? ageInfo.label : "Age classification not available"}
        >
          <div
            className="home-carousel-age-circle"
            style={{
              color: ageInfo ? ageInfo.color : "#adb5bd",
              fontSize:
                certification === "12" || certification === "16"
                  ? "27px"
                  : "24px",
            }}
          >
            {ageInfo ? certification : "N/A"}
          </div>

          <span>
            {ageInfo ? ageInfo.label : "Age classification not available"}
          </span>
        </div>

        {/* KAVI content information - uniform crystal grey */}
        <div className="home-carousel-content">
          <div className="home-carousel-content-title">Content information</div>

          {warnings.length > 0 ? (
            <div className="home-carousel-warnings">
              {warnings.map((warning, index) => {
                const warningText = getWarningText(warning);

                if (!warningText) return null;

                return (
                  <span
                    key={index}
                    className="home-carousel-warning-badge movie-content-badge"
                  >
                    {warningText}
                  </span>
                );
              })}
            </div>
          ) : (
            <span className="home-carousel-no-warnings">Not available</span>
          )}
        </div>

        {/* Movie button */}
        {movie.carouselCategory === "on-screen" ? (
          <Link
            className="home-carousel-details"
            to={`/movies/${movie.tmdb_id || movie.id}`}
          >
            BUY TICKET
          </Link>
        ) : (
          <UpcomingMovieReminderButton
            movieId={movie.tmdb_id || movie.id}
            className="home-carousel-details"
          />
        )}
      </div>

      {/* Navigation */}
      {movies.length > 1 && (
        <>
          <button
            className="home-carousel-arrow home-carousel-prev"
            type="button"
            aria-label="Previous featured movie"
            onClick={() => moveTo(activeIndex - 1)}
          >
            ‹
          </button>

          <button
            className="home-carousel-arrow home-carousel-next"
            type="button"
            aria-label="Next featured movie"
            onClick={() => moveTo(activeIndex + 1)}
          >
            ›
          </button>

          <div
            className="home-carousel-dots"
            aria-label="Choose featured movie"
          >
            {movies.map((item, index) => (
              <button
                key={`${item.tmdb_id || item.id}-${item.carouselCategory}`}
                type="button"
                className={index === activeIndex ? "active" : ""}
                aria-label={`Show ${item.title || item.original_title}`}
                aria-current={index === activeIndex ? "true" : undefined}
                onClick={() => moveTo(index)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
