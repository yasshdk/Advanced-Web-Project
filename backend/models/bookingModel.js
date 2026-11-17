// models/bookingModel.js

const {
  applyBookingRules,
  validateSeatSelection,
  validateBookingRequest,
} = require("../services/BookingRules");

/**
 * Fetch all booked seat numbers for a given showtime, including permanent staff reservations.
 *
 * @param {Object} pool - PostgreSQL connection pool.
 * @param {number|string} showtimeId - Unique identifier of the showtime.
 * @returns {Promise<Array<number|string>>} Array of booked/reserved seat numbers.
 */
async function getBookedSeatsByShowtimeId(pool, showtimeId) {
  const result = await pool.query(
    "SELECT seat_number FROM bookings WHERE showtime_id = $1",
    [showtimeId],
  );

  const bookedSeats = result.rows.map((row) => row.seat_number);

  // Apply business rules (injects seat #11 as reserved)
  return applyBookingRules(bookedSeats);
}

/**
 * Fetch the auditorium seat capacity for a given showtime.
 *
 * @param {Object} pool - PostgreSQL connection pool.
 * @param {number|string} showtimeId - Unique identifier of the showtime.
 * @returns {Promise<number>} Regular seat capacity of the auditorium (e.g., 100 or 200).
 * @throws {Error} Throws a 404 error if the showtime does not exist.
 */
async function getShowtimeCapacity(pool, showtimeId) {
  const result = await pool.query(
    `SELECT a.capacity
     FROM public.showtimes s
     JOIN public.auditoriums a ON s.auditorium_id = a.id
     WHERE s.id = $1`,
    [showtimeId],
  );

  if (result.rows.length === 0) {
    const error = new Error("Showtime not found.");
    error.statusCode = 404;
    throw error;
  }

  return result.rows[0].capacity || 100;
}

/**
 * Count how many seats a specific customer email has already booked for a given showtime.
 *
 * @param {Object} pool - PostgreSQL connection pool.
 * @param {number|string} showtimeId - Unique identifier of the showtime.
 * @param {string} customerEmail - Customer's email address.
 * @returns {Promise<number>} Number of previously booked seats for this email & showtime.
 */
async function getBookingCountByEmail(pool, showtimeId, customerEmail) {
  if (!customerEmail) return 0;

  const result = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM bookings
     WHERE showtime_id = $1
       AND LOWER(TRIM(customer_email)) = LOWER(TRIM($2))`,
    [showtimeId, String(customerEmail)],
  );

  return result.rows[0]?.count || 0;
}

/**
 * Validates a multi-seat booking request against live database state and business rules
 * (6-seat cumulative email limit, Seat #11 reservation, double-booking check, and orphan-seat rule).
 *
 * @param {Object} pool - PostgreSQL connection pool.
 * @param {number|string} showtimeId - Unique identifier of the showtime.
 * @param {number[]} seatNumbers - Normalized array of requested seat integers.
 * @param {string} customerEmail - Customer's email address.
 * @throws {Error} Throws an Error with `statusCode` (400, 403, 404, or 409) if validation fails.
 */
async function validateSeatsForShowtime(
  pool,
  showtimeId,
  seatNumbers,
  customerEmail,
) {
  // Fetch auditorium capacity (throws 404 if showtimeId is invalid)
  const capacity = await getShowtimeCapacity(pool, showtimeId);

  // Fetch all currently booked/reserved seats for this showtime
  const bookedSeats = await getBookedSeatsByShowtimeId(pool, showtimeId);

  // Count how many seats this email has already booked for this showtime
  const existingEmailBookingsCount = await getBookingCountByEmail(
    pool,
    showtimeId,
    customerEmail,
  );

  // Run all centralized business rules against live DB data
  validateBookingRequest({
    seatNumbers,
    bookedSeats,
    capacity,
    existingEmailBookingsCount,
  });
}

/**
 * Check if a specific seat is already booked for a showtime.
 *
 * @param {Object} pool - PostgreSQL connection pool.
 * @param {number|string} showtimeId - Unique identifier of the showtime.
 * @param {number|string} seatNumber - Seat number to check.
 * @returns {Promise<boolean>} True if the seat is already booked.
 */
async function checkSeatBooking(pool, showtimeId, seatNumber) {
  // Enforce validation rule before checking database
  validateSeatSelection(seatNumber);

  const result = await pool.query(
    "SELECT id FROM bookings WHERE showtime_id = $1 AND seat_number = $2",
    [showtimeId, String(seatNumber)],
  );
  return result.rows.length > 0;
}

/**
 * Insert a confirmed seat booking into the database.
 * Accepts either the global pool or an active transaction client (dbOrClient).
 *
 * @param {Object} dbOrClient - PostgreSQL pool or transaction client.
 * @param {number|string} showtimeId - Unique identifier of the showtime.
 * @param {number|string} seatNumber - Seat number being booked.
 * @param {string} customeremail - Customer's email address.
 * @param {string|null} paymentId - Stripe payment intent or session ID.
 * @returns {Promise<Object>} Newly inserted booking record.
 */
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
  getShowtimeCapacity,
  getBookingCountByEmail,
  validateSeatsForShowtime,
  checkSeatBooking,
  createBooking,
};
