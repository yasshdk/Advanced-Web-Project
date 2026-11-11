const {
  applyBookingRules,
  validateSeatSelection,
} = require("../services/BookingRules");

// Fetch all booked seat numbers for a given showtime
async function getBookedSeatsByShowtimeId(pool, showtimeId) {
  const result = await pool.query(
    "SELECT seat_number FROM bookings WHERE showtime_id = $1",
    [showtimeId],
  );

  let bookedSeats = result.rows.map((row) => row.seat_number);

  // Apply business rules (injects seat #11 as reserved)
  return applyBookingRules(bookedSeats);
}

// Check if a specific seat is already booked for a showtime
async function checkSeatBooking(pool, showtimeId, seatNumber) {
  // Enforce validation rule before checking database
  validateSeatSelection(seatNumber);

  const result = await pool.query(
    "SELECT id FROM bookings WHERE showtime_id = $1 AND seat_number = $2",
    [showtimeId, String(seatNumber)],
  );
  return result.rows.length > 0;
}

// Updated to accept either the global pool or an active transaction client (dbOrClient)
async function createBooking(
  dbOrClient,
  showtimeId,
  seatNumber,
  customeremail,
  paymentId,
) {
  // Enforce validation rule before inserting
  validateSeatSelection(seatNumber);

  const result = await dbOrClient.query(
    `INSERT INTO bookings (showtime_id, seat_number, customer_email, payment_id) 
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [
      showtimeId,
      String(seatNumber),
      customeremail || "user@riocinema.fi",
      paymentId || null,
    ],
  );
  return result.rows[0];
}

module.exports = {
  getBookedSeatsByShowtimeId,
  checkSeatBooking,
  createBooking,
};
