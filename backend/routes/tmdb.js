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

  // GET /api/movies/movie/:id - Fetch details from TMDB with local DB fallback
  router.get("/movie/:id", async (req, res) => {
    const movieId = req.params.id;

    try {
      // Try fetching fresh data from TMDB API
      const [movieRes, creditsRes, videosRes] = await Promise.all([
        fetch(`https://api.themoviedb.org/3/movie/${movieId}?language=en-US`, {
          headers: {
            accept: "application/json",
            Authorization: `Bearer ${process.env.TMDB_KEY}`,
          },
        }).then((r) => r.json()),
        fetch(
          `https://api.themoviedb.org/3/movie/${movieId}/credits?language=en-US`,
          {
            headers: {
              accept: "application/json",
              Authorization: `Bearer ${process.env.TMDB_KEY}`,
            },
          },
        ).then((r) => r.json()),
        fetch(
          `https://api.themoviedb.org/3/movie/${movieId}/videos?language=en-US`,
          {
            headers: {
              accept: "application/json",
              Authorization: `Bearer ${process.env.TMDB_KEY}`,
            },
          },
        ).then((r) => r.json()),
      ]);

      if (!movieRes.id) {
        throw new Error("Movie not found on TMDB");
      }

      return res.json({
        details: movieRes,
        cast: creditsRes.cast ? creditsRes.cast.slice(0, 10) : [],
        trailer: videosRes.results
          ? videosRes.results.find(
              (v) => v.type === "Trailer" && v.site === "YouTube",
            )
          : null,
      });
    } catch (tmdbError) {
      console.warn(
        `⚠️ TMDB API failed for movie ID ${movieId}. Attempting database fallback...`,
        tmdbError.message,
      );

      try {
        // Fallback: Fetch basic movie info from local PostgreSQL database
        const dbResult = await pool.query(
          "SELECT * FROM movies WHERE tmdb_id = $1",
          [movieId],
        );

        if (dbResult.rows.length === 0) {
          return res.status(404).json({
            error: "Movie Not Found",
            message: "Movie details are currently unavailable offline.",
          });
        }

        const localMovie = dbResult.rows[0];

        // Return local DB info with placeholders for missing data (trailers, cast, etc.)
        return res.json({
          details: {
            id: localMovie.tmdb_id,
            title: localMovie.title,
            poster_path: localMovie.poster_path,
            release_date: localMovie.release_date,
            overview: "Overview currently unavailable in offline mode.",
            tagline: "",
            runtime: 0,
            vote_average: 0,
            genres: [],
            backdrop_path: localMovie.poster_path,
          },
          cast: [], // Placeholder since we don't store cast offline
          trailer: null, // Placeholder since we don't store trailers offline
        });
      } catch (dbError) {
        console.error(
          "🔥 Database fallback failed for movie details:",
          dbError.message,
        );
        return res.status(500).json({ error: "Failed to fetch movie details" });
      }
    }
  });
  return router;
};
