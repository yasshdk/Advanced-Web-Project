// routes/showtimes.js
const express = require("express");

module.exports = function (pool) {
  const router = express.Router();

  // GET /api/showtimes/movie/:movieId - Fetch or auto-generate showtimes for any movie
  router.get("/movie/:movieId", async (req, res) => {
    const { movieId } = req.params;
    const auditoriumId = req.query.auditorium; // Optional filter from header dropdown

    try {
      // 1. Ensure the movie exists in the local 'movies' table to satisfy foreign key constraints
      await pool.query(
        `INSERT INTO movies (tmdb_id, title, poster_path) 
         VALUES ($1, $2, $3) 
         ON CONFLICT (tmdb_id) DO NOTHING`,
        [movieId, `Movie #${movieId}`, ""],
      );

      // 2. Base query to fetch showtimes with auditorium details
      let query = `
        SELECT 
          s.id, 
          s.show_date, 
          s.start_time, 
          s.auditorium_id,
          a.name as auditorium_name, 
          a.capacity 
        FROM showtimes s
        JOIN auditoriums a ON s.auditorium_id = a.id
        WHERE s.movie_id = $1
      `;

      const params = [movieId];

      // 3. If an auditorium is selected in the header dropdown, filter by it
      if (auditoriumId) {
        query += ` AND s.auditorium_id = $2`;
        params.push(auditoriumId);
      }

      query += ` ORDER BY s.show_date ASC, s.start_time ASC`;

      let result = await pool.query(query, params);

      // 4. If no showtimes exist for this movie yet, generate them automatically!
      if (result.rows.length === 0) {
        const targetAuditorium = auditoriumId || "oulu-pohjola";

        await pool.query(
          `
          INSERT INTO showtimes (movie_id, auditorium_id, show_date, start_time) VALUES 
          ($1, $2, '2026-06-10', '15:00:00'),
          ($1, $2, '2026-06-11', '19:00:00'),
          ($1, $2, '2026-06-12', '21:30:00')
          ON CONFLICT DO NOTHING;
        `,
          [movieId, targetAuditorium],
        );

        // Re-run query to fetch the newly created showtimes (respecting the filter if applied)
        result = await pool.query(query, params);
      }

      res.json(result.rows);
    } catch (err) {
      console.error("Error fetching/generating showtimes:", err);
      res.status(500).json({ error: "Failed to fetch showtimes" });
    }
  });

  return router;
};
