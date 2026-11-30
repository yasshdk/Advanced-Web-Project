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
async function getAdminShowtimesByDateRange(pool, fromDate, toDate) {
  const query = `
    SELECT
      s.id,
      s.movie_id,
      m.title AS movie_title,
      m.runtime_minutes,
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
  return result.rows;
}

// Create a public showtime.
//
// Pricing must already have been calculated by the backend
// PricingRules service before this function is called.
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
    pricing,
    screeningType = "public",
  },
) {
  const query = `
    WITH inserted AS (
      INSERT INTO showtimes (
        movie_id,
        auditorium_id,
        show_date,
        start_time,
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
        $5,
        $6,
        $7,
        $8
      FROM movies m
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
    JOIN movies m ON m.tmdb_id = inserted.movie_id
    JOIN auditoriums a ON a.id = inserted.auditorium_id
  `;

  const values = [
    movieId,
    auditoriumId,
    showDate,
    startTime,
    pricing.finalPrice,
    screeningType,
    pricing.originalPrice,
    pricing.increaseEnabled,
  ];

  const result = await pool.query(query, values);

  // No row means the movie was not found or is disabled.
  return result.rows[0] || null;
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
    DELETE FROM showtimes s
    WHERE s.id = $1
      AND NOT EXISTS (
        SELECT 1
        FROM bookings b
        WHERE b.showtime_id = s.id
      )
    RETURNING s.id
  `;

  const result = await pool.query(query, [showtimeId]);

  if (result.rowCount > 0) {
    return { deleted: true };
  }

  // Determine why no showtime was deleted.
  const checkQuery = `
    SELECT
      EXISTS (
        SELECT 1
        FROM showtimes
        WHERE id = $1
      ) AS showtime_exists,
      EXISTS (
        SELECT 1
        FROM bookings
        WHERE showtime_id = $1
      ) AS has_bookings
  `;

  const checkResult = await pool.query(checkQuery, [showtimeId]);
  const { showtime_exists, has_bookings } = checkResult.rows[0];

  if (!showtime_exists) {
    return { deleted: false, notFound: true };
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
