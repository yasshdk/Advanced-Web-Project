// Import React hooks and routing utilities from React Router
import React, { useEffect, useState, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";

// Dynamically resolve API URL: uses Vite environment variable in production, falls back to localhost for development
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function Success() {
  // Extract URL search parameters (like session_id returned by Stripe)
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");

  // State hook to track status messages displayed to the user
  const [status, setStatus] = useState(
    "Verifying your payment and saving your booking...",
  );

  // State hook to track whether the booking is successfully confirmed
  const [isConfirmed, setIsConfirmed] = useState(false);

  // State hook to store the array of successfully booked seats returned by the backend
  const [confirmedBookings, setConfirmedBookings] = useState([]);

  // State hook to capture and display any errors (such as race-condition auto-refunds)
  const [error, setError] = useState(null);

  // 🛡️ Guard reference to prevent double-firing API requests in React Strict Mode
  const hasRequested = useRef(false);

  // useEffect hook runs once when the component loads if a session_id is present
  useEffect(() => {
    // Guard check: if no session ID is found in the URL query string, show an error
    if (!sessionId) {
      setError("No session ID found in the URL.");
      setStatus("Invalid session.");
      return;
    }

    // Prevent duplicate API requests in development / Strict Mode
    if (hasRequested.current) return;
    hasRequested.current = true;

    // Asynchronous function to verify payment and save multi-seat booking via backend API
    async function confirmBookingWithBackend() {
      try {
        // Send POST request to backend confirmation endpoint with the Stripe session ID
        const response = await fetch(`${API_BASE_URL}/api/bookings/confirm`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
          credentials: "include",
        });

        // Parse JSON response from the server
        const data = await response.json();

        // If the backend returns a non-ok status (e.g., race condition conflict / auto-refund triggered)
        if (!response.ok) {
          throw new Error(
            data.error || "Failed to confirm booking on the server.",
          );
        }

        // If successful: mark as confirmed, save bookings array, and update user message
        setIsConfirmed(true);
        setConfirmedBookings(data.bookings || []);

        // Format seat numbers nicely for the status text
        const seatListText = data.bookings
          ? data.bookings.map((b) => `#${b.seat_number}`).join(", ")
          : "";

        setStatus(
          `Payment successful! Your seats (${seatListText}) have been booked and saved successfully 🎉`,
        );
      } catch (err) {
        // Log confirmation error to console for debugging
        console.error("Confirmation error:", err);

        // Display exact error message from backend (e.g., automatic refund notice)
        setError(err.message);
        setStatus("Booking could not be completed.");
      }
    }

    // Trigger the confirmation function
    confirmBookingWithBackend();
  }, [sessionId]);

  return (
    <div className="container py-5 text-center text-light">
      <div
        className="card bg-dark border-secondary p-5 mx-auto shadow-lg"
        style={{ maxWidth: "600px" }}
      >
        {/* Status Icon Indicator */}
        <div className="mb-4">
          <span className="display-1">
            {error ? "⚠️" : isConfirmed ? "✅" : "⏳"}
          </span>
        </div>

        {/* Dynamic Card Header */}
        <h2
          className={`fw-bold mb-3 ${error ? "text-danger" : "text-warning"}`}
        >
          {error ? "Booking Notice" : "Booking Confirmed!"}
        </h2>

        {/* Dynamic Status Description */}
        <p className="lead text-light mb-4">{status}</p>

        {/* Error Alert Box */}
        {error && (
          <div className="alert alert-danger py-3 small mb-4">{error}</div>
        )}

        {/* Confirmed Seats Badge / Box */}
        {confirmedBookings.length > 0 && (
          <div className="alert alert-success py-2 small mb-4">
            <strong>Confirmed Seats:</strong>{" "}
            {confirmedBookings.map((b) => `#${b.seat_number}`).join(", ")}
          </div>
        )}

        {/* Informational Subtext */}
        <p className="small text-muted mb-4">
          {isConfirmed
            ? "A receipt and your ticket details have been sent to your email address. Enjoy your movie experience at Rio Cinema!"
            : error
              ? "If your payment was processed, our system has automatically triggered a full refund back to your payment method."
              : "Please wait a moment while we secure your seats in the database."}
        </p>

        {/* Action Button linking back home or to seat selector */}
        <div>
          <Link to="/" className="btn btn-warning fw-bold px-4 py-2">
            {error ? "Choose Another Seat" : "Return to Home"}
          </Link>
        </div>
      </div>
    </div>
  );
}
