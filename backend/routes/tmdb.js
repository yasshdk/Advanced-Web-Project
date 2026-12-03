const express = require("express");

const {
  importApprovedMovie,
  getApprovedMoviesByCategory,
  getApprovedMovieByTmdbId,
  getAllImportedMovies,
  updateMovieStatus,
  deleteMovie,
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
      vote_average: Number(movie.tmdb_rating) || 0,
      finnish_certification: movie.finnish_certification || null,
      requires_age_verification: movie.requires_age_verification,
      tmdb_rating: movie.tmdb_rating ?? null,
      kavi_data: movie.kavi_data || null,
      genres: [],
      backdrop_path: movie.poster_path,
    };
  }

  // --------------------------------------------------
  // KAVI HELPER
  // --------------------------------------------------

  async function fetchKaviFinnishCertification(movie) {
    const searchTitle = movie.title || movie.original_title;

    if (!searchTitle) return null;

    const movieYear = movie.release_date
      ? movie.release_date.substring(0, 4)
      : null;

    const url = `https://luokittelu.kavi.fi/agelimit/${encodeURIComponent(
      searchTitle,
    )}?type=movie`;

    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`KAVI API returned HTTP ${response.status}`);
    }

    const data = await response.json();

    const results = Array.isArray(data)
      ? data
      : Array.isArray(data.results)
        ? data.results
        : [];

    const normalizeTitle = (value) =>
      String(value || "")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();

    const tmdbTitles = [movie.title, movie.original_title]
      .filter(Boolean)
      .map(normalizeTitle);

    const matchingMovie = results.find((result) => {
      const kaviTitles = [result.name, result.nameFi]
        .filter(Boolean)
        .map(normalizeTitle);

      const titleMatches = kaviTitles.some((title) =>
        tmdbTitles.includes(title),
      );

      const yearMatches = !movieYear || String(result.year) === movieYear;

      return titleMatches && yearMatches;
    });

    return matchingMovie || null;
  }

  function getKaviCertification(kaviData) {
    if (kaviData?.agelimit == null) return null;

    const certificationMap = {
      0: "S",
      S: "S",
      7: "7",
      12: "12",
      16: "16",
      18: "18",
    };

    const ageLimit = String(kaviData.agelimit).trim().toUpperCase();

    return certificationMap[ageLimit] || null;
  }

  // ==================================================
  // PUBLIC MOVIE ROUTES
  // ==================================================

  /**
   * @swagger
   * /api/movies/now-playing:
   *   get:
   *     summary: Get currently showing movies
   *     description: Returns approved movies currently showing in the cinema. Uses stored Finnish age classification when available, otherwise retrieves Finnish or estimated classification from TMDB.
   *     tags:
   *       - Movies
   *     responses:
   *       200:
   *         description: Currently showing movies retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: array
   *               items:
   *                 $ref: '#/components/schemas/ApprovedMovie'
   *       500:
   *         description: Failed to fetch movies.
   */
  router.get("/now-playing", async (req, res) => {
    try {
      const data = await getApprovedMoviesByCategory(pool, "on-screen");

      const movies = await Promise.all(
        data.map(async (movie) => ({
          ...movie,
          finnish_certification:
            movie.finnish_certification ||
            (await getFinnishTmdbCertification(movie.tmdb_id)),
        })),
      );

      return res.json(movies);
    } catch (error) {
      console.error("Failed to fetch on-screen movies:", error);

      return res.status(500).json({
        error: "Failed to fetch movies.",
      });
    }
  });

  /**
   * @swagger
   * /api/movies/upcoming:
   *   get:
   *     summary: Get upcoming movies
   *     description: Returns approved upcoming movies. Uses stored Finnish age classification when available, otherwise retrieves Finnish or estimated classification from TMDB.
   *     tags:
   *       - Movies
   *     responses:
   *       200:
   *         description: Upcoming movies retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: array
   *               items:
   *                 $ref: '#/components/schemas/ApprovedMovie'
   *       500:
   *         description: Failed to fetch upcoming movies.
   */
  router.get("/upcoming", async (req, res) => {
    try {
      const data = await getApprovedMoviesByCategory(pool, "upcoming");

      const movies = await Promise.all(
        data.map(async (movie) => ({
          ...movie,
          finnish_certification:
            movie.finnish_certification ||
            (await getFinnishTmdbCertification(movie.tmdb_id)),
        })),
      );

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
   * @swagger
   * /api/movies/admin/candidates/now-playing:
   *   get:
   *     summary: Get TMDB now-playing candidates
   *     description: Retrieves current now-playing movie candidates directly from TMDB. Admin access required.
   *     tags:
   *       - Movie Administration
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: TMDB movie candidates retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: array
   *               items:
   *                 $ref: '#/components/schemas/TmdbMovieCandidate'
   *       403:
   *         description: Admin access required.
   *       502:
   *         description: TMDB service unavailable.
   */

  router.get(
    "/admin/candidates/now-playing",
    requireAdmin,
    async (req, res) => {
      try {
        const data = await fetchTmdb(
          "/movie/now_playing?language=en-US&page=1",
        );

        const movies = await Promise.all(
          (data.results || []).map(async (movie) => ({
            ...movie,
            ...(await getMovieClassificationData(movie)),
          })),
        );

        return res.json(movies);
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
   * @swagger
   * /api/movies/admin/candidates/upcoming:
   *   get:
   *     summary: Get TMDB upcoming candidates
   *     description: Retrieves upcoming movie candidates directly from TMDB. Admin access required.
   *     tags:
   *       - Movie Administration
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: Upcoming TMDB candidates retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: array
   *               items:
   *                 $ref: '#/components/schemas/TmdbMovieCandidate'
   *       403:
   *         description: Admin access required.
   *       502:
   *         description: TMDB service unavailable.
   */
  router.get("/admin/candidates/upcoming", requireAdmin, async (req, res) => {
    try {
      const data = await fetchTmdb("/movie/upcoming?language=en-US&page=1");

      const movies = await Promise.all(
        (data.results || []).map(async (movie) => ({
          ...movie,
          ...(await getMovieClassificationData(movie)),
        })),
      );

      return res.json(movies);
    } catch (error) {
      console.error("Error fetching upcoming candidates:", error);
      return res.status(502).json({
        error: "Failed to fetch movie candidates from TMDB.",
      });
    }
  });

  // ==================================================
  // ADMIN IMPORTED MOVIES
  // ==================================================

  /**
   * @swagger
   * /api/movies/admin/imported:
   *   get:
   *     summary: Get all imported movies
   *     description: Returns all movies imported into the cinema database, including inactive movies. Admin access required.
   *     tags:
   *       - Movie Administration
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: Imported movies retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: array
   *               items:
   *                 $ref: '#/components/schemas/ApprovedMovie'
   *       403:
   *         description: Admin access required.
   *       500:
   *         description: Failed to fetch imported movies.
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
   * @swagger
   * /api/movies/admin/{id}/status:
   *   patch:
   *     summary: Enable or disable an imported movie
   *     description: >
   *       Updates the active status of an imported movie.
   *       A movie can only be disabled if it has no associated showtimes,
   *       including past, ongoing, and future showtimes.
   *       If any showtimes exist, the request is rejected with HTTP 409.
   *       Enabling a movie is allowed regardless of its showtimes.
   *       Admin access required.
   *     tags:
   *       - Movie Administration
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         description: TMDB ID of the imported movie.
   *         schema:
   *           type: integer
   *           example: 550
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
   *                 description: Set true to enable the movie or false to disable it.
   *                 example: false
   *     responses:
   *       200:
   *         description: Movie status updated successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 message:
   *                   type: string
   *                   example: Movie disabled successfully.
   *                 movie:
   *                   type: object
   *                   properties:
   *                     id:
   *                       type: integer
   *                       example: 550
   *                     tmdb_id:
   *                       type: integer
   *                       example: 550
   *                     title:
   *                       type: string
   *                       example: Fight Club
   *                     poster_path:
   *                       type: string
   *                       nullable: true
   *                       example: /path/to/poster.jpg
   *                     catalogue_category:
   *                       type: string
   *                       example: standard
   *                     is_active:
   *                       type: boolean
   *                       example: false
   *       400:
   *         description: Invalid TMDB movie ID or invalid isActive value.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 error:
   *                   type: string
   *                   examples:
   *                     invalidId:
   *                       value: A valid TMDB movie ID is required.
   *                     invalidStatus:
   *                       value: isActive must be true or false.
   *       403:
   *         description: Admin access required.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 error:
   *                   type: string
   *                   example: Forbidden
   *                 message:
   *                   type: string
   *                   example: Admin access required.
   *       404:
   *         description: Movie not found.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 error:
   *                   type: string
   *                   example: Movie not found.
   *       409:
   *         description: Movie cannot be disabled because it has associated showtimes.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 error:
   *                   type: string
   *                   example: Cannot disable this movie because it has showtimes. Delete all associated showtimes first.
   *       500:
   *         description: Server error while updating movie status.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 error:
   *                   type: string
   *                   example: Failed to update movie status.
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

      if (movie.blocked) {
        return res.status(409).json({
          error:
            "Cannot disable this movie because it has showtimes. Delete all associated showtimes first.",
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
   * @swagger
   * /api/movies/admin/import:
   *   post:
   *     summary: Import a movie from TMDB
   *     description: Imports a movie into the cinema database, retrieves Finnish age classification from KAVI when available, and uses TMDB as a fallback. Admin access required.
   *     tags:
   *       - Movie Administration
   *     security:
   *       - cookieAuth: []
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
   *                 description: TMDB movie ID.
   *                 example: 550
   *               category:
   *                 type: string
   *                 enum:
   *                   - on-screen
   *                   - upcoming
   *                 example: upcoming
   *               originalPrice:
   *                 type: number
   *                 format: float
   *                 nullable: true
   *                 example: 14.38
   *               increaseEnabled:
   *                 type: boolean
   *                 description: Whether the configured price increase should be applied.
   *                 example: false
   *     responses:
   *       201:
   *         description: Movie imported successfully.
   *       400:
   *         description: Invalid input or movie import failed.
   *       403:
   *         description: Admin access required.
   */
  router.post("/admin/import", requireAdmin, async (req, res) => {
    try {
      const {
        tmdbId,
        category,
        originalPrice,
        increaseEnabled,
        finnishCertification: adminCertification,
      } = req.body;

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

      // 1. Fetch movie details from TMDB.
      const movie = await fetchTmdb(`/movie/${parsedTmdbId}?language=en-US`);

      if (!movie.id || Number(movie.id) !== parsedTmdbId) {
        return res.status(404).json({
          error: "Movie not found on TMDB.",
        });
      }

      const classificationData = await getMovieClassificationData(movie);

      let kaviData = classificationData.kavi_data;
      let finnishCertification = classificationData.finnish_certification;

      // 2. KAVI is the primary source.
      try {
        if (kaviData) {
          console.log(
            `KAVI record found for ${movie.title}; age limit: ${
              finnishCertification || "not provided"
            }`,
          );
        } else {
          console.log(`No matching KAVI record found for: ${movie.title}`);
        }
      } catch (error) {
        console.warn(
          "KAVI Finnish classification lookup failed:",
          error.message,
        );
      }

      // Use the admin's selected classification when provided.
      if (adminCertification !== undefined && adminCertification !== null) {
        const selectedCertification = String(adminCertification)
          .trim()
          .toUpperCase();

        if (!["S", "7", "12", "16", "18"].includes(selectedCertification)) {
          return res.status(400).json({
            error: "Invalid Finnish age classification.",
          });
        }

        finnishCertification = selectedCertification;
      }

      // 4. Pass both values to movieModel.js for storage.
      movie.kavi_data = kaviData;
      movie.finnish_certification = finnishCertification;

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
   * @swagger
   * /api/movies/movie/{id}:
   *   get:
   *     summary: Get movie details
   *     description: Retrieves details, cast and trailer for an approved cinema movie. Uses local database information if TMDB is unavailable.
   *     tags:
   *       - Movies
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         description: TMDB movie ID.
   *         schema:
   *           type: integer
   *           example: 550
   *     responses:
   *       200:
   *         description: Movie details retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/MovieDetailsResponse'
   *       400:
   *         description: Invalid movie ID.
   *       404:
   *         description: Movie has not been approved by the cinema.
   *       500:
   *         description: Failed to fetch movie details.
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
          details: {
            ...details,
            finnish_certification: approvedMovie.finnish_certification || null,
            requires_age_verification: approvedMovie.requires_age_verification,
            tmdb_rating:
              approvedMovie.tmdb_rating ?? details.vote_average ?? null,
            kavi_data: approvedMovie.kavi_data || null,
          },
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

  // ==================================================
  // PUBLIC MOVIE ARTWORK (TMDB)
  // ==================================================

  /**
   * @swagger
   * /api/movies/{id}/images:
   *   get:
   *     summary: Get movie posters, backdrops and logos
   *     description: Retrieves available movie artwork from TMDB for an approved cinema movie.
   *     tags:
   *       - Movies
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Movie artwork retrieved successfully.
   *       404:
   *         description: Movie not found.
   *       502:
   *         description: TMDB artwork service unavailable.
   */
  router.get("/:id/images", async (req, res) => {
    const tmdbId = Number(req.params.id);

    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return res.status(400).json({
        error: "Invalid movie ID.",
      });
    }

    try {
      // Only return artwork for movies approved by Rio Cinema.
      const approvedMovie = await getApprovedMovieByTmdbId(pool, tmdbId);

      if (!approvedMovie) {
        return res.status(404).json({
          error: "Movie not found.",
          message: "This movie has not been approved by the cinema.",
        });
      }

      const artwork = await fetchTmdb(
        `/movie/${tmdbId}/images?include_image_language=en,null`,
      );

      return res.json({
        tmdb_id: tmdbId,
        title: approvedMovie.title,
        backdrops: artwork.backdrops || [],
        posters: artwork.posters || [],
        logos: artwork.logos || [],
      });
    } catch (error) {
      console.error(`Failed to fetch artwork for movie ${tmdbId}:`, error);

      return res.status(502).json({
        error: "Could not fetch movie artwork from TMDB.",
      });
    }
  });

  // ==================================================
  // ADMIN DELETE MOVIE
  // ==================================================

  /**
   * @swagger
   * /api/movies/admin/{tmdbId}:
   *   delete:
   *     summary: Delete an imported movie
   *     description: >
   *       Permanently deletes an imported movie only if it has no associated
   *       showtimes, including past, ongoing, and future showtimes.
   *       If any showtimes exist, deletion is rejected with HTTP 409.
   *       Admin access required.
   *     tags:
   *       - Movie Administration
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: tmdbId
   *         required: true
   *         description: TMDB ID of the movie to delete.
   *         schema:
   *           type: integer
   *           example: 550
   *     responses:
   *       200:
   *         description: Movie deleted successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: Movie deleted successfully.
   *       400:
   *         description: Invalid TMDB ID.
   *       403:
   *         description: Admin access required.
   *       404:
   *         description: Movie not found.
   *       409:
   *         description: Movie cannot be deleted because it has associated showtimes.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 error:
   *                   type: string
   *                   example: Cannot delete this movie because it has associated showtimes. Delete all associated showtimes first.
   *       500:
   *         description: Internal server error.
   */

  router.delete("/admin/:tmdbId", requireAdmin, async (req, res) => {
    try {
      const tmdbId = Number(req.params.tmdbId);

      if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
        return res.status(400).json({
          error: "Invalid TMDB ID.",
        });
      }

      const result = await deleteMovie(pool, tmdbId);

      if (!result) {
        return res.status(404).json({
          error: "Movie not found.",
        });
      }

      if (!result.deleted) {
        return res.status(409).json({
          error:
            "Cannot delete this movie because it has associated showtimes. Delete all associated showtimes first.",
        });
      }

      return res.json({
        message: "Movie deleted successfully.",
      });
    } catch (error) {
      console.error("Error deleting movie:", error);

      return res.status(500).json({
        error: "Could not delete movie.",
      });
    }
  });

  //Helper function to get finnish rating , incase unavailable convert american rating to finnish
  async function getFinnishTmdbCertification(movieId) {
    try {
      const data = await fetchTmdb(`/movie/${movieId}/release_dates`);
      const results = data.results || [];

      const certificationPriority = [3, 2, 1, 4, 5, 6];

      // Helper to get the preferred certification from a country
      function getCertification(countryCode) {
        const country = results.find((item) => item.iso_3166_1 === countryCode);

        const releases = country?.release_dates || [];

        for (const releaseType of certificationPriority) {
          const match = releases.find(
            (release) =>
              release.type === releaseType &&
              typeof release.certification === "string" &&
              release.certification.trim() !== "",
          );

          if (match) return match.certification.trim();
        }

        const fallback = releases.find(
          (release) =>
            typeof release.certification === "string" &&
            release.certification.trim() !== "",
        );

        return fallback?.certification.trim() || null;
      }

      // 1. Prefer official Finnish certification
      const finnishRating = getCertification("FI");

      if (finnishRating) {
        return finnishRating;
      }

      // 2. Get US certification
      const usRating = getCertification("US");

      if (!usRating) {
        return null;
      }

      // 3. Approximate US rating as a Finnish age category

      const usToFinnish = {
        G: "S",
        PG: "7",
        "PG-13": "12",
        R: "16",
        "NC-17": "18",
      };

      return usToFinnish[usRating.toUpperCase()] || null;
    } catch (error) {
      console.warn(
        `Could not get movie certification for ${movieId}:`,
        error.message,
      );

      return null;
    }
  }

  async function getMovieClassificationData(movie) {
    let kaviData = null;
    let finnishCertification = null;

    try {
      kaviData = await fetchKaviFinnishCertification(movie);
      finnishCertification = getKaviCertification(kaviData);
    } catch (error) {
      console.warn(`KAVI lookup failed for ${movie.title}:`, error.message);
    }

    if (!finnishCertification) {
      finnishCertification = await getFinnishTmdbCertification(movie.id);
    }

    return {
      finnish_certification: finnishCertification,
      kavi_data: kaviData,
    };
  }

  return router;
};

/**
 * @swagger
 * components:
 *   schemas:
 *     ApprovedMovie:
 *       type: object
 *       description: Movie imported and approved by the cinema.
 *       properties:
 *         tmdb_id:
 *           type: integer
 *           example: 550
 *         title:
 *           type: string
 *           example: Fight Club
 *         category:
 *           type: string
 *           enum: [on-screen, upcoming]
 *         poster_path:
 *           type: string
 *           nullable: true
 *         release_date:
 *           type: string
 *           nullable: true
 *           example: "1999-10-15"
 *         runtime_minutes:
 *           type: integer
 *           nullable: true
 *         original_price:
 *           type: number
 *           format: float
 *           example: 14.38
 *         finnish_certification:
 *           type: string
 *           nullable: true
 *           enum: [S, "7", "12", "16", "18"]
 *         tmdb_rating:
 *           type: number
 *           format: float
 *           nullable: true
 *         kavi_data:
 *           type: object
 *           nullable: true
 *           additionalProperties: true
 *
 *     TmdbMovieCandidate:
 *       type: object
 *       description: Movie candidate returned by TMDB.
 *       properties:
 *         id:
 *           type: integer
 *           example: 550
 *         title:
 *           type: string
 *           example: Fight Club
 *         overview:
 *           type: string
 *         release_date:
 *           type: string
 *           nullable: true
 *         poster_path:
 *           type: string
 *           nullable: true
 *         vote_average:
 *           type: number
 *         genre_ids:
 *           type: array
 *           items:
 *             type: integer
 *
 *     MovieDetailsResponse:
 *       type: object
 *       properties:
 *         details:
 *           type: object
 *           additionalProperties: true
 *           properties:
 *             id:
 *               type: integer
 *             title:
 *               type: string
 *             finnish_certification:
 *               type: string
 *               nullable: true
 *             tmdb_rating:
 *               type: number
 *               nullable: true
 *             kavi_data:
 *               type: object
 *               nullable: true
 *               additionalProperties: true
 *         cast:
 *           type: array
 *           items:
 *             type: object
 *             additionalProperties: true
 *         trailer:
 *           type: object
 *           nullable: true
 *           additionalProperties: true
 */
