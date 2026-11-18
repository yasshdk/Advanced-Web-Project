import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchCarouselMovies, fetchUpcomingMovies } from "../../services/api";

function uniqueById(movies) {
  const seen = new Set();
  return movies.filter((movie) => {
    const id = String(movie.id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export default function MovieCarousel({ category }) {
  const [movies, setMovies] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadCarouselData() {
      try {
        if (category === "upcoming") {
          const upcomingData = await fetchUpcomingMovies();
          if (!active) return;

          const upcoming = uniqueById(
            Array.isArray(upcomingData) ? upcomingData : [],
          )
            .slice(0, 5)
            .map((movie) => ({ ...movie, carouselCategory: "upcoming" }));

          setMovies(upcoming);
        } else {
          const [onScreenData, upcomingData] = await Promise.all([
            fetchCarouselMovies(),
            fetchUpcomingMovies(),
          ]);
          if (!active) return;

          const onScreen = uniqueById(
            Array.isArray(onScreenData) ? onScreenData : [],
          )
            .slice(0, 4)
            .map((movie) => ({ ...movie, carouselCategory: "on-screen" }));
          const onScreenIds = new Set(
            onScreen.map((movie) => String(movie.id)),
          );

          const upcoming = uniqueById(
            Array.isArray(upcomingData) ? upcomingData : [],
          )
            .filter((movie) => !onScreenIds.has(String(movie.id)))
            .slice(0, 2)
            .map((movie) => ({ ...movie, carouselCategory: "upcoming" }));

          setMovies([...onScreen, ...upcoming]);
        }
      } catch (error) {
        console.error("Failed to load carousel movies:", error);
      }
    }

    loadCarouselData();

    return () => {
      active = false;
    };
  }, [category]); // <-- Notice [category] is added here so it re-runs when category changes

  // Reset index when movies change
  useEffect(() => {
    setActiveIndex(0);
  }, [movies.length]);

  useEffect(() => {
    if (movies.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % movies.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [movies.length]);

  if (!movies.length) return null;

  const movie = movies[activeIndex];
  const backdrop = movie.backdrop_path || movie.poster_path;
  const backdropUrl = backdrop
    ? `https://image.tmdb.org/t/p/w1280${backdrop}`
    : "";
  const moveTo = (index) =>
    setActiveIndex((index + movies.length) % movies.length);

  return (
    <section className="home-movie-carousel" aria-label="Featured movies">
      {backdropUrl && (
        <img className="home-carousel-image" src={backdropUrl} alt="" />
      )}
      <div className="home-carousel-shade" />
      <div className="home-carousel-copy" aria-live="polite">
        <p className="home-carousel-kicker">FEATURED AT RIO CINEMA</p>
        <span className={`home-carousel-category ${movie.carouselCategory}`}>
          {movie.carouselCategory === "upcoming" ? "UPCOMING" : "ON SCREEN"}
        </span>
        <h1>{movie.title || movie.original_title}</h1>
        <p className="home-carousel-overview">
          {movie.overview || "Discover this movie at Rio Cinema."}
        </p>
        <Link className="home-carousel-details" to={`/movies/${movie.id}`} state={movie.carouselCategory === "upcoming" ? { fromUpcoming: true } : undefined}>
          {movie.carouselCategory === "on-screen" ? "Buy Ticket" : "Notify Me"}
        </Link>
      </div>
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
                key={`${item.id}-${item.carouselCategory}`}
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
