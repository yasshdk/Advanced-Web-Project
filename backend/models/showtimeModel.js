// backend/models/showtimeModel.js

// Fetch existing future showtimes for a movie (according to Finnish time),
// with an optional auditorium filter.
async function getShowtimesByMovieId(pool, movieId, auditoriumId) {
  let query = `
    SELECT
      s.id,
      s.show_date,
      s.start_time,
      s.auditorium_id,
      s.price,
      s.ends_at,
      a.name AS auditorium_name,
      a.capacity
    FROM showtimes s
    JOIN auditoriums a ON s.auditorium_id = a.id
    WHERE s.movie_id = $1 AND s.screening_type = 'public'
      AND (
        s.show_date > (NOW() AT TIME ZONE 'Europe/Helsinki')::date
        OR (
          s.show_date = (NOW() AT TIME ZONE 'Europe/Helsinki')::date
          AND s.start_time > (NOW() AT TIME ZONE 'Europe/Helsinki')::time
        )
      )
  `;

  const params = [movieId];

  if (auditoriumId) {
    query += ` AND s.auditorium_id = $2`;
    params.push(auditoriumId);
  }

  query += ` ORDER BY s.show_date ASC, s.start_time ASC`;

  const result = await pool.query(query, params);
  return result.rows;
}

// Fetch active movies for the admin scheduling page.
async function getEnabledMoviesForScheduling(pool) {
  const query = `
    SELECT
      tmdb_id,
      title,
      runtime_minutes,
      poster_path,
      original_price,
      price_increase_enabled
    FROM movies
    WHERE is_active = TRUE
    ORDER BY title ASC
  `;

  const result = await pool.query(query);
  return result.rows;
}

// Fetch available auditoriums from PostgreSQL.
async function getAuditoriums(pool) {
  const query = `
    SELECT
      id,
      name,
      capacity
    FROM auditoriums
    ORDER BY name ASC
  `;

  const result = await pool.query(query);
  return result.rows;
}

// Fetch showtimes within a calendar date range.

// Fetch showtimes within a calendar date range.
async function getAdminShowtimesByDateRange(pool, fromDate, toDate) {
  const query = `
    SELECT
      s.id,
      s.movie_id,
      m.title AS movie_title,
      m.runtime_minutes,
      m.poster_path,
      s.show_date,
      s.start_time,
      s.ends_at,
      s.auditorium_id,
      a.name AS auditorium_name,
      s.price,
      s.original_price,
      s.price_increase_enabled,
      s.screening_type
    FROM showtimes s
    JOIN movies m ON m.tmdb_id = s.movie_id
    JOIN auditoriums a ON a.id = s.auditorium_id
    WHERE s.show_date BETWEEN $1::date AND $2::date
    ORDER BY
      s.show_date ASC,
      s.start_time ASC,
      a.name ASC
  `;

  const result = await pool.query(query, [fromDate, toDate]);

  return result.rows.map((showtime) => ({
    ...showtime,
    poster_url: showtime.poster_path
      ? `https://image.tmdb.org/t/p/w500${showtime.poster_path}`
      : null,
  }));
}

// Create a public showtime.
//
// Pricing must already have been calculated by the backend
// PricingRules service before this function is called.
//
// The INSERT only selects an active movie.
// This prevents disabled movies from receiving new showtimes.

// Create a public showtime.
//
// Pricing and the calculated end time must already have been
// calculated by the backend services before this function is called.
//
// The INSERT only selects an active movie.
// This prevents disabled movies from receiving new showtimes.

async function createShowtime(
  pool,
  {
    movieId,
    auditoriumId,
    showDate,
    startTime,
    endsAt,
    pricing,
    screeningType = "public",
    privateScreeningRequestId = null,
  },
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Validate and lock an early-date private screening request.
    if (screeningType === "private" && privateScreeningRequestId !== null) {
      const requestResult = await client.query(
        `SELECT
           r.*,
           i.status AS invoice_status,
           i.screening_date::text AS invoice_date_text,
           TO_CHAR(i.screening_time, 'HH24:MI') AS invoice_time_text
         FROM public.private_screening_requests r
         JOIN public.private_screening_invoices i
           ON i.private_screening_request_id = r.id
         WHERE r.id = $1
         FOR UPDATE OF r, i`,
        [privateScreeningRequestId],
      );

      if (requestResult.rows.length === 0) {
        const error = new Error(
          "Paid early-date private screening request not found.",
        );
        error.status = 404;
        throw error;
      }

      const request = requestResult.rows[0];

      if (
        request.status !== "pending" ||
        request.early_date_requested !== true ||
        request.invoice_status !== "paid"
      ) {
        const error = new Error(
          "The selected request must be a pending, paid early-date request.",
        );
        error.status = 400;
        throw error;
      }

      if (request.showtime_id !== null) {
        const error = new Error(
          "This private screening request already has a showtime.",
        );
        error.status = 409;
        throw error;
      }

      // Normalize invoice and scheduler values before comparing.
      const invoiceDate = String(request.invoice_date_text).slice(0, 10);
      const invoiceTime = String(request.invoice_time_text).slice(0, 5);
      const selectedDate = String(showDate).slice(0, 10);
      const selectedTime = String(startTime).slice(0, 5);

      if (
        Number(request.movie_id) !== Number(movieId) ||
        String(request.auditorium_id) !== String(auditoriumId) ||
        invoiceDate !== selectedDate ||
        invoiceTime !== selectedTime
      ) {
        const error = new Error(
          "The showtime must match the movie, auditorium, date and time on the paid invoice.",
        );
        error.status = 400;
        throw error;
      }
    } else if (privateScreeningRequestId !== null) {
      const error = new Error(
        "A private screening request can only be linked to a private showtime.",
      );
      error.status = 400;
      throw error;
    }

    // Create the showtime.
    const query = `
      WITH inserted AS (
        INSERT INTO public.showtimes (
          movie_id,
          auditorium_id,
          show_date,
          start_time,
          ends_at,
          price,
          screening_type,
          original_price,
          price_increase_enabled
        )
        SELECT
          m.tmdb_id,
          $2,
          $3::date,
          $4::time,
          $5::timestamp,
          $6,
          $7,
          $8,
          $9
        FROM public.movies m
        WHERE m.tmdb_id = $1
          AND m.is_active = TRUE
        RETURNING *
      )
      SELECT
        inserted.id,
        inserted.movie_id,
        m.title AS movie_title,
        m.runtime_minutes,
        inserted.auditorium_id,
        a.name AS auditorium_name,
        inserted.show_date,
        inserted.start_time,
        inserted.ends_at,
        inserted.price,
        inserted.original_price,
        inserted.price_increase_enabled,
        inserted.screening_type
      FROM inserted
      JOIN public.movies m ON m.tmdb_id = inserted.movie_id
      JOIN public.auditoriums a ON a.id = inserted.auditorium_id
    `;

    const values = [
      movieId,
      auditoriumId,
      showDate,
      startTime,
      endsAt,
      pricing.finalPrice,
      screeningType,
      pricing.originalPrice,
      pricing.increaseEnabled,
    ];

    const result = await client.query(query, values);
    const showtime = result.rows[0] || null;

    if (!showtime) {
      const error = new Error(
        "Could not create the showtime. Check that the movie and auditorium are valid.",
      );
      error.status = 400;
      throw error;
    }

    // Link the newly created showtime to its early-date request.
    if (privateScreeningRequestId !== null) {
      const linkResult = await client.query(
        `UPDATE public.private_screening_requests
         SET showtime_id = $1
         WHERE id = $2
           AND showtime_id IS NULL`,
        [showtime.id, privateScreeningRequestId],
      );

      if (linkResult.rowCount !== 1) {
        const error = new Error(
          "Could not link the showtime to the private screening request.",
        );
        error.status = 409;
        throw error;
      }
    }

    await client.query("COMMIT");

    return showtime;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Showtime transaction rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}

/**
 * Delete a showtime if it has no existing bookings.
 *
 * Prevents deletion when bookings exist because the database
 * uses ON DELETE CASCADE for the bookings.showtime_id foreign key.
 *
 * @param {import("pg").Pool} pool - PostgreSQL connection pool.
 * @param {number} showtimeId - ID of the showtime to delete.
 * @returns {Promise<{
 *   deleted: boolean,
 *   notFound?: boolean,
 *   hasBookings?: boolean
 * }>} Result describing whether the showtime was deleted.
 */

async function deleteShowtime(pool, showtimeId) {
  const query = `
    DELETE FROM public.showtimes s
    WHERE s.id = $1
      AND NOT EXISTS (
        SELECT 1
        FROM public.bookings b
        WHERE b.showtime_id = s.id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.private_screening_requests r
        WHERE r.showtime_id = s.id
      )
    RETURNING s.id
  `;

  const result = await pool.query(query, [showtimeId]);

  if (result.rowCount > 0) {
    return { deleted: true };
  }

  const checkQuery = `
    SELECT
      EXISTS (
        SELECT 1
        FROM public.showtimes
        WHERE id = $1
      ) AS showtime_exists,
      EXISTS (
        SELECT 1
        FROM public.bookings
        WHERE showtime_id = $1
      ) AS has_bookings,
      EXISTS (
        SELECT 1
        FROM public.private_screening_requests
        WHERE showtime_id = $1
      ) AS has_private_request
  `;

  const checkResult = await pool.query(checkQuery, [showtimeId]);

  const { showtime_exists, has_bookings, has_private_request } =
    checkResult.rows[0];

  if (!showtime_exists) {
    return { deleted: false, notFound: true };
  }

  if (has_private_request) {
    return { deleted: false, hasPrivateRequest: true };
  }

  if (has_bookings) {
    return { deleted: false, hasBookings: true };
  }

  return { deleted: false };
}

module.exports = {
  getShowtimesByMovieId,
  getEnabledMoviesForScheduling,
  getAuditoriums,
  getAdminShowtimesByDateRange,
  createShowtime,
  deleteShowtime,
};
