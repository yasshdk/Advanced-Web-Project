import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom"; // 1. Import Link here
// Adjust this import to match how your API functions are named/imported
import { fetchNowPlayingMovies, fetchUpcomingMovies } from "../../services/api";
import MovieCarousel from "./MovieCarousel";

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
      {/* 1. The banner comes first */}
      <div className="cinema-curtain-banner">
        <h2>{titleText}</h2>
        <p>
          {category === "upcoming"
            ? "Discover what is coming soon to our screens."
            : "Explore the latest movies on screen today."}
        </p>
      </div>

      {/* 2. The carousel is now always rendered here, right under the banner */}
      <MovieCarousel />

      {/* 3. The movie grid / loading state */}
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

                      {/* 2. Replaced <button> with <Link> targeting the dynamic route */}
                      <Link
                        to={`/movies/${movie.id}`}
                        className="btn btn-outline-primary mt-auto text-center text-decoration-none"
                      >
                        {category === "upcoming" ? "Remind Me" : "View Details"}
                      </Link>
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
