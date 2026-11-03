const express = require("express");

// Export a function that accepts 'pool' and returns the router
module.exports = function (pool) {
  const router = express.Router();

  // 1. Now Playing Endpoint (with fallback)
  router.get("/now-playing", async (req, res) => {
    try {
      // Try fetching fresh data from TMDB API using native fetch
      const response = await fetch(
        "https://api.themoviedb.org/3/movie/now_playing",
        {
          headers: { Authorization: `Bearer ${process.env.TMDB_KEY}` },
        },
      );

      if (!response.ok) {
        throw new Error(`TMDB API returned status ${response.status}`);
      }

      const data = await response.json();
      const movies = data.results;
      return res.json(movies);
    } catch (tmdbError) {
      console.warn(
        "⚠️ TMDB API is down or key is invalid. Attempting database fallback for 'now-playing'...",
      );

      try {
        // Fallback: Try fetching cached movies from PostgreSQL
        const dbResult = await pool.query(
          "SELECT * FROM movies ORDER BY release_date DESC",
        );

        if (dbResult.rows.length === 0) {
          return res.status(503).json({
            error: "Service Temporarily Unavailable",
            message:
              "We're having trouble fetching new movies, and no offline cache is available right now.",
          });
        }

        console.log(
          "✅ Successfully served 'now-playing' movies from local database fallback.",
        );
        return res.json(dbResult.rows);
      } catch (dbError) {
        // Worst case: Both TMDB and PostgreSQL are down
        console.error(
          "🔥 CRITICAL: Both TMDB and Database are down!",
          dbError.message,
        );

        return res.status(503).json({
          error: "Critical System Outage",
          message:
            "Our movie theater system is undergoing maintenance. Please try again shortly.",
        });
      }
    }
  });

  // 2. Upcoming Movies Endpoint (with fallback)
  router.get("/upcoming", async (req, res) => {
    try {
      // Try fetching fresh data from TMDB API using native fetch
      const response = await fetch(
        "https://api.themoviedb.org/3/movie/upcoming?language=en-US&page=1",
        {
          headers: {
            accept: "application/json",
            Authorization: `Bearer ${process.env.TMDB_KEY}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error(`TMDB API returned status ${response.status}`);
      }

      const data = await response.json();
      return res.json(data.results);
    } catch (tmdbError) {
      console.warn(
        "⚠️ TMDB API is down or key is invalid. Attempting database fallback for 'upcoming'...",
      );

      try {
        // Fallback: Try fetching cached upcoming movies from PostgreSQL
        // Note: Change 'upcoming_movies' to match your actual table name if different
        const dbResult = await pool.query(
          "SELECT * FROM upcoming_movies ORDER BY release_date ASC",
        );

        if (dbResult.rows.length === 0) {
          return res.status(503).json({
            error: "Service Temporarily Unavailable",
            message:
              "We're having trouble fetching upcoming movies, and no offline cache is available right now.",
          });
        }

        console.log(
          "✅ Successfully served 'upcoming' movies from local database fallback.",
        );
        return res.json(dbResult.rows);
      } catch (dbError) {
        // Worst case: Both TMDB and PostgreSQL are down
        console.error(
          "🔥 CRITICAL: Both TMDB and Database are down for upcoming movies!",
          dbError.message,
        );

        return res.status(503).json({
          error: "Critical System Outage",
          message:
            "Our movie theater system is undergoing maintenance. Please try again shortly.",
        });
      }
    }
  });

  return router;
};
