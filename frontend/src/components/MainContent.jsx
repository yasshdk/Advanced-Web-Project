// src/pages/MainContent.jsx
import React, { useState, useEffect } from "react";
import { fetchNowPlayingMovies, fetchUpcomingMovies } from "../../services/api";
import MovieCarousel from "./MovieCarousel";
import MovieList from "../components/MovieList";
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

      {/* 3. Movie grid container */}
      <div className="container py-4">
        <MovieList movies={movies} loading={loading} category={category} />
      </div>
    </main>
  );
}
