import React from "react";
import "./cashier.css";

export default function CashierBookingDetails({
  booking,
  onModify,
  onCancel,
  canModify = false,
  canCancel = false,
}) {
  if (!booking)
    return (
      <p className="cashier-empty">Select a booking to view its details.</p>
    );
  const customer =
    booking.customerName ||
    booking.customer_name ||
    booking.email ||
    "Walk-in customer";
  const seats =
    booking.seats || booking.seatNumbers || booking.seat_numbers || [];
  const seatText = Array.isArray(seats) ? seats.join(", ") : String(seats);

  return (
    <section className="cashier-panel">
      <div className="cashier-panel__heading">
        <h2>Booking details</h2>
        <span
          className={`cashier-status cashier-status--${String(booking.status || "unknown").toLowerCase()}`}
        >
          {booking.status || "Unknown status"}
        </span>
      </div>
      <dl className="cashier-details">
        <div>
          <dt>Reference</dt>
          <dd>
            {booking.reference || booking.bookingReference || booking.id || "—"}
          </dd>
        </div>
        <div>
          <dt>Customer</dt>
          <dd>{customer}</dd>
        </div>
        <div>
          <dt>Movie</dt>
          <dd>{booking.movieTitle || booking.movie_title || "—"}</dd>
        </div>
        <div>
          <dt>Showtime</dt>
          <dd>{booking.showtimeLabel || booking.showtime || "—"}</dd>
        </div>
        <div>
          <dt>Seats</dt>
          <dd>{seatText || "—"}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{booking.total ?? booking.totalPrice ?? "—"}</dd>
        </div>
        <div>
          <dt>Payment</dt>
          <dd>{booking.paymentStatus || booking.payment_status || "—"}</dd>
        </div>
      </dl>
      <div className="cashier-actions">
        {canModify && (
          <button
            type="button"
            className="cashier-button cashier-button--secondary"
            onClick={() => onModify?.(booking)}
          >
            Modify booking
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            className="cashier-button cashier-button--danger"
            onClick={() => onCancel?.(booking)}
          >
            Cancel booking
          </button>
        )}
      </div>
    </section>
  );
}
