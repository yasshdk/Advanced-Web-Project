const express = require("express");

const {
  importApprovedMovie,
  getApprovedMoviesByCategory,
  getApprovedMovieByTmdbId,
  getAllImportedMovies,
  updateMovieStatus,
} = require("../models/movieModel");

module.exports = function (pool) {
  const router = express.Router();

  // --------------------------------------------------
  // ADMIN AUTHORIZATION
  // --------------------------------------------------

  const requireAdmin = (req, res, next) => {
    if (req.session && req.session.userId && req.session.role === "admin") {
      return next();
    }

    return res.status(403).json({
      error: "Forbidden",
      message: "Admin access required.",
    });
  };

  // --------------------------------------------------
  // TMDB HELPER
  // --------------------------------------------------

  async function fetchTmdb(path) {
    if (!process.env.TMDB_KEY) {
      throw new Error("TMDB_KEY is not configured.");
    }

    const response = await fetch(`https://api.themoviedb.org/3${path}`, {
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${process.env.TMDB_KEY}`,
      },
    });

    if (!response.ok) {
      throw new Error(`TMDB returned status ${response.status}.`);
    }

    return response.json();
  }

  // Fallback when TMDB is unavailable.
  function getLocalMovieDetails(movie) {
    return {
      id: movie.tmdb_id,
      title: movie.title,
      poster_path: movie.poster_path,
      release_date: movie.release_date,
      overview: movie.overview || "Overview currently unavailable.",
      tagline: "",
      runtime: movie.runtime_minutes || 0,
      vote_average: 0,
      genres: [],
      backdrop_path: movie.poster_path,
    };
  }

  // ==================================================
  // PUBLIC MOVIE ROUTES
  // ==================================================

  // GET /api/movies/now-playing
  router.get("/now-playing", async (req, res) => {
    try {
      const movies = await getApprovedMoviesByCategory(pool, "on-screen");
      return res.json(movies);
    } catch (error) {
      console.error("Failed to fetch on-screen movies:", error);

      return res.status(500).json({
        error: "Failed to fetch movies.",
      });
    }
  });

  // GET /api/movies/upcoming
  router.get("/upcoming", async (req, res) => {
    try {
      const movies = await getApprovedMoviesByCategory(pool, "upcoming");
      return res.json(movies);
    } catch (error) {
      console.error("Failed to fetch upcoming movies:", error);

      return res.status(500).json({
        error: "Failed to fetch upcoming movies.",
      });
    }
  });

  // ==================================================
  // ADMIN TMDB CANDIDATES
  // ==================================================

  router.get(
    "/admin/candidates/now-playing",
    requireAdmin,
    async (req, res) => {
      try {
        const data = await fetchTmdb(
          "/movie/now_playing?language=en-US&page=1",
        );

        return res.json(data.results || []);
      } catch (error) {
        console.error("Failed to fetch TMDB candidates:", error);

        return res.status(502).json({
          error: "Could not fetch TMDB candidates.",
          message: error.message,
        });
      }
    },
  );

  router.get("/admin/candidates/upcoming", requireAdmin, async (req, res) => {
    try {
      const data = await fetchTmdb("/movie/upcoming?language=en-US&page=1");

      return res.json(data.results || []);
    } catch (error) {
      console.error("Failed to fetch upcoming TMDB candidates:", error);

      return res.status(502).json({
        error: "Could not fetch TMDB candidates.",
        message: error.message,
      });
    }
  });

  // ==================================================
  // ADMIN IMPORTED MOVIES
  // ==================================================

  // GET /api/movies/admin/imported
  router.get("/admin/imported", requireAdmin, async (req, res) => {
    try {
      const movies = await getAllImportedMovies(pool);
      return res.json(movies);
    } catch (error) {
      console.error("Failed to fetch imported movies:", error);

      return res.status(500).json({
        error: "Failed to fetch imported movies.",
      });
    }
  });

  // ==================================================
  // ADMIN ENABLE / DISABLE MOVIE
  // ==================================================

  // PATCH /api/movies/admin/:id/status
  //
  // Expected JSON:
  // { "isActive": false }
  //
  // Set isActive to true to re-enable the movie.

  router.patch("/admin/:id/status", requireAdmin, async (req, res) => {
    const tmdbId = Number(req.params.id);
    const { isActive } = req.body;

    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return res.status(400).json({
        error: "A valid TMDB movie ID is required.",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        error: "isActive must be true or false.",
      });
    }

    try {
      const movie = await updateMovieStatus(pool, tmdbId, isActive);

      if (!movie) {
        return res.status(404).json({
          error: "Movie not found.",
        });
      }

      return res.json({
        success: true,
        message: isActive
          ? "Movie enabled successfully."
          : "Movie disabled successfully.",
        movie,
      });
    } catch (error) {
      console.error("Failed to update movie status:", error);

      return res.status(500).json({
        error: "Failed to update movie status.",
      });
    }
  });

  // ==================================================
  // ADMIN IMPORT MOVIE
  // ==================================================

  // POST /api/movies/admin/import

  router.post("/admin/import", requireAdmin, async (req, res) => {
    try {
      const { tmdbId, category, originalPrice, increaseEnabled } = req.body;

      const parsedTmdbId = Number(tmdbId);

      if (!Number.isInteger(parsedTmdbId) || parsedTmdbId <= 0) {
        return res.status(400).json({
          error: "A valid TMDB movie ID is required.",
        });
      }

      if (!["on-screen", "upcoming"].includes(category)) {
        return res.status(400).json({
          error: "Category must be on-screen or upcoming.",
        });
      }

      if (typeof increaseEnabled !== "boolean") {
        return res.status(400).json({
          error: "increaseEnabled must be true or false.",
        });
      }

      const movie = await fetchTmdb(`/movie/${parsedTmdbId}?language=en-US`);

      if (!movie.id || Number(movie.id) !== parsedTmdbId) {
        return res.status(404).json({
          error: "Movie not found on TMDB.",
        });
      }

      const result = await importApprovedMovie(
        pool,
        movie,
        category,
        originalPrice,
        increaseEnabled,
      );

      return res.status(201).json({
        success: true,
        message: "Movie imported successfully.",
        movie: result.movie,
        pricing: result.pricing,
      });
    } catch (error) {
      console.error("Movie import failed:", error);

      return res.status(400).json({
        error: "Movie import failed.",
        message: error.message,
      });
    }
  });

  // ==================================================
  // PUBLIC MOVIE DETAILS
  // ==================================================

  // GET /api/movies/movie/:id
  router.get("/movie/:id", async (req, res) => {
    const tmdbId = Number(req.params.id);

    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return res.status(400).json({
        error: "Invalid movie ID.",
      });
    }

    try {
      const approvedMovie = await getApprovedMovieByTmdbId(pool, tmdbId);

      if (!approvedMovie) {
        return res.status(404).json({
          error: "Movie not found.",
          message: "This movie has not been approved by the cinema.",
        });
      }

      try {
        const [details, credits, videos] = await Promise.all([
          fetchTmdb(`/movie/${tmdbId}?language=en-US`),
          fetchTmdb(`/movie/${tmdbId}/credits?language=en-US`),
          fetchTmdb(`/movie/${tmdbId}/videos?language=en-US`),
        ]);

        if (!details.id || Number(details.id) !== tmdbId) {
          throw new Error("TMDB movie ID mismatch.");
        }

        const trailer =
          (videos.results || []).find(
            (video) => video.type === "Trailer" && video.site === "YouTube",
          ) || null;

        return res.json({
          details,
          cast: (credits.cast || []).slice(0, 10),
          trailer,
        });
      } catch (tmdbError) {
        console.warn(
          `TMDB details unavailable for movie ${tmdbId}:`,
          tmdbError.message,
        );

        return res.json({
          details: getLocalMovieDetails(approvedMovie),
          cast: [],
          trailer: null,
        });
      }
    } catch (error) {
      console.error("Movie details request failed:", error);

      return res.status(500).json({
        error: "Failed to fetch movie details.",
      });
    }
  });

  return router;
};
