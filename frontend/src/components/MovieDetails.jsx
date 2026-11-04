// src/pages/MovieDetails.jsx
import React, { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { fetchMovieDetails, fetchMovieShowtimes } from "../../services/api";
import ShowtimeSelector from "../components/ShowtimeSelector";
import SeatSelection from "../components/SeatSelection"; // <--- Import SeatSelection

export default function MovieDetails() {
  const { id } = useParams();
  const [movieData, setMovieData] = useState(null);
  const [showtimes, setShowtimes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedShowtime, setSelectedShowtime] = useState(null); // <--- State for active popup

  const activeAuditorium = localStorage.getItem("selectedAuditorium") || "";

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setLoading(true);
      const [detailsData, showtimesData] = await Promise.all([
        fetchMovieDetails(id),
        fetchMovieShowtimes(id, activeAuditorium),
      ]);

      if (isMounted) {
        setMovieData(detailsData);
        setShowtimes(showtimesData);
        setLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, [id, activeAuditorium]);

  if (loading && !movieData) {
    return (
      <div className="text-center p-5 text-light">Loading movie details...</div>
    );
  }

  if (!movieData || !movieData.details) {
    return (
      <div className="text-center p-5 text-danger">
        Movie details not found.
      </div>
    );
  }

  const { details, cast, trailer } = movieData;

  return (
    <div className="container py-4 text-light">
      {/* Backdrop Header Section */}
      <div
        className="p-5 mb-4 rounded-3 position-relative"
        style={{
          backgroundImage: `linear-gradient(rgba(0,0,0,0.8), rgba(0,0,0,0.8)), url(https://image.tmdb.org/t/p/original${details.backdrop_path})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="row align-items-center">
          <div className="col-md-3">
            <img
              src={`https://image.tmdb.org/t/p/w500${details.poster_path}`}
              alt={details.title}
              className="img-fluid rounded shadow"
            />
          </div>
          <div className="col-md-9">
            <h1 className="display-5 fw-bold">{details.title}</h1>
            <p className="text-muted fst-italic">{details.tagline}</p>
            <p className="lead">{details.overview}</p>
            <div className="d-flex gap-3 mb-3">
              <span>
                <strong>Release Date:</strong> {details.release_date}
              </span>
              <span>
                <strong>Runtime:</strong> {details.runtime} mins
              </span>
              <span>
                <strong>Rating:</strong> ⭐ {details.vote_average}/10
              </span>
            </div>
            <div>
              {details.genres?.map((genre) => (
                <span key={genre.id} className="badge bg-secondary me-2">
                  {genre.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 🎟️ Showtime Selector Component */}
      <ShowtimeSelector
        showtimes={showtimes}
        loading={loading}
        onSelectShowtime={(slot) => setSelectedShowtime(slot)}
        selectedShowtimeId={selectedShowtime?.id}
      />

      {/* 💺 Seat Selection Popup (Appears right under showtimes when a slot is clicked) */}
      {selectedShowtime && (
        <SeatSelection
          showtime={selectedShowtime}
          onBack={() => setSelectedShowtime(null)}
        />
      )}

      {/* Trailer Section */}
      {trailer && (
        <div className="mb-5">
          <h3>Official Trailer</h3>
          <div className="ratio ratio-16x9 rounded overflow-hidden shadow">
            <iframe
              src={`https://www.youtube.com/embed/${trailer.key}`}
              title="Movie Trailer"
              allowFullScreen
            ></iframe>
          </div>
        </div>
      )}

      {/* Top Cast Section */}
      <div className="mb-5">
        <h3>Top Cast</h3>
        <div className="row g-3">
          {cast?.map((actor) => (
            <div
              key={actor.cast_id || actor.credit_id}
              className="col-6 col-md-2 text-center"
            >
              <img
                src={
                  actor.profile_path
                    ? `https://image.tmdb.org/t/p/w185${actor.profile_path}`
                    : "https://via.placeholder.com/185x278?text=No+Image"
                }
                alt={actor.name}
                className="img-fluid rounded mb-2"
                style={{ height: "150px", objectFit: "cover" }}
              />
              <h6 className="mb-0 text-truncate">{actor.name}</h6>
              <small className="text-muted text-truncate d-block">
                {actor.character}
              </small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
