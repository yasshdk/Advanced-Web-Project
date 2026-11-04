import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { fetchNowPlayingMovies, fetchUpcomingMovies } from "../../services/api";
import MovieCarousel from "./MovieCarousel";
import logo2 from "../assets/logo2.png";

export default function MainContent({ category }) {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMovies() {
      setLoading(true);
      try {
        const data =
          category === "upcoming"
            ? await fetchUpcomingMovies()
            : await fetchNowPlayingMovies();
        setMovies(data);
      } catch (error) {
        console.error("Failed to load movies:", error);
      } finally {
        setLoading(false);
      }
    }
    loadMovies();
  }, [category]);

  const titleText =
    category === "upcoming" ? "Upcoming Movies" : "Now Playing in Rio Cinema";

  return (
    <main>
      {/* 1. Curtain banner */}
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
          <img
            src={logo2}
            alt="Family Owned & Operated"
            className="banner-family-badge"
          />
        </div>
      </div>

      {/* 2. Movie carousel */}
      <MovieCarousel />

      {/* 3. Movie grid / loading state */}
      <div className="container py-4">
        {loading ? (
          <div className="text-center py-5">
            <p>Loading movies...</p>
          </div>
        ) : (
          <div className="row row-cols-1 row-cols-md-3 g-4">
            {movies.map((movie) => {
              const posterUrl = movie.poster_path
                ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
                : "https://via.placeholder.com/500x750?text=No+Image";

              return (
                <div className="col" key={movie.id}>
                  <div className="card h-100 shadow-sm">
                    <img
                      src={posterUrl}
                      className="card-img-top"
                      alt={movie.title}
                      style={{ height: "400px", objectFit: "cover" }}
                    />
                    <div className="card-body d-flex flex-column">
                      <h5 className="card-title">{movie.title}</h5>
                      <p className="card-text text-muted small mb-2">
                        Release Date: {movie.release_date}
                      </p>
                      <p className="card-text flex-grow-1">
                        {movie.overview
                          ? movie.overview.substring(0, 100) + "..."
                          : "No description available."}
                      </p>

                      {/* --- THIS IS THE BLOCK YOU ARE LOOKING FOR --- */}
                      <Link
                        to={
                          category === "upcoming" ? "#" : `/movies/${movie.id}`
                        }
                        onClick={(e) => {
                          if (category === "upcoming") {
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
                        {category === "upcoming" ? "REMIND ME" : "BUY TICKETS"}
                      </Link>
                      {/* --------------------------------------------- */}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
