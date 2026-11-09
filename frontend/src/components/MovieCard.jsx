// src/components/MovieCard.jsx
import React from "react";
import { Link } from "react-router-dom";

export default function MovieCard({ movie, category }) {
  const posterUrl = movie.poster_path
    ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
    : "https://via.placeholder.com/500x750?text=No+Image";

  const isUpcoming = category === "upcoming";

  return (
    <div className="col">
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

          <Link
            to={isUpcoming ? "#" : `/movies/${movie.id}`}
            onClick={(e) => {
              if (isUpcoming) {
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
            {isUpcoming ? "REMIND ME" : "BUY TICKET"}
          </Link>
        </div>
      </div>
    </div>
  );
}
