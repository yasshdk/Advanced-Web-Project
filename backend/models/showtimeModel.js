// models/showtimeModel.js

// Fetch showtimes for a movie (with optional auditorium filter)
async function getShowtimesByMovieId(pool, movieId, auditoriumId) {
  let query = `
    SELECT 
      s.id, 
      s.show_date, 
      s.start_time, 
      s.auditorium_id,
      s.price,
      a.name as auditorium_name, 
      a.capacity 
    FROM showtimes s
    JOIN auditoriums a ON s.auditorium_id = a.id
    WHERE s.movie_id = $1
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

// Auto-generate default showtimes for all movies in the database (or a specific movie if provided)
async function generateDefaultShowtimes(
  pool,
  movieId = null,
  auditoriumId = null,
) {
  const targetAuditorium = auditoriumId || "oulu-pohjola";

  if (movieId) {
    // Generate for a single movie if requested
    await pool.query(
      `
      INSERT INTO showtimes (movie_id, auditorium_id, show_date, start_time, price) VALUES 
      ($1, $2, '2026-06-10', '15:00:00', 12.50),
      ($1, $2, '2026-06-11', '19:00:00', 12.50),
      ($1, $2, '2026-06-12', '21:30:00', 15.00)
      ON CONFLICT DO NOTHING;
    `,
      [movieId, targetAuditorium],
    );
  } else {
    // Bulk generate for ALL movies currently in the database
    await pool.query(
      `
      INSERT INTO showtimes (movie_id, auditorium_id, show_date, start_time, price)
      SELECT 
          id AS movie_id,
          $1 AS auditorium_id,
          show_date,
          start_time,
          price
      FROM movies
      CROSS JOIN (
          VALUES 
              ('2026-06-10'::DATE, '15:00:00'::TIME, 12.50),
              ('2026-06-11'::DATE, '19:00:00'::TIME, 12.50),
              ('2026-06-12'::DATE, '21:30:00'::TIME, 15.00)
      ) AS default_slots(show_date, start_time, price)
      ON CONFLICT DO NOTHING;
    `,
      [targetAuditorium],
    );
  }
}

module.exports = {
  getShowtimesByMovieId,
  generateDefaultShowtimes,
};
