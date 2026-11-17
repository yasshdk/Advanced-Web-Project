import React, { useState } from "react";

export default function TicketConfirmation({
  movie = {},
  showtime = {},
  seatNumber,
  onPay,
  onBack,
  user = null,
}) {
  const isLoggedIn = Boolean(user && user.email);
  const [email, setEmail] = useState(user?.email || "");
  const [bookingError, setBookingError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateEmail = (emailStr) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr);
  };

  const isEmailValid = isLoggedIn || validateEmail(email);

  const formatReadableDate = (dateString) => {
    if (!dateString) return "";
    const parts = dateString.split("-");
    if (parts.length !== 3) return dateString;

    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);

    const dateObj = new Date(year, month, day);
    if (isNaN(dateObj.getTime())) return dateString;

    const options = {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    };
    return dateObj.toLocaleDateString("en-US", options);
  };

  const handlePayClick = async (e) => {
    e.preventDefault();
    setBookingError("");
    const finalEmail = isLoggedIn ? user.email : email;

    if (validateEmail(finalEmail) && onPay) {
      try {
        setIsSubmitting(true);
        await onPay(finalEmail);
      } catch (err) {
        setBookingError(
          err.message || "Failed to process booking. Please try again.",
        );
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const posterSrc =
    movie.poster_url ||
    (movie.poster_path
      ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
      : null);

  const formattedPrice = Number(showtime.price || 0).toFixed(2);
  const buttonText = isSubmitting
    ? "Processing..."
    : `Pay €${formattedPrice} & Proceed to Checkout`;

  return (
    <div className="mb-5 p-4 bg-dark rounded shadow border border-secondary text-light">
      <h3 className="mb-3 text-light">Confirm Your Ticket</h3>

      {bookingError && (
        <div className="alert alert-danger py-2 small fw-bold text-center mb-4">
          ⚠️ {bookingError}
        </div>
      )}

      <div className="d-flex align-items-center gap-3 p-3 mb-4 rounded bg-black border border-secondary">
        {posterSrc && (
          <img
            src={posterSrc}
            alt={movie.title || "Movie Poster"}
            className="ticket-poster rounded shadow-sm border border-secondary"
          />
        )}
        <div>
          <h5 className="text-warning fw-bold mb-1">
            {movie.title || "Selected Movie"}
          </h5>
          <div className="small text-light opacity-75">
            📅 {formatReadableDate(showtime.show_date)} at ⏰{" "}
            {showtime.start_time?.slice(0, 5)}
          </div>
          <div className="small text-light opacity-75">
            📍 {showtime.auditorium_name} | 💺 Seat: {seatNumber}
          </div>
          <div className="small text-info fw-bold mt-1">
            💶 Price: €{formattedPrice}
          </div>
        </div>
      </div>

      <form onSubmit={handlePayClick}>
        {isLoggedIn ? (
          <div className="mb-3 p-3 bg-secondary bg-opacity-25 rounded border border-secondary">
            <div className="small text-light opacity-75">
              Booking as logged-in user:
            </div>
            <div className="text-warning fw-bold">📧 {user.email}</div>
          </div>
        ) : (
          <div className="mb-3">
            <label
              htmlFor="customerEmail"
              className="form-label text-light fw-bold"
            >
              Email Address <span className="text-danger">*</span>
            </label>
            <input
              type="email"
              id="customerEmail"
              className="form-control bg-secondary text-light border-0 shadow-none"
              placeholder="Enter your email for the ticket receipt..."
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {!isEmailValid && email.length > 0 && (
              <div className="text-danger small mt-1">
                Please enter a valid email format (e.g. name@domain.com).
              </div>
            )}
          </div>
        )}

        <div className="d-flex gap-2">
          {onBack && (
            <button
              type="button"
              className="btn btn-outline-secondary px-4"
              onClick={onBack}
              disabled={isSubmitting}
            >
              Back
            </button>
          )}
          <button
            type="submit"
            className={`btn w-100 fw-bold py-2 text-light shadow-sm ${
              isEmailValid && !isSubmitting
                ? "ticket-pay-btn-active"
                : "ticket-pay-btn-disabled"
            }`}
            disabled={!isEmailValid || isSubmitting}
          >
            {buttonText}
          </button>
        </div>
      </form>
    </div>
  );
}
