const {
  applyBookingRules,
  validateSeatSelection,
  validateBookingRequest,
} = require("../services/BookingRules");

/**
 * Fetch all currently occupied seat numbers for a showtime.
 * Expired temporary reservations do not block seats.
 */
async function getBookedSeatsByShowtimeId(
  pool,
  showtimeId,
  currentUserId = null,
  guestSessionId = null,
) {
  const result = await pool.query(
    `SELECT seat_number
     FROM bookings
     WHERE showtime_id = $1
       AND (
         status = 'confirmed'
         OR (status = 'reserved' AND expires_at > NOW())
       )
       AND NOT (
         (
           $2::int IS NOT NULL
           AND user_id = $2::int
           AND reservation_group_id IS NULL
           AND payment_id IS NULL
         )
         OR
         (
           $3::uuid IS NOT NULL
           AND guest_session_id = $3::uuid
           AND user_id IS NULL
           AND reservation_group_id IS NULL
           AND payment_id IS NULL
         )
       )`,
    [showtimeId, currentUserId, guestSessionId],
  );

  const bookedSeats = result.rows.map((row) => Number(row.seat_number));

  return applyBookingRules(bookedSeats);
}

/**
 * Fetch detailed booking objects for the frontend seat map.
 */

async function getDetailedBookingsByShowtimeId(
  pool,
  showtimeId,
  currentUserId = null,
  guestSessionId = null,
) {
  const result = await pool.query(
    `SELECT
       id,
       seat_number,
       status,
       customer_email,
       reservation_group_id,
       payment_id,
       expires_at,
       CASE
         WHEN $2::int IS NOT NULL AND user_id = $2 THEN true
         WHEN $3::uuid IS NOT NULL
           AND guest_session_id = $3::uuid
           AND user_id IS NULL
           AND reservation_group_id IS NULL
           AND payment_id IS NULL THEN true
         ELSE false
       END AS is_mine
     FROM public.bookings
     WHERE showtime_id = $1
       AND (
         status = 'confirmed'
         OR (status = 'reserved' AND expires_at > NOW())
       )`,
    [showtimeId, currentUserId, guestSessionId],
  );

  const bookings = result.rows.map((row) => ({
    id: row.id,
    seat_number: Number(row.seat_number),
    status: row.status,
    customer_email: row.customer_email,
    reservation_group_id: row.reservation_group_id,
    payment_id: row.payment_id,
    expires_at: row.expires_at,
    is_mine: row.is_mine,
  }));

  const hasSeat11 = bookings.some((booking) => booking.seat_number === 11);

  if (!hasSeat11) {
    bookings.push({
      id: null,
      seat_number: 11,
      status: "reserved",
      customer_email: "staff@riocinema.fi",
      reservation_group_id: null,
      payment_id: null,
      expires_at: null,
      is_mine: false,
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
    `SELECT show_date, start_time
     FROM public.showtimes
     WHERE id = $1`,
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

  const timePart = String(start_time).slice(0, 8);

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
 * Count a customer's active bookings for a showtime.
 * Expired temporary reservations are excluded.
 */
async function getBookingCountByEmail(pool, showtimeId, customerEmail) {
  if (!customerEmail) return 0;

  const result = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM bookings
     WHERE showtime_id = $1
       AND LOWER(TRIM(customer_email)) = LOWER(TRIM($2))
       AND (
         status = 'confirmed'
         OR (status = 'reserved' AND expires_at > NOW())
       )`,
    [showtimeId, String(customerEmail)],
  );

  return result.rows[0]?.count || 0;
}

async function validateSeatsForShowtime(
  pool,
  showtimeId,
  seatNumbers,
  customerEmail,
  userId = null,
  existingUnpaidReservationsCount = 0,
  guestSessionId = null,
  options = {},
) {
  const capacity = await getShowtimeCapacity(pool, showtimeId);

  const bookedSeats = await getBookedSeatsByShowtimeId(
    pool,
    showtimeId,
    userId,
    guestSessionId,
  );

  if (options.cashier) {
    // Cashiers can sell any number of available seats.
    // Validate each seat, but do not apply the customer six-seat limit.
    for (const seat of seatNumbers) {
      validateSeatSelection(seat);
    }

    const invalidSeats = seatNumbers.filter(
      (seat) => seat > Number(capacity) + 11,
    );

    if (invalidSeats.length > 0) {
      throw new Error(`Invalid seat number(s): ${invalidSeats.join(", ")}.`);
    }

    const unavailableSeats = seatNumbers.filter(
      (seat) => bookedSeats.includes(seat) || seat === 11,
    );

    if (unavailableSeats.length > 0) {
      throw new Error(
        `These seats are unavailable: ${unavailableSeats.join(", ")}.`,
      );
    }

    return;
  }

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
    existingUnpaidReservationsCount,
  });
}

/**
 * Check whether a specific seat is currently booked.
 */
async function checkSeatBooking(pool, showtimeId, seatNumber) {
  validateSeatSelection(seatNumber);

  const result = await pool.query(
    `SELECT id
     FROM bookings
     WHERE showtime_id = $1
       AND seat_number = $2
       AND (
         status = 'confirmed'
         OR (status = 'reserved' AND expires_at > NOW())
       )`,
    [showtimeId, String(seatNumber)],
  );

  return result.rows.length > 0;
}

/**
 * Fetch an existing payment record by its Stripe Payment Intent ID.
 */
async function getPaymentByIntentId(pool, paymentIntentId) {
  const result = await pool.query(
    `SELECT id, status
     FROM public.payments
     WHERE stripe_payment_intent_id = $1`,
    [paymentIntentId],
  );

  return result.rows[0] || null;
}

/**
 * Fetch bookings associated with a specific payment ID.
 */
async function getBookingsByPaymentId(pool, paymentId) {
  const result = await pool.query(
    `SELECT *
     FROM public.bookings
     WHERE payment_id = $1`,
    [paymentId],
  );

  return result.rows;
}

/**
 * Insert a confirmed seat booking.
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
     VALUES ($1, $2, $3, $4, 'confirmed', $5, $6, $7, $8)
     RETURNING *`,
    [
      showtimeId,
      Number(seatNumber),
      customeremail || null,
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
 * Insert a temporary seat reservation.
 * Used by both Pay Later and the temporary Pay Now hold.
 */
async function createReservation(
  dbOrClient,
  {
    userId,
    guestSessionId = null,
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
      guest_session_id,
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
    VALUES ($1, $2, $3, $4, $5, $6, NULL, 'reserved', $7, $8, $9, $10)
    RETURNING *;
  `;

  const values = [
    userId || null,
    guestSessionId || null,
    reservationGroupId || null,
    showtimeId,
    Number(seatNumber),
    customerEmail || "user@riocinema.fi",
    expiresAt,
    adultCount,
    childCount,
    totalPrice,
  ];

  const result = await dbOrClient.query(query, values);

  return result.rows[0];
}

/**
 * Confirm all temporary reservations belonging to a reservation group.
 * Link them to the successful payment and remove their expiry.
 */
async function confirmReservationsByGroup(
  dbOrClient,
  reservationGroupId,
  paymentId,
) {
  const result = await dbOrClient.query(
    `UPDATE public.bookings
     SET status = 'confirmed',
         payment_id = $1,
         expires_at = NULL
     WHERE reservation_group_id = $2
       AND status = 'reserved'
     RETURNING *`,
    [paymentId, reservationGroupId],
  );

  return result.rows;
}

/**
 * Release expired Stripe Checkout reservations.
 * Only unpaid, temporary reservations linked to the specified
 * Stripe Checkout Session are deleted.
 */
async function deleteExpiredStripeReservations(
  dbOrClient,
  reservationGroupId,
  stripeCheckoutSessionId,
) {
  const result = await dbOrClient.query(
    `WITH deleted AS (
      DELETE FROM public.bookings
      WHERE reservation_group_id = $1
        AND stripe_checkout_session_id = $2
        AND status = 'reserved'
        AND payment_id IS NULL
        AND expires_at IS NOT NULL
        AND expires_at <= NOW()
      RETURNING user_id, reservation_group_id, loyalty_reward_claimed
    ),
    rewards_to_restore AS (
      SELECT
        user_id,
        COUNT(DISTINCT reservation_group_id)::int AS reward_count
      FROM deleted
      WHERE loyalty_reward_claimed = TRUE
        AND user_id IS NOT NULL
      GROUP BY user_id
    ),
    restored AS (
      UPDATE public.users u
      SET loyalty_rewards_available =
        u.loyalty_rewards_available + r.reward_count
      FROM rewards_to_restore r
      WHERE u.id = r.user_id
      RETURNING u.id
    )
    SELECT * FROM deleted`,
    [reservationGroupId, stripeCheckoutSessionId],
  );

  return result.rows;
}

/**
 * Release reservations after Stripe reports an asynchronous payment failure.
 * Only unpaid reservations linked to that exact Checkout Session are deleted.
 */
async function deleteFailedStripeReservations(
  dbOrClient,
  reservationGroupId,
  stripeCheckoutSessionId,
) {
  const result = await dbOrClient.query(
    `WITH deleted AS (
      DELETE FROM public.bookings
      WHERE reservation_group_id = $1
        AND stripe_checkout_session_id = $2
        AND status = 'reserved'
        AND payment_id IS NULL
      RETURNING user_id, reservation_group_id, loyalty_reward_claimed
    ),
    rewards_to_restore AS (
      SELECT
        user_id,
        COUNT(DISTINCT reservation_group_id)::int AS reward_count
      FROM deleted
      WHERE loyalty_reward_claimed = TRUE
        AND user_id IS NOT NULL
      GROUP BY user_id
    ),
    restored AS (
      UPDATE public.users u
      SET loyalty_rewards_available =
        u.loyalty_rewards_available + r.reward_count
      FROM rewards_to_restore r
      WHERE u.id = r.user_id
      RETURNING u.id
    )
    SELECT * FROM deleted`,
    [reservationGroupId, stripeCheckoutSessionId],
  );

  return result.rows;
}
/**
 * Release temporary reservations belonging to a reservation group.
 * Confirmed bookings are never deleted by this function.
 */
/**
 * Release temporary reservations belonging to a reservation group.
 * Confirmed bookings and bookings linked to payments are never deleted.
 *
 * TODO: Support deleting selected seats or the entire reservation group.
 */
async function deleteReservationsByGroup(
  dbOrClient,
  reservationGroupId,
  seatNumbers = null,
) {
  const values = [reservationGroupId];

  // TODO: Add a seat filter when the cashier selects individual seats.
  let seatFilter = "";

  if (Array.isArray(seatNumbers)) {
    values.push(seatNumbers);
    seatFilter = "AND seat_number = ANY($2::int[])";
  }

  const result = await dbOrClient.query(
    `DELETE FROM public.bookings
     WHERE reservation_group_id = $1
       AND status = 'reserved'
       AND payment_id IS NULL
       AND expires_at > NOW()
       ${seatFilter}
     RETURNING *`,
    values,
  );

  return result.rows;
}

/**
 * Count a user's active unpaid reserved seats for a specific showtime.
 * Selected seats are excluded because they will be added to the new request.
 */
async function getUnpaidReservationCount(
  pool,
  showtimeId,
  userId,
  seatNumbers = [],
) {
  if (!userId) return 0;

  const result = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM public.bookings
     WHERE showtime_id = $1
       AND user_id = $2
       AND status = 'reserved'
       AND payment_id IS NULL
       AND expires_at > NOW()
       AND NOT (seat_number = ANY($3::int[]))`,
    [showtimeId, userId, seatNumbers],
  );

  return result.rows[0]?.count || 0;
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
  confirmReservationsByGroup,
  deleteReservationsByGroup,
  getUnpaidReservationCount,
  deleteExpiredStripeReservations,
  deleteFailedStripeReservations,
};
