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

  /**
   * @openapi
   * /api/movies/now-playing:
   *   get:
   *     summary: Get now-playing movies
   *     description: Retrieves all approved movies currently on screen for the public catalogue.
   *     tags:
   *       - Movies (Public)
   *     responses:
   *       200:
   *         description: List of on-screen movies successfully retrieved.
   *       500:
   *         description: Failed to fetch movies due to a server error.
   */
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

  /**
   * @openapi
   * /api/movies/upcoming:
   *   get:
   *     summary: Get upcoming movies
   *     description: Retrieves all approved upcoming movies for the public catalogue.
   *     tags:
   *       - Movies (Public)
   *     responses:
   *       200:
   *         description: List of upcoming movies successfully retrieved.
   *       500:
   *         description: Failed to fetch upcoming movies due to a server error.
   */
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

  /**
   * @openapi
   * /api/movies/admin/candidates/now-playing:
   *   get:
   *     summary: Fetch TMDB now-playing candidates (Admin)
   *     description: Fetches raw now-playing movie candidates directly from the TMDB API for administrative review. Requires admin session.
   *     tags:
   *       - Movies (Admin)
   *     responses:
   *       200:
   *         description: List of TMDB candidates retrieved.
   *       403:
   *         description: Forbidden (Admin access required).
   *       502:
   *         description: Could not fetch candidates from TMDB API.
   */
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

  /**
   * @openapi
   * /api/movies/admin/candidates/upcoming:
   *   get:
   *     summary: Fetch TMDB upcoming candidates (Admin)
   *     description: Fetches raw upcoming movie candidates directly from TMDB for admin review. Requires admin session.
   *     tags:
   *       - Movies (Admin)
   *     responses:
   *       200:
   *         description: List of upcoming TMDB candidates retrieved.
   *       403:
   *         description: Forbidden (Admin access required).
   *       502:
   *         description: Could not fetch candidates from TMDB API.
   */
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

  /**
   * @openapi
   * /api/movies/admin/imported:
   *   get:
   *     summary: Get all imported movies (Admin)
   *     description: Retrieves a list of all movies currently imported into the local database. Requires admin session.
   *     tags:
   *       - Movies (Admin)
   *     responses:
   *       200:
   *         description: List of imported movies successfully retrieved.
   *       403:
   *         description: Forbidden (Admin access required).
   *       500:
   *         description: Server error while fetching imported movies.
   */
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

  /**
   * @openapi
   * /api/movies/admin/{id}/status:
   *   patch:
   *     summary: Enable or disable a movie (Admin)
   *     description: Updates the active status (enable/disable) of an imported movie. Requires admin session.
   *     tags:
   *       - Movies (Admin)
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: TMDB movie ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - isActive
   *             properties:
   *               isActive:
   *                 type: boolean
   *                 description: True to enable, false to disable the movie.
   *     responses:
   *       200:
   *         description: Movie status updated successfully.
   *       400:
   *         description: Invalid movie ID or incorrect body type.
   *       403:
   *         description: Forbidden (Admin access required).
   *       404:
   *         description: Movie not found.
   *       500:
   *         description: Server error while updating status.
   */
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

  /**
   * @openapi
   * /api/movies/admin/import:
   *   post:
   *     summary: Import a movie from TMDB (Admin)
   *     description: Fetches movie details from TMDB and saves them into the local cinema database with pricing/category settings. Requires admin session.
   *     tags:
   *       - Movies (Admin)
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - tmdbId
   *               - category
   *               - increaseEnabled
   *             properties:
   *               tmdbId:
   *                 type: integer
   *                 description: The unique TMDB ID of the movie to import.
   *               category:
   *                 type: string
   *                 enum: [on-screen, upcoming]
   *                 description: Catalogue category.
   *               originalPrice:
   *                 type: number
   *                 description: Optional baseline price for tickets.
   *               increaseEnabled:
   *                 type: boolean
   *                 description: Whether dynamic price increases are enabled.
   *     responses:
   *       201:
   *         description: Movie imported successfully.
   *       400:
   *         description: Validation error or movie import failure.
   *       403:
   *         description: Forbidden (Admin access required).
   *       404:
   *         description: Movie not found on TMDB.
   */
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

  /**
   * @openapi
   * /api/movies/movie/{id}:
   *   get:
   *     summary: Get detailed movie information
   *     description: Fetches detailed metadata, cast list, and trailers for a specific approved movie by its TMDB ID (with fallback to local db if TMDB is down).
   *     tags:
   *       - Movies (Public)
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: TMDB movie ID
   *     responses:
   *       200:
   *         description: Movie details, cast, and trailer information retrieved successfully.
   *       400:
   *         description: Invalid movie ID format.
   *       404:
   *         description: Movie not found or not approved by the cinema.
   *       500:
   *         description: Server error while fetching details.
   */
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
