import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchCarouselMovies, fetchUpcomingMovies } from "../../services/api";

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

const ageStyles = {
  S: { color: "#8bd34b", label: "Suitable for all ages" },
  7: { color: "#fff000", label: "Allowed for ages 7+" },
  12: { color: "#ffc400", label: "Allowed for ages 12+" },
  16: { color: "#ffc400", label: "Allowed for ages 16+" },
  18: { color: "#ff1717", label: "Not permitted under 18" },
};

function uniqueById(movies) {
  const seen = new Set();

  return movies.filter((movie) => {
    const id = String(movie.tmdb_id || movie.id);
    if (!id || seen.has(id)) return false;

    seen.add(id);
    return true;
  });
}

export default function MovieCarousel({ category }) {
  const [movies, setMovies] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadCarouselData() {
      try {
        let combinedMovies = [];

        if (category === "upcoming") {
          const upcomingData = await fetchUpcomingMovies();

          combinedMovies = uniqueById(
            Array.isArray(upcomingData) ? upcomingData : [],
          )
            .filter((movie) => Boolean(movie.poster_path))
            .slice(0, 5)
            .map((movie) => ({
              ...movie,
              carouselCategory: "upcoming",
            }));
        } else {
          const [onScreenData, upcomingData] = await Promise.all([
            fetchCarouselMovies(),
            fetchUpcomingMovies(),
          ]);

          const onScreen = uniqueById(
            Array.isArray(onScreenData) ? onScreenData : [],
          )
            .filter((movie) => Boolean(movie.poster_path))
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
              (movie) =>
                Boolean(movie.poster_path) &&
                !onScreenIds.has(String(movie.tmdb_id || movie.id)),
            )
            .slice(0, 2)
            .map((movie) => ({
              ...movie,
              carouselCategory: "upcoming",
            }));

          combinedMovies = [...onScreen, ...upcoming];
        }

        if (!active) return;

        setMovies(combinedMovies);
        setActiveIndex(0);
      } catch (error) {
        console.error("Failed to load carousel movies:", error);
        if (active) setMovies([]);
      }
    }

    loadCarouselData();

    return () => {
      active = false;
    };
  }, [category]);

  useEffect(() => {
    if (movies.length < 2 || isPaused) return undefined;

    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % movies.length);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [movies.length, isPaused]);

  if (!movies.length) return null;

  const safeIndex = activeIndex % movies.length;
  const movie = movies[safeIndex];
  const movieId = movie.tmdb_id || movie.id;
  const movieTitle = movie.title || movie.original_title || "Untitled Movie";
  const posterUrl = `${TMDB_IMAGE_BASE}/w500${movie.poster_path}`;
  const isUpcoming = movie.carouselCategory === "upcoming";
  const linkState = isUpcoming ? { fromUpcoming: true } : undefined;

  const certification = String(
    movie.finnish_certification ||
      movie.certification ||
      movie.age_rating ||
      "",
  )
    .trim()
    .toUpperCase();
  const ageInfo = ageStyles[certification];

  return (
    <section
      className="home-movie-carousel"
      aria-label="Featured movies"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div
        className="home-carousel-blur-bg"
        style={{ backgroundImage: `url(${posterUrl})` }}
        aria-hidden="true"
      />
      <div className="home-carousel-stage">
        <Link
          className="home-carousel-poster-frame"
          to={`/movies/${movieId}`}
          state={linkState}
          aria-label={`View ${movieTitle}`}
        >
          <img
            key={`${movieId}-poster`}
            className="home-carousel-poster-img"
            src={posterUrl}
            alt={movieTitle}
          />
        </Link>

        <div className="home-carousel-info">
          <span
            className={`home-carousel-category ${
              isUpcoming ? "upcoming" : "on-screen"
            }`}
          >
            {isUpcoming ? "UPCOMING" : "ON SCREEN"}
          </span>

          <h2>{movieTitle}</h2>
        </div>

        <div className="home-carousel-right">
          <div
            className="home-carousel-age"
            title={ageInfo ? ageInfo.label : "Age classification not available"}
          >
            <span className="home-carousel-age-label">
              {ageInfo ? ageInfo.label : "Age classification not available"}
            </span>

            <div
              className="home-carousel-age-circle"
              style={{
                color: ageInfo ? ageInfo.color : "#adb5bd",
                fontSize:
                  certification === "12" || certification === "16"
                    ? "21px"
                    : "19px",
              }}
            >
              {ageInfo ? certification : "N/A"}
            </div>
          </div>

          <Link
            className="home-carousel-details"
            to={`/movies/${movieId}`}
            state={linkState}
          >
            {isUpcoming ? "View Details" : "Get Tickets"}
          </Link>
        </div>
      </div>

      {movies.length > 1 && (
        <div
          className="home-carousel-dots"
          role="tablist"
          aria-label="Choose slide"
        >
          {movies.map((item, idx) => {
            const itemId = item.tmdb_id || item.id;
            const itemTitle =
              item.title || item.original_title || `Slide ${idx + 1}`;
            return (
              <button
                key={itemId}
                type="button"
                className={idx === safeIndex ? "active" : ""}
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show ${itemTitle}`}
                aria-pressed={idx === safeIndex}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
