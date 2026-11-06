// routes/bookings.js
const express = require("express");
const Stripe = require("stripe");
const stripe = Stripe(process.env.STRIPE_KEY);

const {
  getBookedSeatsByShowtimeId,
  checkSeatBooking,
  createBooking,
} = require("../models/bookingModel");

module.exports = function (pool) {
  const router = express.Router();

  // 1. GET /api/bookings/showtime/:showtimeId - Fetch booked/reserved seats for a showtime
  router.get("/showtime/:showtimeId", async (req, res) => {
    try {
      const { showtimeId } = req.params;
      const bookedSeats = await getBookedSeatsByShowtimeId(pool, showtimeId);
      res.json(bookedSeats);
    } catch (err) {
      console.error("Error fetching booked seats:", err);
      res.status(500).json({ error: "Failed to fetch bookings" });
    }
  });

  // 2. POST /api/bookings/confirm - Verify Stripe session and save booking to database
  router.post("/confirm", async (req, res) => {
    try {
      const { sessionId } = req.body;

      if (!sessionId) {
        return res.status(400).json({ error: "Session ID is required." });
      }

      // Retrieve the session from Stripe to verify payment status
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      if (session.payment_status !== "paid") {
        return res
          .status(400)
          .json({ error: "Payment has not been completed." });
      }

      // Extract metadata passed during checkout session creation
      const { showtimeId, seatNumber } = session.metadata || {};
      const customeremail =
        session.customer_email || session.customer_details?.email;

      if (!showtimeId || !seatNumber) {
        return res
          .status(400)
          .json({ error: "Missing booking details in session metadata." });
      }

      // Check if seat is already booked
      const isAlreadyBooked = await checkSeatBooking(
        pool,
        showtimeId,
        seatNumber,
      );
      if (isAlreadyBooked) {
        return res.status(400).json({ error: "This seat is already booked." });
      }

      // Insert new booking using model
      const newBooking = await createBooking(
        pool,
        showtimeId,
        seatNumber,
        customeremail,
      );

      res.status(201).json({
        message: "Payment verified and booking saved successfully!",
        booking: newBooking,
      });
    } catch (err) {
      console.error("Error confirming booking from Stripe:", err);
      if (err.code === "23505") {
        return res
          .status(400)
          .json({ error: "This seat has already been booked." });
      }
      res.status(500).json({ error: "Failed to confirm and save booking." });
    }
  });

  // 3. POST /api/bookings - Create a new booking manually
  router.post("/", async (req, res) => {
    try {
      const { showtimeId, seatNumber, customeremail } = req.body;

      if (!showtimeId || !seatNumber) {
        return res
          .status(400)
          .json({ error: "Showtime ID and seat number are required." });
      }

      // Prevent booking seat #1 (Staff reserved seat)
      if (seatNumber === 1 || seatNumber === "1") {
        return res
          .status(403)
          .json({ error: "Seat #1 is permanently reserved for staff." });
      }

      // Check if seat is already booked
      const isAlreadyBooked = await checkSeatBooking(
        pool,
        showtimeId,
        seatNumber,
      );
      if (isAlreadyBooked) {
        return res.status(400).json({ error: "This seat is already booked." });
      }

      // Insert new booking using model
      const newBooking = await createBooking(
        pool,
        showtimeId,
        seatNumber,
        customeremail,
        sessionId,
      );

      res.status(201).json({
        message: "Booking successful!",
        booking: newBooking,
      });
    } catch (err) {
      console.error("Error creating booking:", err);
      if (err.code === "23505") {
        // Postgres unique constraint violation fallback (just in case of race conditions)
        return res
          .status(400)
          .json({ error: "This seat has just been booked by someone else." });
      }
      res.status(500).json({ error: "Failed to create booking" });
    }
  });

  return router;
};
