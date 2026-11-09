// src/components/MovieList.jsx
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
    <div className="row row-cols-1 row-cols-md-3 g-4">
      {movies.map((movie) => (
        <MovieCard key={movie.id} movie={movie} category={category} />
      ))}
    </div>
  );
}
