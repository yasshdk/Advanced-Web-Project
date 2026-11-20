import React, { useState, useEffect } from "react";
import { fetchNowPlayingMovies, fetchUpcomingMovies } from "../../services/api";
import MovieCarousel from "./MovieCarousel";
import MovieList from "../components/MovieList";
import logo2 from "../assets/logo2.png";
import atmosLogo from "../assets/atmos.png";
import OpeningHours from "./OpeningHours";

export default function MainContent({ category }) {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadMovies() {
      setLoading(true);
      setError(false);
      setMovies([]);

      try {
        const data =
          category === "upcoming"
            ? await fetchUpcomingMovies()
            : await fetchNowPlayingMovies();

        if (!Array.isArray(data)) {
          throw new Error("Invalid movie data received");
        }

        if (isMounted) {
          setMovies(data);
        }
      } catch (error) {
        console.error("Failed to load movies:", error);

        if (isMounted) {
          setError(true);
          setMovies([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadMovies();

    return () => {
      isMounted = false;
    };
  }, [category]);

  const titleText =
    category === "upcoming" ? "Upcoming Movies" : "Now Playing in Rio Cinema";

  return (
    <main>
      {/* 1. Curtain banner - outside the shared container */}
      <div className="cinema-curtain-banner">
        <div className="banner-content-wrapper">
          <div className="banner-text">
            <h2>{titleText}</h2>
            <p>
              {category === "upcoming"
                ? "Discover what is coming soon to our screens."
                : "Explore the latest movies on screen today."}
            </p>
          </div>

          <div className="banner-badges">
            <img
              src={atmosLogo}
              alt="Dolby Atmos"
              className="banner-atmos-logo"
            />

            <img
              src={logo2}
              alt="Family Owned & Operated"
              className="banner-family-badge"
            />
          </div>
        </div>
      </div>

      {/* 2. Shared container for carousel and movie content */}
      <div className="home-page-container">
        {/* Movie carousel */}
        <div className="home-carousel-wrapper">
          <div className="home-carousel-column">
            <MovieCarousel />
          </div>

          <div className="home-opening-hours">
            <OpeningHours />
          </div>
        </div>

        {/* Main movie content */}
        <div className="home-movie-list">
          {error ? (
            <div className="cinema-curtain-banner text-center" role="alert">
              <h4 className="fw-bold text-white">
                We're experiencing technical difficulties
              </h4>

              <p className="fw-bold text-white">
                Sorry, we couldn't load the movies at the moment. Please try
                again later or contact your nearest Rio Cinema.
              </p>

              <hr className="border-light" />

              <div className="row">
                <div className="col-md-6 mb-3">
                  <h5 className="fw-bold text-white">Rio Cinema Oulu</h5>

                  <p className="fw-bold text-white mb-1">
                    Kauppurienkatu 45, 90100 Oulu, Finland
                  </p>

                  <a href="tel:+358855423890" className="fw-bold text-white">
                    +358 8 5542 3890
                  </a>
                </div>

                <div className="col-md-6 mb-3">
                  <h5 className="fw-bold text-white">Rio Cinema Tampere</h5>

                  <p className="fw-bold text-white mb-1">
                    Hämeenkatu 27, 33100 Tampere, Finland
                  </p>

                  <a href="tel:+358226417520" className="fw-bold text-white">
                    +358 2 2641 7520
                  </a>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-warning fw-bold mt-3"
                onClick={() => window.location.reload()}
              >
                Try Again
              </button>
            </div>
          ) : (
            <MovieList movies={movies} loading={loading} category={category} />
          )}
        </div>
      </div>
    </main>
  );
}
