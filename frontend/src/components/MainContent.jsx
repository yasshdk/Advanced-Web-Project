import React, { useState, useEffect } from "react";
import { Link, useOutletContext } from "react-router-dom";
// Adjust this import to match how your API functions are named/imported
import { fetchNowPlayingMovies, fetchUpcomingMovies } from "../../services/api";

const cinemaScreens = [
  "Oulu · Pohjola Sali · 200 seats",
  "Oulu · Revontuli Studio · 100 seats",
  "Tampere · Hervanta Arena · 200 seats",
  "Tampere · Koski Studio · 100 seats",
];

function MovieCarousel({ onMovieDetails }) {
  const [featuredMovies, setFeaturedMovies] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([fetchNowPlayingMovies(), fetchUpcomingMovies()]).then(([nowPlayingData, upcomingData]) => {
      if (!active) return;
      const nowPlaying = Array.isArray(nowPlayingData) ? nowPlayingData : [];
      const upcoming = Array.isArray(upcomingData) ? upcomingData : [];
      const seen = new Set();
      const unique = (list) => list.filter((movie) => {
        const id = String(movie.id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      const featured = [
        ...unique(nowPlaying).slice(0, 4).map((movie) => ({ ...movie, carouselCategory: "on-screen" })),
        ...unique(upcoming).slice(0, 2).map((movie) => ({ ...movie, carouselCategory: "upcoming" })),
      ];
      setFeaturedMovies(featured);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (featuredMovies.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % featuredMovies.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [featuredMovies.length]);

  if (!featuredMovies.length) return null;

  const movie = featuredMovies[activeIndex];
  const image = movie.backdrop_path || movie.poster_path;
  const imageUrl = image ? `https://image.tmdb.org/t/p/w1280${image}` : "";
  const show = (index) => setActiveIndex((index + featuredMovies.length) % featuredMovies.length);

  return (
    <section className="home-movie-carousel" aria-label="Featured movies">
      {imageUrl && <img className="home-carousel-image" src={imageUrl} alt="" />}
      <div className="home-carousel-shade" />
      <div className="home-carousel-copy" aria-live="polite">
        <p className="booking-eyebrow">FEATURED AT RIO CINEMA</p>
        <span className={`home-carousel-category ${movie.carouselCategory === "upcoming" ? "upcoming" : "on-screen"}`}>
          {movie.carouselCategory === "upcoming" ? "UPCOMING" : "ON SCREEN"}
        </span>
        <h1>{movie.title || movie.original_title}</h1>
        <p>{movie.overview || "Discover this movie at Rio Cinema."}</p>
        <button className="home-carousel-details" type="button" onClick={() => onMovieDetails(movie)}>View Details</button>
      </div>
      {featuredMovies.length > 1 && <>
        <button className="home-carousel-arrow home-carousel-prev" type="button" aria-label="Previous featured movie" onClick={() => show(activeIndex - 1)}>‹</button>
        <button className="home-carousel-arrow home-carousel-next" type="button" aria-label="Next featured movie" onClick={() => show(activeIndex + 1)}>›</button>
        <div className="home-carousel-dots" aria-label="Choose featured movie">
          {featuredMovies.map((item, index) => <button key={item.id} type="button" className={index === activeIndex ? "active" : ""} aria-label={`Show ${item.title || item.original_title}`} aria-current={index === activeIndex ? "true" : undefined} onClick={() => show(index)} />)}
        </div>
      </>}
    </section>
  );
}

function UpcomingMoviesPreview({ onScreenMovies }) {
  const [upcomingMovies, setUpcomingMovies] = useState([]);

  useEffect(() => {
    let active = true;
    fetchUpcomingMovies().then((data) => {
      if (active) setUpcomingMovies(Array.isArray(data) ? data : []);
    });
    return () => { active = false; };
  }, []);

  const onScreenIds = new Set(onScreenMovies.map((movie) => String(movie.id)));
  const movies = upcomingMovies.filter((movie) => !onScreenIds.has(String(movie.id))).slice(0, 3);

  if (!movies.length) return null;

  return (
    <section className="home-upcoming-section">
      <div className="home-section-heading">
        <div><p className="booking-eyebrow">COMING SOON</p><h2>Upcoming Movies</h2></div>
        <Link to="/movies/upcoming" className="home-section-link">See all upcoming movies →</Link>
      </div>
      <div className="home-upcoming-grid">
        {movies.map((movie) => (
          <Link className="home-upcoming-card" to="/movies/upcoming" key={movie.id}>
            {movie.poster_path && <img src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`} alt={`${movie.title || movie.original_title} poster`} loading="lazy" />}
            <div><h3>{movie.title || movie.original_title}</h3><p>{movie.release_date ? `Release date: ${movie.release_date}` : "Coming soon"}</p></div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function MainContent({ category }) {
  const { selectedScreen = "all", setSelectedScreen } = useOutletContext() || {};
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMovie, setSelectedMovie] = useState(null);

  useEffect(() => {
    if (!selectedMovie) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setSelectedMovie(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [selectedMovie]);

  useEffect(() => {
    async function loadMovies() {
      setLoading(true);
      try {
        if (category === "upcoming") {
          const [upcoming, onScreen] = await Promise.all([
            fetchUpcomingMovies(),
            fetchNowPlayingMovies(),
          ]);
          const safeUpcoming = Array.isArray(upcoming) ? upcoming : [];
          const safeOnScreen = Array.isArray(onScreen) ? onScreen : [];
          const onScreenIds = new Set(safeOnScreen.map((movie) => String(movie.id)));
          setMovies(safeUpcoming.filter((movie) => !onScreenIds.has(String(movie.id))));
        } else {
          const data = await fetchNowPlayingMovies();
          setMovies(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        console.error("Failed to load movies:", error);
      } finally {
        setLoading(false);
      }
    }
    loadMovies();
  }, [category]); // Re-runs every time the route category changes

  const titleText =
    category === "upcoming" ? "Upcoming Movies" : "Now Playing in Rio Cinema";
  const screenMovies = movies.slice(0, 4);
  const displayedMovies = (category === "upcoming" ? movies : screenMovies)
    .map((movie, screenIndex) => ({ movie, screenIndex }))
    .filter(({ screenIndex }) => category === "upcoming" || selectedScreen === "all" || ["oulu-pohjola", "oulu-revontuli", "tampere-hervanta", "tampere-koski"][screenIndex] === selectedScreen);

  return (
    <main>
      {!category && <MovieCarousel onMovieDetails={setSelectedMovie} />}
      <div className="cinema-curtain-banner">
        <h2>{titleText}</h2>
        <p>
          {category === "upcoming"
            ? "Discover what is coming soon to our screens."
            : "Explore the latest movies on screen today."}
        </p>
      </div>

      {category === "upcoming" && <div className="container upcoming-back-row">
        <Link to="/movies/on-screen" className="upcoming-back-button" onClick={() => setSelectedScreen?.("all")}>Back to all on-screen movies</Link>
      </div>}

      <div className="container py-4">
        {category !== "upcoming" && <div className="home-section-heading home-now-playing-heading">
          <div><p className="booking-eyebrow">NOW PLAYING</p><h2>On Screen</h2></div>
          <Link to="/movies/on-screen" className="home-section-link" onClick={() => setSelectedScreen?.("all")}>See all on-screen movies →</Link>
        </div>}
        {loading ? (
          <div className="text-center py-5">
            <p>Loading movies...</p>
          </div>
        ) : (
          <div className={`row row-cols-1 row-cols-md-3 g-4 ${category !== "upcoming" ? "on-screen-movie-grid" : ""} ${selectedScreen !== "all" && category !== "upcoming" ? "single-screen-movie" : ""}`}>
            {displayedMovies.map(({ movie, screenIndex }) => {
              const posterUrl = movie.poster_path
                ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
                : "https://via.placeholder.com/500x750?text=No+Image";

              return (
                <div className="col" key={movie.id}>
                  <div className="card h-100 shadow-sm">
                    <div className="movie-poster-wrap">
                      <img
                        src={posterUrl}
                        className="card-img-top"
                        alt={movie.title}
                        style={{ height: "400px", objectFit: "cover" }}
                      />
                      {category !== "upcoming" && <div className="movie-poster-showtime">
                        <span>{cinemaScreens[screenIndex]}</span>
                        <span>6:00 PM</span>
                      </div>}
                    </div>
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
                      <button className="btn btn-outline-primary mt-auto" type="button" onClick={() => setSelectedMovie(movie)}>
                        View Details
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {!category && <UpcomingMoviesPreview onScreenMovies={movies} />}
      {selectedMovie && (
        <div className="movie-modal-backdrop" onClick={() => setSelectedMovie(null)}>
          <section className="movie-modal" role="dialog" aria-modal="true" aria-labelledby="movie-modal-title" onClick={(event) => event.stopPropagation()}>
            <button className="movie-modal-close" type="button" aria-label="Close movie details" onClick={() => setSelectedMovie(null)}>×</button>
            {selectedMovie.backdrop_path && <img className="movie-modal-backdrop-image" src={`https://image.tmdb.org/t/p/w1280${selectedMovie.backdrop_path}`} alt="" />}
            <div className="movie-modal-content">
              <p className="movie-modal-kicker">{selectedMovie.carouselCategory === "upcoming" || category === "upcoming" ? "Coming Soon" : "Now Showing"}</p>
              <h2 id="movie-modal-title">{selectedMovie.title || selectedMovie.original_title}</h2>
              <div className="movie-modal-meta">
                {selectedMovie.release_date && <span>Release date: {selectedMovie.release_date}</span>}
                {Number.isFinite(selectedMovie.vote_average) && <span>★ {selectedMovie.vote_average.toFixed(1)} / 10 ({selectedMovie.vote_count || 0} votes)</span>}
                {selectedMovie.original_language && <span>Language: {selectedMovie.original_language.toUpperCase()}</span>}
              </div>
              <h3>Overview</h3>
              <p className="movie-modal-overview">{selectedMovie.overview || "No overview is available for this movie."}</p>
              <button className="btn btn-outline-primary" type="button" onClick={() => setSelectedMovie(null)}>Close</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
