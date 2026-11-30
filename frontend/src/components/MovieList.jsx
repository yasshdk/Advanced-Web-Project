import React from "react";
import MovieCard from "./MovieCard";

export default function MovieList({ movies, loading, category }) {
  if (loading) {
    return (
      <div className="text-center py-5">
        <p>Loading movies...</p>
      </div>
    );
  }

  return (
    <div className="movie-list-grid">
      {movies.map((movie) => (
        <div className="movie-list-grid-item" key={movie.id}>
          <MovieCard movie={movie} category={category} />
        </div>
      ))}
    </div>
  );
}
