// backend/routes/showtimes.js

const express = require("express");

const {
  getShowtimesByMovieId,
  getEnabledMoviesForScheduling,
  getAuditoriums,
  getAdminShowtimesByDateRange,
  createShowtime,
} = require("../models/showtimeModel");

const {
  getSchedulingDateRange,
  validateShowtimeInput,
} = require("../services/ShowtimeRules");

const { calculateTicketPrice } = require("../services/PricingRules");

module.exports = function (pool) {
  const router = express.Router();

  // Admin authentication for scheduling endpoints.
  function requireAdmin(req, res, next) {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        error: "Please log in to continue.",
      });
    }

    if (req.session.role !== "admin") {
      return res.status(403).json({
        error: "Administrator access required.",
      });
    }

    next();
  }

  // --------------------------------------------------
  // PUBLIC: Fetch showtimes for a movie.
  // Existing customer functionality is preserved.
  // GET /api/showtimes/movie/:movieId
  // --------------------------------------------------

  router.get("/movie/:movieId", async (req, res) => {
    const { movieId } = req.params;
    const auditoriumId = req.query.auditorium || "oulu-pohjola";

    try {
      if (!/^\d+$/.test(movieId)) {
        return res.status(400).json({
          error: "Invalid movie ID.",
        });
      }

      const showtimes = await getShowtimesByMovieId(
        pool,
        movieId,
        auditoriumId,
      );

      return res.json(showtimes);
    } catch (error) {
      console.error("Error fetching showtimes:", error);

      return res.status(500).json({
        error: "Failed to fetch showtimes.",
      });
    }
  });

  // --------------------------------------------------
  // ADMIN: Get active movies available for scheduling.
  // GET /api/showtimes/admin/movies
  // --------------------------------------------------

  router.get("/admin/movies", requireAdmin, async (req, res) => {
    try {
      const movies = await getEnabledMoviesForScheduling(pool);

      return res.json({
        movies,
      });
    } catch (error) {
      console.error("Error fetching scheduling movies:", error);

      return res.status(500).json({
        error: "Failed to fetch movies for scheduling.",
      });
    }
  });

  // --------------------------------------------------
  // ADMIN: Get auditoriums.
  // GET /api/showtimes/admin/auditoriums
  // --------------------------------------------------

  router.get("/admin/auditoriums", requireAdmin, async (req, res) => {
    try {
      const auditoriums = await getAuditoriums(pool);

      return res.json({
        auditoriums,
      });
    } catch (error) {
      console.error("Error fetching auditoriums:", error);

      return res.status(500).json({
        error: "Failed to fetch auditoriums.",
      });
    }
  });

  // --------------------------------------------------
  // ADMIN: Get the permitted date range and showtimes.
  // GET /api/showtimes/admin/calendar
  // --------------------------------------------------

  router.get("/admin/calendar", requireAdmin, async (req, res) => {
    try {
      const dateRange = getSchedulingDateRange();

      const showtimes = await getAdminShowtimesByDateRange(
        pool,
        dateRange.firstDate,
        dateRange.lastDate,
      );

      return res.json({
        dateRange,
        showtimes,
      });
    } catch (error) {
      console.error("Error fetching scheduling calendar:", error);

      return res.status(500).json({
        error: "Failed to fetch scheduling calendar.",
      });
    }
  });

  // --------------------------------------------------
  // ADMIN: Create a public showtime.
  // POST /api/showtimes/admin
  // --------------------------------------------------

  router.post("/admin", requireAdmin, async (req, res) => {
    try {
      const { movieId, auditoriumId, showDate, startTime } = req.body;

      // Validate the movie ID.
      if (movieId === undefined || !/^\d+$/.test(String(movieId))) {
        return res.status(400).json({
          error: "Please select a valid movie.",
        });
      }

      // Validate the auditorium ID.
      if (
        typeof auditoriumId !== "string" ||
        auditoriumId.trim().length === 0
      ) {
        return res.status(400).json({
          error: "Please select an auditorium.",
        });
      }

      // Load active movies. Disabled movies are excluded.
      const movies = await getEnabledMoviesForScheduling(pool);

      const movie = movies.find(
        (item) => Number(item.tmdb_id) === Number(movieId),
      );

      if (!movie) {
        return res.status(404).json({
          error: "Movie not found or is disabled.",
        });
      }

      // Validate date, time and runtime through the business-rules service.
      validateShowtimeInput({
        showDate,
        startTime,
        runtimeMinutes: Number(movie.runtime_minutes),
      });

      // Calculate authoritative ticket price through PricingRules.
      const pricing = calculateTicketPrice(
        movie.original_price,
        movie.price_increase_enabled,
      );

      // Save the showtime.
      // The database trigger calculates ends_at.
      // The database exclusion constraint prevents auditorium overlaps.
      const showtime = await createShowtime(pool, {
        movieId: Number(movieId),
        auditoriumId: auditoriumId.trim(),
        showDate,
        startTime,
        pricing,
      });

      if (!showtime) {
        return res.status(404).json({
          error: "Movie not found or is disabled.",
        });
      }

      return res.status(201).json({
        success: true,
        message: "Showtime created successfully.",
        showtime,
      });
    } catch (error) {
      console.error("Error creating showtime:", error);

      // PostgreSQL exclusion constraint:
      // Two showtimes cannot overlap in the same auditorium.
      if (error.code === "23P01") {
        return res.status(409).json({
          error:
            "This auditorium already has a showtime during the selected period. Please choose another time or auditorium.",
        });
      }

      // Foreign-key violation, such as an invalid auditorium ID.
      if (error.code === "23503") {
        return res.status(400).json({
          error: "The selected auditorium is invalid.",
        });
      }

      // Business-rules validation errors.
      if (error.statusCode === 400) {
        return res.status(400).json({
          error: error.message,
          code: error.code,
        });
      }

      return res.status(500).json({
        error: "Failed to create showtime.",
      });
    }
  });

  return router;
};
