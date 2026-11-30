import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createSeatReservation } from "../../services/api";
import AgeVerification from "./AgeVerification";

export default function TicketConfirmation({
  movie = {},
  showtime = {},
  seatNumber,
  onPay,
  onBack,
  user = null,
  loyalty = {},
}) {
  const isLoggedIn = Boolean(user && user.email);

  const requiresAgeVerification = movie.requires_age_verification === true;
  const requiredAge = Number(movie.finnish_certification);

  const [ageVerified, setAgeVerified] = useState(false);
  const [ageDenied, setAgeDenied] = useState(false);

  const [email, setEmail] = useState(user?.email || "");
  const [childrenCount, setChildrenCount] = useState(0);
  const [bookingError, setBookingError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();

  // Normalize selected seats
  const seatsArray = Array.isArray(seatNumber)
    ? seatNumber
    : seatNumber
      ? [seatNumber]
      : [];

  const totalTickets = seatsArray.length || 1;
  const displaySeats = seatsArray.join(", ");

  const validateEmail = (emailStr) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr);
  };

  const isEmailValid = isLoggedIn || validateEmail(email);

  const formatReadableDate = (dateString) => {
    if (!dateString) return "";

    const parts = String(dateString).slice(0, 10).split("-");
    if (parts.length !== 3) return dateString;

    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);

    const dateObj = new Date(year, month, day);
    if (isNaN(dateObj.getTime())) return dateString;

    return dateObj.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const handleChildrenChange = (e) => {
    const val = parseInt(e.target.value, 10);

    if (isNaN(val) || val < 0) {
      setChildrenCount(0);
    } else if (val > totalTickets) {
      setChildrenCount(totalTickets);
    } else {
      setChildrenCount(val);
    }
  };

  // --------------------------------------------------
  // TICKET PRICING
  // --------------------------------------------------

  const unitPrice = Number(showtime.price || 0);

  const adultCount = totalTickets - childrenCount;

  const adultTotal = adultCount * unitPrice;
  const childTotal = childrenCount * (unitPrice * 0.5);

  const regularTotal = adultTotal + childTotal;

  // Loyalty reward: 50% off one regular adult ticket.
  // Only registered customers can use loyalty rewards.
  const availableRewards = Number(loyalty?.rewardsAvailable || 0);

  const loyaltyDiscountAmount =
    isLoggedIn && availableRewards > 0 && regularTotal > 0
      ? Math.min(unitPrice * 0.5, regularTotal)
      : 0;

  const finalTotal = Math.max(0, regularTotal - loyaltyDiscountAmount);

  const calculatedTotalPrice = finalTotal.toFixed(2);

  // --------------------------------------------------
  // PAYMENT
  // --------------------------------------------------

  const handlePayClick = async (e) => {
    e.preventDefault();
    setBookingError("");

    const finalEmail = isLoggedIn ? user.email : email;

    if (validateEmail(finalEmail) && onPay) {
      try {
        setIsSubmitting(true);

        await onPay({
          email: finalEmail,
          seats: seatsArray,
          adultCount,
          childrenCount,
          totalPrice: calculatedTotalPrice,
        });
      } catch (err) {
        setBookingError(
          err.message || "Failed to process booking. Please try again.",
        );
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  // --------------------------------------------------
  // AGE VERIFICATION
  // --------------------------------------------------

  const handleAgeVerify = () => {
    setAgeVerified(true);
    setAgeDenied(false);
  };

  const handleAgeDeny = () => {
    setAgeDenied(true);
    setAgeVerified(false);
    navigate("/");
  };

  // --------------------------------------------------
  // RESERVE & PAY LATER
  // --------------------------------------------------

  const handleReserveClick = async () => {
    if (!isLoggedIn) return;

    setBookingError("");

    try {
      setIsSubmitting(true);

      await createSeatReservation({
        showtimeId: showtime.id || showtime.showtime_id,
        seatNumbers: seatsArray,
        adultCount,
        childCount: childrenCount,
        totalPrice: Number(calculatedTotalPrice),
      });

      navigate("/profile");
    } catch (err) {
      setBookingError(
        err.message || "Failed to reserve seat(s). Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // --------------------------------------------------
  // MOVIE POSTER
  // --------------------------------------------------

  const posterSrc =
    movie.poster_url ||
    (movie.poster_path
      ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
      : null);

  const payButtonText = isSubmitting
    ? "Processing..."
    : `Pay €${calculatedTotalPrice} & Proceed to Checkout`;

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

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
            📍 {showtime.auditorium_name} | 💺 Seat(s): {displaySeats} (
            {totalTickets} {totalTickets === 1 ? "Ticket" : "Tickets"})
          </div>

          {/* PRICE BREAKDOWN */}
          <div className="small mt-2">
            <div className="text-info fw-bold">
              Ticket total: €{regularTotal.toFixed(2)}
            </div>

            {childrenCount > 0 && (
              <div className="text-warning">Includes 50% child discount</div>
            )}

            {loyaltyDiscountAmount > 0 && (
              <div className="text-success fw-bold mt-1">
                🎁 Loyalty reward: -€
                {loyaltyDiscountAmount.toFixed(2)}
              </div>
            )}

            <div className="text-info fw-bold mt-1">
              Final total: €{calculatedTotalPrice}
            </div>

            {isLoggedIn && availableRewards > 0 && (
              <div className="text-success small mt-1">
                You have {availableRewards} loyalty{" "}
                {availableRewards === 1 ? "reward" : "rewards"} available.
              </div>
            )}
          </div>
        </div>
      </div>

      {requiresAgeVerification &&
        [16, 18].includes(requiredAge) &&
        !ageVerified && (
          <AgeVerification
            requiredAge={requiredAge}
            onVerify={handleAgeVerify}
            onDeny={handleAgeDeny}
          />
        )}

      <form onSubmit={handlePayClick}>
        {/* GUEST EMAIL */}
        {!isLoggedIn && (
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

        {/* CHILD TICKET SELECTOR */}
        <div className="mb-4">
          <div className="d-inline-block" style={{ maxWidth: "260px" }}>
            <label
              htmlFor="childrenCount"
              className="form-label text-light fw-bold"
            >
              Number of children (MAX {totalTickets})
            </label>

            <input
              type="number"
              id="childrenCount"
              min="0"
              max={totalTickets}
              className="form-control bg-secondary text-light border-0 shadow-none"
              value={childrenCount}
              onChange={handleChildrenChange}
            />
          </div>

          <div className="small text-light opacity-75 mt-1 d-flex flex-wrap align-items-center gap-2">
            <span>
              Adults: <strong>{adultCount}</strong> | Children:{" "}
              <strong>{childrenCount}</strong>
            </span>

            <span className="text-warning fst-italic">
              *(Children means 12 and younger — 50% off)*
            </span>
          </div>
        </div>

        {/* ACTION BUTTONS */}
        <div className="d-flex flex-wrap gap-2">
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
            className={`btn flex-grow-1 fw-bold py-2 text-light shadow-sm ${
              isEmailValid && !isSubmitting
                ? "ticket-pay-btn-active"
                : "ticket-pay-btn-disabled"
            }`}
            disabled={
              !isEmailValid ||
              isSubmitting ||
              (requiresAgeVerification && !ageVerified)
            }
          >
            {payButtonText}
          </button>

          {/* REGISTERED USERS: RESERVE SEATS */}
          {isLoggedIn && (
            <button
              type="button"
              className="btn btn-warning text-dark fw-bold px-4 py-2 shadow-sm"
              onClick={handleReserveClick}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Reserving..." : `Reserve Seat (${totalTickets})`}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
