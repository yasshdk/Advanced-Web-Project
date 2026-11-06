// src/pages/Success.jsx
import React, { useEffect, useState, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";

export default function Success() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");

  const [status, setStatus] = useState(
    "Verifying your payment and saving your booking...",
  );
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [error, setError] = useState(null);

  // 🛡️ Guard ref to prevent double-firing in React strict mode
  const hasRequested = useRef(false);

  useEffect(() => {
    if (!sessionId) {
      setError("No session ID found in the URL.");
      setStatus("Invalid session.");
      return;
    }

    if (hasRequested.current) return; // Prevent second run
    hasRequested.current = true;

    async function confirmBookingWithBackend() {
      try {
        const response = await fetch(
          "http://localhost:5000/api/bookings/confirm",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
          },
        );

        const data = await response.json();

        // If the backend says it's already processed/booked, treat it as a success!
        if (!response.ok) {
          if (
            data.error &&
            (data.error.includes("already") || data.error.includes("duplicate"))
          ) {
            // Already saved by a previous request or webhook
            setIsConfirmed(true);
            setStatus(
              "Payment successful! Your seat has been booked and saved successfully 🎉",
            );
            return;
          }
          throw new Error(
            data.error || "Failed to confirm booking on the server.",
          );
        }

        setIsConfirmed(true);
        setStatus(
          "Payment successful! Your seat has been booked and saved successfully 🎉",
        );
      } catch (err) {
        console.error("Confirmation error:", err);
        // If it was just a duplicate record error during the race condition, turn it into success
        if (
          err.message.includes("already") ||
          err.message.includes("duplicate") ||
          err.message.includes("violates unique constraint")
        ) {
          setIsConfirmed(true);
          setStatus(
            "Payment successful! Your seat has been booked and saved successfully 🎉",
          );
        } else {
          setError(err.message);
          setStatus("There was an issue confirming your booking.");
        }
      }
    }

    confirmBookingWithBackend();
  }, [sessionId]);

  return (
    <div className="container py-5 text-center text-light">
      <div
        className="card bg-dark border-secondary p-5 mx-auto shadow-lg"
        style={{ maxWidth: "600px" }}
      >
        <div className="mb-4">
          <span className="display-1">
            {error ? "⚠️" : isConfirmed ? "✅" : "⏳"}
          </span>
        </div>

        <h2
          className={`fw-bold mb-3 ${error ? "text-danger" : "text-warning"}`}
        >
          {error ? "Booking Confirmation Notice" : "Booking Confirmed!"}
        </h2>

        <p className="lead text-light mb-4">{status}</p>

        {error && (
          <div className="alert alert-danger py-2 small mb-4">{error}</div>
        )}

        <p className="small text-muted mb-4">
          {isConfirmed
            ? "A receipt and your ticket details have been sent to your email address. Enjoy your movie experience at Rio Cinema!"
            : "Please wait a moment while we secure your seats in the database."}
        </p>

        <div>
          <Link to="/" className="btn btn-warning fw-bold px-4 py-2">
            Return to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
