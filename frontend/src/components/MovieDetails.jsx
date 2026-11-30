import React, { useState, useEffect } from "react";
import { useLocation, useParams } from "react-router-dom";

import {
  fetchMovieDetails,
  fetchMovieShowtimes,
  createStripeCheckoutSession,
  checkAuthStatus,
  fetchUserProfileBookings,
} from "../../services/api";

import ShowtimeSelector from "../components/ShowtimeSelector";
import SeatSelection from "../components/SeatSelection";
import TicketConfirmation from "../components/TicketConfirmation";

export default function MovieDetails() {
  const { id } = useParams();
  const location = useLocation();

  const [movieData, setMovieData] = useState(null);
  const [showtimes, setShowtimes] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedAuditorium, setSelectedAuditorium] = useState("");

  const [selectedShowtime, setSelectedShowtime] = useState(null);
  const [selectedSeat, setSelectedSeat] = useState(null);
  const [checkoutStep, setCheckoutStep] = useState("showtimes");
  const [user, setUser] = useState(null);
  const [loyalty, setLoyalty] = useState({
    ticketCount: 0,
    rewardsAvailable: 0,
  });

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoading(true);

      try {
        const [detailsData, showtimesData] = await Promise.all([
          fetchMovieDetails(id),
          fetchMovieShowtimes(id, selectedAuditorium || null),
        ]);

        if (isMounted) {
          setMovieData(detailsData);
          setShowtimes(showtimesData);
        }
      } catch (err) {
        console.error("Error loading movie details and showtimes:", err);

        if (isMounted) {
          setMovieData(null);
          setShowtimes([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [id, selectedAuditorium]);

  useEffect(() => {
    async function loadUser() {
      try {
        const authData = await checkAuthStatus();

        if (authData && (authData.email || authData.user)) {
          setUser(authData.user || authData);

          try {
            const bookingsData = await fetchUserProfileBookings();

            setLoyalty(
              bookingsData.loyalty || {
                ticketCount: 0,
                rewardsAvailable: 0,
              },
            );
          } catch (loyaltyError) {
            console.error("Could not load loyalty information:", loyaltyError);
          }
        }
      } catch (err) {
        console.error("User not logged in", err);
      }
    }

    loadUser();
  }, []);

  const handleTheaterChange = (event) => {
    const value = event.target.value;

    setSelectedAuditorium(value);
    setSelectedShowtime(null);
    setSelectedSeat(null);
    setCheckoutStep("showtimes");
  };

  const handleSeatSelected = (seatNumber) => {
    setSelectedSeat(seatNumber);
    setCheckoutStep("confirmation");
  };

  // Pay Now: receive the complete booking details from TicketConfirmation.
  const handlePayment = async (paymentData) => {
    try {
      const { email, seats, adultCount, childrenCount } = paymentData || {};

      const seatNumbers = (
        Array.isArray(seats) ? seats : seats ? Object.values(seats) : []
      ).map(Number);

      if (!email || !email.trim()) {
        throw new Error("A valid customer email is required.");
      }

      if (
        seatNumbers.length === 0 ||
        seatNumbers.some((seat) => !Number.isInteger(seat) || seat <= 0)
      ) {
        throw new Error("Please select valid seats.");
      }

      if (!selectedShowtime) {
        throw new Error("Please select a showtime.");
      }

      const showtimeId = selectedShowtime.id || selectedShowtime.showtime_id;

      if (!showtimeId) {
        throw new Error("Showtime information is missing.");
      }

      const basePrice = Number(selectedShowtime.price);

      if (!Number.isFinite(basePrice) || basePrice <= 0) {
        throw new Error("Invalid ticket price.");
      }

      const data = await createStripeCheckoutSession({
        movieTitle: movieData?.details?.title || "Movie",
        showtimeId,
        seatNumbers,
        customerEmail: email.trim(),
        basePrice,
        adultCount: Number(adultCount),
        childCount: Number(childrenCount),
      });

      if (!data.url) {
        throw new Error("Stripe did not return a checkout URL.");
      }

      window.location.href = data.url;
    } catch (err) {
      console.error("Payment initialization error:", err);
      throw new Error(err.message || "Failed to start checkout session.");
    }
  };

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

  const userEmail = user?.email || user?.user?.email || "";

  return (
    <div className="container py-4 text-light">
      {/* Movie Header */}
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

            <div className="d-flex gap-3 mb-3 flex-wrap">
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

      {/* Theater Selection */}
      <div className="card bg-dark border-secondary p-3 mb-4">
        <div className="row align-items-center">
          <div className="col-md-4">
            <label
              htmlFor="auditorium-filter"
              className="form-label fw-bold mb-0 text-warning"
            >
              📍 Select Theater:
            </label>
          </div>

          <div className="col-md-8">
            <select
              id="auditorium-filter"
              className="form-select bg-secondary text-light border-0"
              value={selectedAuditorium}
              onChange={handleTheaterChange}
            >
              <option value="">All Theaters</option>
              <option value="oulu-pohjola">Oulu: Pohjola Sali</option>
              <option value="oulu-revontuli">Oulu: Revontuli Studio</option>
              <option value="tampere-hervanta">Tampere: Hervanta Arena</option>
              <option value="tampere-koski">Tampere: Koski Studio</option>
            </select>
          </div>
        </div>
      </div>

      {/* STEP 1: Showtime Selection */}
      {checkoutStep === "showtimes" && (
        <ShowtimeSelector
          showtimes={showtimes}
          loading={loading}
          onSelectShowtime={(slot) => {
            setSelectedShowtime(slot);
            setCheckoutStep("seats");
          }}
          selectedShowtimeId={selectedShowtime?.id}
        />
      )}

      {location.state?.fromUpcoming && (
        <div className="card bg-dark border-secondary p-3 mb-4">
          <label
            htmlFor="upcoming-notify-email"
            className="form-label fw-bold text-warning mb-2"
          >
            Be the first to know when tickets go on sale
          </label>
          <input
            id="upcoming-notify-email"
            type="email"
            className="form-control bg-dark text-light border-secondary"
            placeholder="Email address"
            aria-label="Email address"
          />
          <small className="form-text text-muted mt-2">
            Email notifications coming soon.
          </small>
        </div>
      )}
      {/* STEP 2: Seat Selection */}
      {checkoutStep === "seats" && selectedShowtime && (
        <SeatSelection
          showtime={selectedShowtime}
          currentUserEmail={userEmail}
          onSelectSeat={handleSeatSelected}
          onBack={() => {
            setCheckoutStep("showtimes");
            setSelectedShowtime(null);
            setSelectedSeat(null);
          }}
        />
      )}

      {/* STEP 3: Ticket Confirmation */}
      {checkoutStep === "confirmation" && selectedShowtime && (
        <TicketConfirmation
          movie={details}
          showtime={selectedShowtime}
          seatNumber={selectedSeat}
          onPay={handlePayment}
          onBack={() => setCheckoutStep("seats")}
          user={user}
          loyalty={loyalty}
        />
      )}

      {/* TRAILER */}
      {trailer && (
        <div className="mb-5">
          <h3 className="mb-3 text-warning">Official Trailer</h3>

          <div className="ratio ratio-16x9 rounded shadow overflow-hidden border border-secondary">
            <iframe
              src={`https://www.youtube.com/embed/${trailer.key}`}
              title="Official Trailer"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {/* TOP CAST */}
      {cast && cast.length > 0 && (
        <div className="mb-5">
          <h3 className="mb-3 text-warning">Top Cast</h3>

          <div className="row g-3">
            {cast.slice(0, 6).map((actor) => (
              <div key={actor.id} className="col-6 col-md-4 col-lg-2">
                <div className="card bg-dark border-secondary h-100 text-center p-2">
                  {actor.profile_path ? (
                    <img
                      src={`https://image.tmdb.org/t/p/w185${actor.profile_path}`}
                      alt={actor.name}
                      className="img-fluid rounded mb-2"
                      style={{
                        height: "180px",
                        objectFit: "cover",
                      }}
                    />
                  ) : (
                    <div
                      className="bg-secondary text-light d-flex align-items-center justify-content-center rounded mb-2"
                      style={{ height: "180px" }}
                    >
                      No Image
                    </div>
                  )}

                  <h6 className="fw-bold mb-1 text-light small">
                    {actor.name}
                  </h6>

                  <p className="text-muted small mb-0 text-truncate">
                    {actor.character}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
