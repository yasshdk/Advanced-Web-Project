const {
  applyBookingRules,
  validateSeatSelection,
  validateBookingRequest,
} = require("../services/BookingRules");

/**
 * Fetch all booked seat numbers as an array of numbers (Required for backend validation rules).
 */
async function getBookedSeatsByShowtimeId(pool, showtimeId) {
  const result = await pool.query(
    "SELECT seat_number FROM bookings WHERE showtime_id = $1 AND status != 'cancelled'",
    [showtimeId],
  );

  const bookedSeats = result.rows.map((row) => Number(row.seat_number));

  // Apply business rules (injects seat #11 as reserved)
  return applyBookingRules(bookedSeats);
}

/**
 * Fetch detailed booking objects for the frontend seat map (seat_number, status, customer_email).
 */
async function getDetailedBookingsByShowtimeId(pool, showtimeId) {
  const result = await pool.query(
    "SELECT seat_number, status, customer_email FROM bookings WHERE showtime_id = $1 AND status != 'cancelled'",
    [showtimeId],
  );

  let bookings = result.rows.map((row) => ({
    seat_number: Number(row.seat_number),
    status: row.status,
    customer_email: row.customer_email,
  }));

  // Ensure staff seat #11 is always included as reserved if not already booked
  const hasSeat11 = bookings.some((b) => b.seat_number === 11);
  if (!hasSeat11) {
    bookings.push({
      seat_number: 11,
      status: "reserved",
      customer_email: "staff@riocinema.fi",
    });
  }

  return bookings;
}

/**
 * Fetch the auditorium seat capacity for a given showtime.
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
 * Fetch the exact start timestamp for a given showtime.
 */
async function getShowtimeDateTime(pool, showtimeId) {
  const result = await pool.query(
    `SELECT show_date, start_time FROM public.showtimes WHERE id = $1`,
    [showtimeId],
  );

  if (result.rows.length === 0) {
    const error = new Error("Showtime not found.");
    error.statusCode = 404;
    throw error;
  }

  const { show_date, start_time } = result.rows[0];

  const datePart =
    show_date instanceof Date
      ? show_date.toISOString().slice(0, 10)
      : String(show_date).slice(0, 10);

  const timePart = String(start_time).slice(0, 8); // e.g., "19:30:00"

  const showtimeDateTime = new Date(`${datePart}T${timePart}`);

  if (isNaN(showtimeDateTime.getTime())) {
    const error = new Error(
      "Invalid showtime date or time format in database.",
    );
    error.statusCode = 500;
    throw error;
  }

  return showtimeDateTime;
}

/**
 * Count how many seats a specific customer email has already booked for a given showtime.
 */
async function getBookingCountByEmail(pool, showtimeId, customerEmail) {
  if (!customerEmail) return 0;

  const result = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM bookings
     WHERE showtime_id = $1
       AND LOWER(TRIM(customer_email)) = LOWER(TRIM($2))
       AND status != 'cancelled'`,
    [showtimeId, String(customerEmail)],
  );

  return result.rows[0]?.count || 0;
}

/**
 * Validates a multi-seat booking request against live database state and business rules.
 */
async function validateSeatsForShowtime(
  pool,
  showtimeId,
  seatNumbers,
  customerEmail,
) {
  const capacity = await getShowtimeCapacity(pool, showtimeId);
  const bookedSeats = await getBookedSeatsByShowtimeId(pool, showtimeId);
  const existingEmailBookingsCount = await getBookingCountByEmail(
    pool,
    showtimeId,
    customerEmail,
  );

  validateBookingRequest({
    seatNumbers,
    bookedSeats,
    capacity,
    existingEmailBookingsCount,
  });
}

/**
 * Check if a specific seat is already booked for a showtime.
 */
async function checkSeatBooking(pool, showtimeId, seatNumber) {
  validateSeatSelection(seatNumber);

  const result = await pool.query(
    "SELECT id FROM bookings WHERE showtime_id = $1 AND seat_number = $2 AND status != 'cancelled'",
    [showtimeId, String(seatNumber)],
  );
  return result.rows.length > 0;
}

/**
 * Fetch an existing payment record by its Stripe Payment Intent ID.
 */
async function getPaymentByIntentId(pool, paymentIntentId) {
  const result = await pool.query(
    `SELECT id, status FROM public.payments WHERE stripe_payment_intent_id = $1`,
    [paymentIntentId],
  );
  return result.rows[0] || null;
}

/**
 * Fetch bookings associated with a specific payment ID.
 */
async function getBookingsByPaymentId(pool, paymentId) {
  const result = await pool.query(
    `SELECT * FROM public.bookings WHERE payment_id = $1`,
    [paymentId],
  );
  return result.rows;
}

/**
 * Insert a confirmed seat booking into the database.
 */
async function createBooking(
  dbOrClient,
  showtimeId,
  seatNumber,
  customeremail,
  paymentId,
  adultCount = 0,
  childCount = 0,
  totalPrice = 0.0,
  reservationGroupId = null,
) {
  validateSeatSelection(seatNumber);

  const result = await dbOrClient.query(
    `INSERT INTO bookings (
       showtime_id, 
       seat_number, 
       customer_email, 
       payment_id, 
       status, 
       adult_count, 
       child_count, 
       total_price,
       reservation_group_id
     ) 
     VALUES ($1, $2, $3, $4, 'confirmed', $5, $6, $7, $8) RETURNING *`,
    [
      showtimeId,
      Number(seatNumber),
      customeremail || "user@riocinema.fi",
      paymentId || null,
      adultCount,
      childCount,
      totalPrice,
      reservationGroupId || null,
    ],
  );
  return result.rows[0];
}

/**
 * Insert a temporary seat reservation into the database (Pay Later flow).
 */

/**
 * Insert a temporary seat reservation into the database (Pay Later flow).
 */
async function createReservation(
  dbOrClient,
  {
    userId,
    reservationGroupId,
    showtimeId,
    seatNumber,
    customerEmail,
    expiresAt,
    adultCount = 0,
    childCount = 0,
    totalPrice = 0.0,
  },
) {
  validateSeatSelection(seatNumber);

  const query = `
    INSERT INTO bookings (
      user_id,
      reservation_group_id,
      showtime_id,
      seat_number,
      customer_email,
      payment_id,
      status,
      expires_at,
      adult_count,
      child_count,
      total_price
    )
    VALUES ($1, $2, $3, $4, $5, NULL, 'reserved', $6, $7, $8, $9)
    RETURNING *;
  `;

  const values = [
    userId || null,
    reservationGroupId || null,
    showtimeId,
    Number(seatNumber),
    customerEmail || "user@riocinema.fi",
    expiresAt,
    adultCount,
    childCount,
    totalPrice,
  ];

  // Debug: check values being sent to PostgreSQL
  console.log("createReservation values:", {
    userId,
    reservationGroupId,
    showtimeId,
    seatNumber,
  });

  // Execute INSERT query
  const result = await dbOrClient.query(query, values);

  // Debug: check values returned by PostgreSQL
  console.log("Saved reservation:", {
    id: result.rows[0]?.id,
    reservation_group_id: result.rows[0]?.reservation_group_id,
  });

  return result.rows[0];
}

module.exports = {
  getBookedSeatsByShowtimeId,
  getDetailedBookingsByShowtimeId,
  getShowtimeCapacity,
  getShowtimeDateTime,
  getBookingCountByEmail,
  validateSeatsForShowtime,
  checkSeatBooking,
  getPaymentByIntentId,
  getBookingsByPaymentId,
  createBooking,
  createReservation,
};
