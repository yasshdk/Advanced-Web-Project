// models/bookingModel.js

// Fetch all booked seat numbers for a given showtime
async function getBookedSeatsByShowtimeId(pool, showtimeId) {
  const result = await pool.query(
    "SELECT seat_number FROM bookings WHERE showtime_id = $1",
    [showtimeId],
  );

  let bookedSeats = result.rows.map((row) => row.seat_number);

  // BACKEND RULE: Seat #1 is permanently reserved for staff
  if (!bookedSeats.includes(1) && !bookedSeats.includes("1")) {
    bookedSeats.push(1);
  }

  return bookedSeats;
}

// Check if a specific seat is already booked for a showtime
async function checkSeatBooking(pool, showtimeId, seatNumber) {
  const result = await pool.query(
    "SELECT id FROM bookings WHERE showtime_id = $1 AND seat_number = $2",
    [showtimeId, String(seatNumber)],
  );
  return result.rows.length > 0;
}

// Updated createBooking to include paymentId
async function createBooking(
  pool,
  showtimeId,
  seatNumber,
  customeremail,
  paymentId,
) {
  const result = await pool.query(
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
