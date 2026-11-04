// routes/bookings.js
const express = require("express");

module.exports = function (pool) {
  const router = express.Router();

  // 1. GET /api/bookings/showtime/:showtimeId - Fetch booked/reserved seats for a showtime
  router.get("/showtime/:showtimeId", async (req, res) => {
    try {
      const { showtimeId } = req.params;

      // Query database for actual user bookings
      const result = await pool.query(
        "SELECT seat_number FROM bookings WHERE showtime_id = $1",
        [showtimeId],
      );

      let bookedSeats = result.rows.map((row) => row.seat_number);

      // BACKEND RULE: Seat #1 is permanently reserved for staff
      if (!bookedSeats.includes(1) && !bookedSeats.includes("1")) {
        bookedSeats.push(1);
      }

      res.json(bookedSeats);
    } catch (err) {
      console.error("Error fetching booked seats:", err);
      res.status(500).json({ error: "Failed to fetch bookings" });
    }
  });

  // 2. POST /api/bookings - Create a new booking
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
      const existing = await pool.query(
        "SELECT id FROM bookings WHERE showtime_id = $1 AND seat_number = $2",
        [showtimeId, String(seatNumber)],
      );

      if (existing.rows.length > 0) {
        return res.status(400).json({ error: "This seat is already booked." });
      }

      // Insert new booking
      const newBooking = await pool.query(
        `INSERT INTO bookings (showtime_id, seat_number, customer_email) 
         VALUES ($1, $2, $3) RETURNING *`,
        [showtimeId, String(seatNumber), customeremail || "user@riocinema.fi"],
      );

      res.status(201).json({
        message: "Booking successful!",
        booking: newBooking.rows[0],
      });
    } catch (err) {
      console.error("Error creating booking:", err);
      res.status(500).json({ error: "Failed to create booking" });
    }
  });

  return router;
};
