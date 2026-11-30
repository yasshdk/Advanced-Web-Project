async function getUserEmail(pool, userId) {
  const result = await pool.query(
    `SELECT
       email,
       loyalty_ticket_count,
       loyalty_rewards_available
     FROM public.users
     WHERE id = $1`,
    [userId],
  );

  return (
    result.rows[0] || {
      email: "",
      loyalty_ticket_count: 0,
      loyalty_rewards_available: 0,
    }
  );
}

async function getUserBookings(pool, userId, userEmail) {
  const query = `
    SELECT
      b.id,
      b.user_id,
      b.showtime_id,
      b.seat_number,
      b.status,
      b.customer_email,
      b.reservation_group_id,
      b.payment_id,
      b.created_at,
      b.expires_at,
      b.adult_count,
      b.child_count,
      b.total_price,
      s.show_date,
      s.start_time,
      s.price,
      COALESCE(a.name, 'Main Auditorium') AS auditorium_name,
      COALESCE(m.title, 'Cinema Screening') AS movie_title
    FROM public.bookings b
    LEFT JOIN public.showtimes s
      ON b.showtime_id = s.id
    LEFT JOIN public.auditoriums a
      ON s.auditorium_id = a.id
    LEFT JOIN public.movies m
      ON s.movie_id = m.tmdb_id
    WHERE
      (
        b.user_id = $1
        OR (
          $2 <> ''
          AND LOWER(TRIM(b.customer_email)) = LOWER(TRIM($2))
        )
      )
      AND b.status IN ('reserved', 'confirmed')
    ORDER BY
      s.show_date ASC NULLS LAST,
      s.start_time ASC NULLS LAST,
      b.created_at DESC;
  `;

  const result = await pool.query(query, [userId, userEmail]);

  return result.rows;
}

async function cancelReservationGroup(pool, groupId, userId) {
  return pool.query(
    `
    DELETE FROM public.bookings
    WHERE reservation_group_id = $1
      AND user_id = $2
      AND status = 'reserved'
    `,
    [groupId, userId],
  );
}

async function cancelUserBooking(pool, bookingId, userId) {
  return pool.query(
    `
    DELETE FROM public.bookings
    WHERE id = $1
      AND user_id = $2
      AND status = 'reserved'
    `,
    [bookingId, userId],
  );
}

module.exports = {
  getUserEmail,
  getUserBookings,
  cancelReservationGroup,
  cancelUserBooking,
};
