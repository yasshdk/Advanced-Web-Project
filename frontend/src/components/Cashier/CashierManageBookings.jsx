import React, { useEffect, useState } from "react";

import {
  fetchNowPlayingMovies,
  fetchMovieShowtimes,
} from "../../../services/api";

import { payAndConfirmCashierReservation } from "../../../services/cashierApi";

import CashierMovieList from "./CashierMovieList";
import ShowtimeSelector from "../ShowtimeSelector";
import CashierSeatSelector from "./CashierSeatSelector";

import "./cashier.css";

export default function CashierManageBookings() {
  const [movies, setMovies] = useState([]);
  const [moviesLoading, setMoviesLoading] = useState(true);
  const [moviesError, setMoviesError] = useState("");

  const [movie, setMovie] = useState(null);
  const [selectedAuditorium, setSelectedAuditorium] = useState("");

  const [showtimes, setShowtimes] = useState([]);
  const [showtimesLoading, setShowtimesLoading] = useState(false);
  const [showtimesError, setShowtimesError] = useState("");

  const [selectedShowtime, setSelectedShowtime] = useState(null);
  const [showSeatModal, setShowSeatModal] = useState(false);

  const [reservation, setReservation] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [showPaymentForm, setShowPaymentForm] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [externalReference, setExternalReference] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function loadMovies() {
      try {
        setMoviesLoading(true);
        setMoviesError("");

        const data = await fetchNowPlayingMovies();

        if (mounted) {
          setMovies(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (mounted) {
          setMoviesError(err.message || "Failed to load movies.");
        }
      } finally {
        if (mounted) setMoviesLoading(false);
      }
    }

    loadMovies();

    return () => {
      mounted = false;
    };
  }, []);

  function getMovieId(selectedMovie) {
    return selectedMovie?.tmdbId ?? selectedMovie?.tmdb_id ?? selectedMovie?.id;
  }

  async function loadShowtimes(movieId, auditoriumId = null) {
    if (!movieId) {
      setShowtimesError("This movie does not have a valid movie ID.");
      return;
    }

    try {
      setShowtimesLoading(true);
      setShowtimesError("");
      setShowtimes([]);

      const data = await fetchMovieShowtimes(movieId, auditoriumId || null);

      setShowtimes(Array.isArray(data) ? data : []);
    } catch (err) {
      setShowtimesError(err.message || "Failed to load showtimes.");
    } finally {
      setShowtimesLoading(false);
    }
  }

  async function chooseMovie(selectedMovie) {
    // Close the theater selector when clicking the same movie.
    if (
      movie &&
      String(getMovieId(movie)) === String(getMovieId(selectedMovie))
    ) {
      setMovie(null);
      setSelectedAuditorium("");
      setShowtimes([]);
      resetCurrentBooking();
      return;
    }

    setMovie(selectedMovie);
    setSelectedAuditorium("");
    resetCurrentBooking();

    await loadShowtimes(getMovieId(selectedMovie));
  }

  async function handleAuditoriumChange(event) {
    const auditoriumId = event.target.value;

    setSelectedAuditorium(auditoriumId);
    resetCurrentBooking();

    await loadShowtimes(getMovieId(movie), auditoriumId || null);
  }

  function resetCurrentBooking() {
    setSelectedShowtime(null);
    setShowSeatModal(false);
    setReservation(null);
    setSelectedSeats([]);
    setShowPaymentForm(false);
    setPaymentMethod("cash");
    setExternalReference("");
    setPaymentConfirmed(false);
    setError("");
    setResult(null);
  }

  function chooseShowtime(showtime) {
    setSelectedShowtime(showtime);
    setReservation(null);
    setSelectedSeats([]);
    setShowPaymentForm(false);
    setPaymentMethod("cash");
    setExternalReference("");
    setPaymentConfirmed(false);
    setError("");
    setResult(null);
    setShowSeatModal(true);
  }

  // CashierSeatSelector must return:
  // { reservationGroupId, customerEmail, seatNumbers }
  function handleReservationSeatsSelected(selection) {
    if (!selection || !selection.reservationGroupId) {
      setError("Please search for and select an existing reservation.");
      return;
    }

    const seats = Array.isArray(selection.seatNumbers)
      ? selection.seatNumbers.map(String)
      : [];

    if (seats.length === 0) {
      setError("Please select at least one seat.");
      return;
    }

    setReservation({
      reservationGroupId: selection.reservationGroupId,
      customerEmail: selection.customerEmail || "",
      originalSeatNumbers: selection.originalSeatNumbers || [],
    });

    setSelectedSeats(seats);
    setError("");
    setShowPaymentForm(true);
  }

  async function handleCompletePayment(event) {
    event.preventDefault();

    if (!reservation?.reservationGroupId) {
      setError("No existing reservation has been selected.");
      return;
    }

    if (!selectedShowtime?.id && !selectedShowtime?.showtime_id) {
      setError("Please select a valid showtime.");
      return;
    }

    if (selectedSeats.length === 0) {
      setError("Please select at least one seat.");
      return;
    }

    if (!paymentConfirmed) {
      setError("Please confirm that payment has been received.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await payAndConfirmCashierReservation(
        reservation.reservationGroupId,
        {
          showtimeId: selectedShowtime.id ?? selectedShowtime.showtime_id,
          seatNumbers: selectedSeats,
          paymentMethod,
          customerEmail: reservation.customerEmail,
          externalReference: externalReference.trim() || null,
        },
      );

      setResult(response);
    } catch (err) {
      setError(err.message || "Failed to confirm the reservation.");
    } finally {
      setLoading(false);
    }
  }

  function handleBackToSeats() {
    setShowPaymentForm(false);
    setPaymentConfirmed(false);
    setError("");
  }

  function handleCloseModal() {
    if (loading) return;
    resetCurrentBooking();
  }

  function handleFinish() {
    resetCurrentBooking();
  }

  return (
    <div className="cashier-workspace">
      <header className="cashier-page-heading">
        <div>
          <h1>Manage Bookings</h1>
          <p>
            Find an existing customer reservation, change seats if needed, and
            accept payment at the cashier.
          </p>
        </div>
      </header>

      {/* Movie selection with theater and showtimes underneath selected movie */}
      <CashierMovieList
        movies={movies}
        loading={moviesLoading}
        error={moviesError}
        onSelectMovie={chooseMovie}
        selectedMovieId={getMovieId(movie)}
        selectedContent={
          <section className="cashier-panel">
            <h2>Showtimes for {movie?.title}</h2>

            <div className="cashier-auditorium-filter mb-4">
              <label
                htmlFor="manage-bookings-auditorium"
                className="form-label fw-bold text-warning"
              >
                📍 Select Theater:
              </label>

              <select
                id="manage-bookings-auditorium"
                className="form-select bg-dark text-light border-secondary"
                value={selectedAuditorium}
                onChange={handleAuditoriumChange}
                disabled={showtimesLoading}
              >
                <option value="">All Theaters</option>
                <option value="oulu-pohjola">Oulu: Pohjola Sali</option>
                <option value="oulu-revontuli">Oulu: Revontuli Studio</option>
                <option value="tampere-hervanta">
                  Tampere: Hervanta Arena
                </option>
                <option value="tampere-koski">Tampere: Koski Studio</option>
              </select>
            </div>

            {showtimesError && (
              <div className="alert alert-danger">{showtimesError}</div>
            )}

            <ShowtimeSelector
              showtimes={showtimes}
              loading={showtimesLoading}
              selectedShowtimeId={selectedShowtime?.id}
              onSelectShowtime={chooseShowtime}
            />
          </section>
        }
      />

      {/* Seat selection and payment modal */}
      {showSeatModal && selectedShowtime && (
        <div
          className="modal fade show d-block cashier-sale-modal"
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manageBookingsModalTitle"
        >
          <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content bg-dark text-light">
              <div className="modal-header border-secondary">
                <div>
                  <h5 className="modal-title" id="manageBookingsModalTitle">
                    {result
                      ? "Reservation confirmed"
                      : showPaymentForm
                        ? "Complete reservation payment"
                        : "Find reservation and select seats"}
                  </h5>

                  <small className="text-secondary">
                    {movie?.title} | {selectedShowtime.start_time?.slice(0, 5)}
                  </small>
                </div>

                {!result && (
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={handleCloseModal}
                    disabled={loading}
                    aria-label="Close"
                  />
                )}
              </div>

              <div className="modal-body">
                {result ? (
                  <div className="text-center py-4">
                    <h4 className="text-success">
                      Reservation payment completed!
                    </h4>

                    <p>
                      The existing reservation has been updated and confirmed.
                    </p>

                    <p>
                      <strong>Customer:</strong>{" "}
                      {reservation?.customerEmail || "Not provided"}
                    </p>

                    <p>
                      <strong>Seats:</strong> {selectedSeats.join(", ")}
                    </p>

                    {result.totalAmount != null && (
                      <p>
                        <strong>Total:</strong>{" "}
                        {Number(result.totalAmount).toFixed(2)}{" "}
                        {result.currency?.toUpperCase() || "EUR"}
                      </p>
                    )}

                    <button
                      type="button"
                      className="btn btn-success mt-3"
                      onClick={handleFinish}
                    >
                      Finish
                    </button>
                  </div>
                ) : showPaymentForm ? (
                  <form onSubmit={handleCompletePayment}>
                    <h5 className="mb-3">Reservation summary</h5>

                    <p>
                      <strong>Movie:</strong> {movie?.title}
                    </p>

                    <p>
                      <strong>Customer:</strong> {reservation?.customerEmail}
                    </p>

                    <p>
                      <strong>Showtime:</strong>{" "}
                      {selectedShowtime.start_time?.slice(0, 5)}
                    </p>

                    <p>
                      <strong>Seats:</strong> {selectedSeats.join(", ")}
                    </p>

                    <p>
                      <strong>Number of tickets:</strong> {selectedSeats.length}
                    </p>

                    <hr className="border-secondary" />

                    <div className="mb-3">
                      <label
                        htmlFor="manageBookingPaymentMethod"
                        className="form-label"
                      >
                        Payment method
                      </label>

                      <select
                        id="manageBookingPaymentMethod"
                        className="form-select"
                        value={paymentMethod}
                        onChange={(event) => {
                          setPaymentMethod(event.target.value);
                          setPaymentConfirmed(false);
                        }}
                        disabled={loading}
                      >
                        <option value="cash">Cash</option>
                        <option value="card">Card terminal</option>
                      </select>
                    </div>

                    <div className="mb-3">
                      <label
                        htmlFor="manageBookingReference"
                        className="form-label"
                      >
                        Receipt / terminal reference (optional)
                      </label>

                      <input
                        id="manageBookingReference"
                        type="text"
                        className="form-control"
                        placeholder="Receipt or transaction reference"
                        value={externalReference}
                        onChange={(event) =>
                          setExternalReference(event.target.value)
                        }
                        disabled={loading}
                      />
                    </div>

                    <div className="form-check mb-3">
                      <input
                        id="manageBookingPaymentConfirmed"
                        type="checkbox"
                        className="form-check-input"
                        checked={paymentConfirmed}
                        onChange={(event) =>
                          setPaymentConfirmed(event.target.checked)
                        }
                        disabled={loading}
                      />

                      <label
                        htmlFor="manageBookingPaymentConfirmed"
                        className="form-check-label"
                      >
                        {paymentMethod === "cash"
                          ? "I confirm that I have received the cash payment."
                          : "I confirm that the card terminal approved the payment."}
                      </label>
                    </div>

                    {error && (
                      <div className="alert alert-danger" role="alert">
                        {error}
                      </div>
                    )}

                    <div className="d-flex justify-content-between gap-2">
                      <button
                        type="button"
                        className="btn btn-outline-light"
                        onClick={handleBackToSeats}
                        disabled={loading}
                      >
                        Back to seats
                      </button>

                      <button
                        type="submit"
                        className="btn btn-success"
                        disabled={loading || !paymentConfirmed}
                      >
                        {loading ? "Processing..." : "Confirm payment"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    {error && (
                      <div className="alert alert-danger" role="alert">
                        {error}
                      </div>
                    )}

                    <CashierSeatSelector
                      showtime={selectedShowtime}
                      onBack={handleCloseModal}
                      onSelectSeat={handleReservationSeatsSelected}
                    />
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
