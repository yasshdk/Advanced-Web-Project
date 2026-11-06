const express = require("express");
const { saveMovieToDB } = require("../models/movieModel"); // 👈 1. Import your model

// Export a function that accepts 'pool' and returns the router
module.exports = function (pool) {
  const router = express.Router();

  // 1. Now Playing Endpoint (with background caching & fallback)
  router.get("/now-playing", async (req, res) => {
    try {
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

      // 🧠 Save movies to PostgreSQL in the background
      try {
        for (const movie of movies) {
          await saveMovieToDB(pool, movie);
        }
      } catch (cacheErr) {
        console.warn("⚠️ Background movie caching skipped:", cacheErr.message);
      }

      return res.json(movies);
    } catch (tmdbError) {
      console.warn(
        "⚠️ TMDB API is down or key is invalid. Attempting database fallback for 'now-playing'...",
      );

      try {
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

  //TODO  add upcoming table

  // 2. Upcoming Movies Endpoint (Pure Proxy)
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

      /* 
      // 🛑 DB Caching & Fallback commented out - acting as a pure proxy for now
      try {
        for (const movie of data.results) {
          await pool.query(
            `INSERT INTO upcoming_movies (tmdb_id, title, poster_path, release_date, overview)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (tmdb_id) DO NOTHING`,
            [movie.id, movie.title, movie.poster_path, movie.release_date || null, movie.overview]
          );
        }
      } catch (dbSaveErr) {
        console.warn("DB save skipped:", dbSaveErr.message);
      }
      */

      return res.json(data.results);
    } catch (tmdbError) {
      console.error(
        "⚠️ TMDB API failed for upcoming movies:",
        tmdbError.message,
      );
      return res.status(500).json({
        error: "Service Temporarily Unavailable",
        message: "Failed to fetch upcoming movies from TMDB.",
      });
    }
  });

  // 3. GET /api/movies/movie/:id - Fetch details from TMDB with local DB fallback & caching
  router.get("/movie/:id", async (req, res) => {
    const movieId = req.params.id;

    try {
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

      // 🧠 Save single movie details to PostgreSQL in the background
      try {
        await saveMovieToDB(pool, movieRes);
      } catch (cacheErr) {
        console.warn(
          "⚠️ Background movie detail caching skipped:",
          cacheErr.message,
        );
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

        return res.json({
          details: {
            id: localMovie.tmdb_id,
            title: localMovie.title,
            poster_path: localMovie.poster_path,
            release_date: localMovie.release_date,
            overview:
              localMovie.overview ||
              "Overview currently unavailable in offline mode.",
            tagline: "",
            runtime: 0,
            vote_average: 0,
            genres: [],
            backdrop_path: localMovie.poster_path,
          },
          cast: [],
          trailer: null,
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
