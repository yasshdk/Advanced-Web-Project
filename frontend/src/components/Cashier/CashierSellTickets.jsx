import React, { useState, useEffect } from "react";

import {
  fetchNowPlayingMovies,
  fetchMovieShowtimes,
} from "../../../services/api";

import { createCashierBooking } from "../../../services/cashierApi";

import CashierMovieList from "./CashierMovieList";
import ShowtimeSelector from "../ShowtimeSelector";
import SeatSelection from "../SeatSelection";

import "./cashier.css";

export default function CashierSellTickets() {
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

  const [selectedSeats, setSelectedSeats] = useState([]);
  const [showPaymentForm, setShowPaymentForm] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [customerEmail, setCustomerEmail] = useState("");
  const [externalReference, setExternalReference] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  const [saleLoading, setSaleLoading] = useState(false);
  const [saleError, setSaleError] = useState("");
  const [saleResult, setSaleResult] = useState(null);

  // Load currently showing movies.
  useEffect(() => {
    let isMounted = true;

    async function loadMovies() {
      try {
        setMoviesLoading(true);
        setMoviesError("");

        const data = await fetchNowPlayingMovies();

        if (isMounted) {
          setMovies(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (isMounted) {
          setMoviesError(
            error.message || "Failed to load currently showing movies.",
          );
        }
      } finally {
        if (isMounted) {
          setMoviesLoading(false);
        }
      }
    }

    loadMovies();

    return () => {
      isMounted = false;
    };
  }, []);

  // Get the movie ID used by the API.
  function getMovieId(selectedMovie) {
    return selectedMovie?.tmdbId ?? selectedMovie?.tmdb_id ?? selectedMovie?.id;
  }

  // Load showtimes for a movie and optionally an auditorium.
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
    } catch (error) {
      setShowtimesError(error.message || "Failed to load showtimes.");
    } finally {
      setShowtimesLoading(false);
    }
  }

  // Select a movie.
  async function chooseMovie(selectedMovie) {
    // Clicking the already selected movie closes its theater section.
    if (
      movie &&
      String(getMovieId(movie)) === String(getMovieId(selectedMovie))
    ) {
      setMovie(null);
      setShowtimes([]);
      setSelectedAuditorium("");
      setSelectedShowtime(null);
      setShowSeatModal(false);
      setSelectedSeats([]);
      setShowPaymentForm(false);
      setSaleError("");
      setSaleResult(null);
      return;
    }

    setMovie(selectedMovie);
    setSelectedAuditorium("");
    setSelectedShowtime(null);
    setShowSeatModal(false);

    setSelectedSeats([]);
    setShowPaymentForm(false);
    setSaleError("");
    setSaleResult(null);

    setPaymentMethod("cash");
    setCustomerEmail("");
    setExternalReference("");
    setPaymentConfirmed(false);

    await loadShowtimes(getMovieId(selectedMovie));
  }

  // Filter showtimes by auditorium.
  async function handleAuditoriumChange(event) {
    const auditoriumId = event.target.value;

    setSelectedAuditorium(auditoriumId);
    setSelectedShowtime(null);
    setSelectedSeats([]);
    setShowSeatModal(false);
    setShowPaymentForm(false);
    setSaleError("");
    setSaleResult(null);

    await loadShowtimes(getMovieId(movie), auditoriumId || null);
  }

  // Select a showtime and reset the sale form.
  function chooseShowtime(showtime) {
    setSelectedShowtime(showtime);
    setSelectedSeats([]);
    setShowPaymentForm(false);

    setPaymentMethod("cash");
    setCustomerEmail("");
    setExternalReference("");
    setPaymentConfirmed(false);

    setSaleError("");
    setSaleResult(null);
    setShowSeatModal(true);
  }

  // Normalize selected seats.
  function handleSeatsSelected(seats) {
    const seatList = Array.isArray(seats) ? seats : [seats];

    const seatNumbers = seatList
      .map((seat) => {
        if (typeof seat === "string" || typeof seat === "number") {
          return String(seat);
        }

        if (seat && typeof seat === "object") {
          return (
            seat.seat_number ??
            seat.seatNumber ??
            seat.number ??
            seat.label ??
            null
          );
        }

        return null;
      })
      .filter(Boolean);

    if (seatNumbers.length === 0) {
      setSaleError("Please select at least one valid seat.");
      return;
    }

    setSelectedSeats(seatNumbers);
    setSaleError("");
    setShowPaymentForm(true);
  }

  // Complete cashier sale.
  async function handleCompleteSale(event) {
    event.preventDefault();

    if (!selectedShowtime?.id && !selectedShowtime?.showtime_id) {
      setSaleError("Please select a valid showtime.");
      return;
    }

    if (selectedSeats.length === 0) {
      setSaleError("Please select at least one seat.");
      return;
    }

    if (!paymentConfirmed) {
      setSaleError("Please confirm that the payment has been received.");
      return;
    }

    try {
      setSaleLoading(true);
      setSaleError("");

      const result = await createCashierBooking({
        showtimeId: selectedShowtime.id ?? selectedShowtime.showtime_id,
        seatNumbers: selectedSeats,
        paymentMethod,
        customeremail: customerEmail.trim() || null,
        externalReference: externalReference.trim() || null,
      });

      setSaleResult(result);
    } catch (error) {
      setSaleError(error.message || "Failed to complete the sale.");
    } finally {
      setSaleLoading(false);
    }
  }

  // Return to seat selection.
  function handleBackToSeats() {
    setShowPaymentForm(false);
    setPaymentConfirmed(false);
    setSaleError("");
  }

  // Close the modal.
  function handleBackFromSeats() {
    if (saleLoading) return;

    setShowSeatModal(false);
    setSelectedSeats([]);
    setShowPaymentForm(false);
    setPaymentConfirmed(false);
    setSaleError("");
    setSaleResult(null);
  }

  // Finish a successful sale.
  function handleFinishSale() {
    setShowSeatModal(false);
    setSelectedSeats([]);
    setShowPaymentForm(false);
    setPaymentConfirmed(false);
    setSaleResult(null);
    setSaleError("");
    setSelectedShowtime(null);
  }

  // Theater and showtimes displayed underneath the selected movie.
  const selectedMovieContent = (
    <section className="cashier-panel">
      <h2>Showtimes for {movie?.title}</h2>

      <div className="cashier-auditorium-filter mb-4">
        <label
          htmlFor="cashier-auditorium-filter"
          className="form-label fw-bold text-warning"
        >
          📍 Select Theater:
        </label>

        <select
          id="cashier-auditorium-filter"
          className="form-select bg-dark text-light border-secondary"
          value={selectedAuditorium}
          onChange={handleAuditoriumChange}
          disabled={showtimesLoading}
        >
          <option value="">All Theaters</option>
          <option value="oulu-pohjola">Oulu: Pohjola Sali</option>
          <option value="oulu-revontuli">Oulu: Revontuli Studio</option>
          <option value="tampere-hervanta">Tampere: Hervanta Arena</option>
          <option value="tampere-koski">Tampere: Koski Studio</option>
        </select>
      </div>

      {showtimesError && <p className="error">{showtimesError}</p>}

      <ShowtimeSelector
        showtimes={showtimes}
        loading={showtimesLoading}
        selectedShowtimeId={selectedShowtime?.id}
        onSelectShowtime={chooseShowtime}
      />
    </section>
  );

  return (
    <div className="cashier-workspace">
      <header className="cashier-page-heading">
        <div>
          <h1>Sell Tickets</h1>
          <p>
            Select a movie, theater, screening and seats for a walk-in customer.
          </p>
        </div>
      </header>

      {/* Movie selection with theater section underneath selected movie */}
      <CashierMovieList
        movies={movies}
        loading={moviesLoading}
        error={moviesError}
        onSelectMovie={chooseMovie}
        selectedMovieId={getMovieId(movie)}
        selectedContent={selectedMovieContent}
      />

      {/* Seat selection and payment modal */}
      {showSeatModal && selectedShowtime && (
        <div
          className="modal fade show d-block cashier-sale-modal"
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cashierSeatModalTitle"
        >
          <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content bg-dark text-light">
              <div className="modal-header border-secondary">
                <div>
                  <h5 className="modal-title" id="cashierSeatModalTitle">
                    {saleResult
                      ? "Sale completed"
                      : showPaymentForm
                        ? "Complete payment"
                        : "Select seats"}
                  </h5>

                  <small className="text-secondary">
                    {movie?.title} | {selectedShowtime.start_time?.slice(0, 5)}
                  </small>
                </div>

                {!saleResult && (
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={handleBackFromSeats}
                    disabled={saleLoading}
                    aria-label="Close"
                  />
                )}
              </div>

              <div className="modal-body">
                {/* Successful sale */}
                {saleResult ? (
                  <div className="text-center py-4">
                    <h4 className="text-success">Ticket sale completed!</h4>

                    <p>
                      The payment and booking records were saved successfully.
                    </p>

                    <p>
                      <strong>Seats:</strong> {selectedSeats.join(", ")}
                    </p>

                    {saleResult.totalAmount != null && (
                      <p>
                        <strong>Total:</strong>{" "}
                        {Number(saleResult.totalAmount).toFixed(2)}{" "}
                        {saleResult.currency?.toUpperCase() || "EUR"}
                      </p>
                    )}

                    <button
                      type="button"
                      className="btn btn-success mt-3"
                      onClick={handleFinishSale}
                    >
                      Finish
                    </button>
                  </div>
                ) : showPaymentForm ? (
                  /* Payment form */
                  <form onSubmit={handleCompleteSale}>
                    <h5 className="mb-3">Sale summary</h5>

                    <p>
                      <strong>Movie:</strong> {movie?.title}
                    </p>

                    <p>
                      <strong>Showtime:</strong>{" "}
                      {selectedShowtime.start_time?.slice(0, 5)}
                    </p>

                    <p>
                      <strong>Selected seats:</strong>{" "}
                      {selectedSeats.join(", ")}
                    </p>

                    <p>
                      <strong>Number of tickets:</strong> {selectedSeats.length}
                    </p>

                    <hr className="border-secondary" />

                    <div className="mb-3">
                      <label
                        htmlFor="cashierPaymentMethod"
                        className="form-label"
                      >
                        Payment method
                      </label>

                      <select
                        id="cashierPaymentMethod"
                        className="form-select"
                        value={paymentMethod}
                        onChange={(event) => {
                          setPaymentMethod(event.target.value);
                          setPaymentConfirmed(false);
                        }}
                        disabled={saleLoading}
                      >
                        <option value="cash">Cash</option>
                        <option value="card">Card terminal</option>
                      </select>
                    </div>

                    <div className="mb-3">
                      <label
                        htmlFor="cashierCustomerEmail"
                        className="form-label"
                      >
                        Customer email (optional)
                      </label>

                      <input
                        id="cashierCustomerEmail"
                        type="email"
                        className="form-control"
                        placeholder="customer@example.com"
                        value={customerEmail}
                        onChange={(event) =>
                          setCustomerEmail(event.target.value)
                        }
                        disabled={saleLoading}
                      />
                    </div>

                    <div className="mb-3">
                      <label
                        htmlFor="cashierExternalReference"
                        className="form-label"
                      >
                        Receipt / terminal reference (optional)
                      </label>

                      <input
                        id="cashierExternalReference"
                        type="text"
                        className="form-control"
                        placeholder="Receipt or transaction reference"
                        value={externalReference}
                        onChange={(event) =>
                          setExternalReference(event.target.value)
                        }
                        disabled={saleLoading}
                      />
                    </div>

                    <div className="form-check mb-3">
                      <input
                        id="cashierPaymentConfirmed"
                        type="checkbox"
                        className="form-check-input"
                        checked={paymentConfirmed}
                        onChange={(event) =>
                          setPaymentConfirmed(event.target.checked)
                        }
                        disabled={saleLoading}
                      />

                      <label
                        htmlFor="cashierPaymentConfirmed"
                        className="form-check-label"
                      >
                        {paymentMethod === "cash"
                          ? "I confirm that I have received the cash payment."
                          : "I confirm that the card terminal approved the payment."}
                      </label>
                    </div>

                    {saleError && (
                      <div className="alert alert-danger" role="alert">
                        {saleError}
                      </div>
                    )}

                    <div className="d-flex justify-content-between gap-2">
                      <button
                        type="button"
                        className="btn btn-outline-light"
                        onClick={handleBackToSeats}
                        disabled={saleLoading}
                      >
                        Back to seats
                      </button>

                      <button
                        type="submit"
                        className="btn btn-success"
                        disabled={saleLoading || !paymentConfirmed}
                      >
                        {saleLoading ? "Processing..." : "Complete sale"}
                      </button>
                    </div>
                  </form>
                ) : (
                  /* Seat selection */
                  <>
                    {saleError && (
                      <div className="alert alert-danger" role="alert">
                        {saleError}
                      </div>
                    )}

                    <SeatSelection
                      showtime={selectedShowtime}
                      onBack={handleBackFromSeats}
                      onSelectSeat={handleSeatsSelected}
                      isCashier={true}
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
