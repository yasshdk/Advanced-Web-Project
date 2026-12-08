const express = require("express");

const {
  getShowtimesByMovieId,
  getEnabledMoviesForScheduling,
  getAuditoriums,
  getAdminShowtimesByDateRange,
  createShowtime,
  deleteShowtime,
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

  /**
   * @openapi
   * /api/showtimes/movie/{movieId}:
   *   get:
   *     summary: Get showtimes for a specific movie (Public)
   *     description: Retrieves active showtimes for a given movie ID. If the auditorium query parameter is omitted or empty, showtimes for all theaters are returned.
   *     tags:
   *       - Showtimes (Public)
   *     parameters:
   *       - in: path
   *         name: movieId
   *         required: true
   *         schema:
   *           type: integer
   *         description: The unique TMDB movie ID
   *       - in: query
   *         name: auditorium
   *         required: false
   *         schema:
   *           type: string
   *         description: Auditorium identifier filter (e.g., oulu-pohjola). Omit or leave empty to fetch all theaters.
   *     responses:
   *       200:
   *         description: List of showtimes retrieved successfully.
   *       400:
   *         description: Invalid movie ID format.
   *       500:
   *         description: Server error while fetching showtimes.
   */
  router.get("/movie/:movieId", async (req, res) => {
    const { movieId } = req.params;
    // If query param is omitted or empty, set to null (or handle all theaters in model)
    const auditoriumId = req.query.auditorium ? req.query.auditorium : null;

    try {
      if (!/^\d+$/.test(movieId)) {
        return res.status(400).json({ error: "Invalid movie ID." });
      }

      const showtimes = await getShowtimesByMovieId(
        pool,
        movieId,
        auditoriumId, // passes null when fetching all theaters
      );

      return res.json(showtimes);
    } catch (error) {
      console.error("Error fetching showtimes:", error);
      return res.status(500).json({ error: "Failed to fetch showtimes." });
    }
  });

  // --------------------------------------------------
  // ADMIN: Get active movies available for scheduling.
  // GET /api/showtimes/admin/movies
  // --------------------------------------------------

  /**
   * @openapi
   * /api/showtimes/admin/movies:
   *   get:
   *     summary: Get enabled movies for scheduling (Admin)
   *     description: Retrieves a list of active movies available for scheduling showtimes. Requires admin session.
   *     tags:
   *       - Showtimes (Admin)
   *     responses:
   *       200:
   *         description: List of enabled movies retrieved successfully.
   *       401:
   *         description: Unauthorized (Not logged in).
   *       403:
   *         description: Forbidden (Admin access required).
   *       500:
   *         description: Server error while fetching scheduling movies.
   */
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
  // ADMIN: Delete a showtime.
  // DELETE /api/showtimes/admin/:showtimeId
  // --------------------------------------------------

  /**
   * @openapi
   * /api/showtimes/admin/{showtimeId}:
   *   delete:
   *     summary: Delete a showtime (Admin)
   *     description: Deletes a showtime if it has no existing bookings. Showtimes with bookings cannot be deleted to prevent accidental deletion of booking records. Requires admin session.
   *     tags:
   *       - Showtimes (Admin)
   *     parameters:
   *       - in: path
   *         name: showtimeId
   *         required: true
   *         schema:
   *           type: integer
   *         description: The ID of the showtime to delete.
   *     responses:
   *       200:
   *         description: Showtime deleted successfully.
   *       400:
   *         description: Invalid showtime ID.
   *       401:
   *         description: Unauthorized (Not logged in).
   *       403:
   *         description: Forbidden (Admin access required).
   *       404:
   *         description: Showtime not found.
   *       409:
   *         description: Showtime cannot be deleted because it has existing bookings.
   *       500:
   *         description: Server error while deleting showtime.
   */
  router.delete("/admin/:showtimeId", requireAdmin, async (req, res) => {
    const { showtimeId } = req.params;

    try {
      // Validate the showtime ID.
      if (!/^\d+$/.test(showtimeId)) {
        return res.status(400).json({
          error: "Invalid showtime ID.",
        });
      }

      const result = await deleteShowtime(pool, Number(showtimeId));

      if (result.notFound) {
        return res.status(404).json({
          error: "Showtime not found.",
        });
      }

      if (result.hasPrivateRequest) {
        return res.status(409).json({
          error:
            "This showtime cannot be deleted because it is linked to a private screening request.",
        });
      }

      if (result.hasBookings) {
        return res.status(409).json({
          error:
            "This showtime cannot be deleted because it has existing bookings.",
        });
      }

      if (!result.deleted) {
        return res.status(500).json({
          error: "Failed to delete showtime.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Showtime deleted successfully.",
      });
    } catch (error) {
      console.error("Error deleting showtime:", error);

      return res.status(500).json({
        error: "Failed to delete showtime.",
      });
    }
  });

  // --------------------------------------------------
  // ADMIN: Get auditoriums.
  // GET /api/showtimes/admin/auditoriums
  // --------------------------------------------------

  /**
   * @openapi
   * /api/showtimes/admin/auditoriums:
   *   get:
   *     summary: Get auditoriums (Admin)
   *     description: Retrieves all available auditoriums for screening scheduling. Requires admin session.
   *     tags:
   *       - Showtimes (Admin)
   *     responses:
   *       200:
   *         description: List of auditoriums retrieved successfully.
   *       401:
   *         description: Unauthorized (Not logged in).
   *       403:
   *         description: Forbidden (Admin access required).
   *       500:
   *         description: Server error while fetching auditoriums.
   */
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

  /**
   * @openapi
   * /api/showtimes/admin/calendar:
   *   get:
   *     summary: Get scheduling calendar and date range (Admin)
   *     description: Retrieves the permitted scheduling date boundaries and existing showtimes within that range. Requires admin session.
   *     tags:
   *       - Showtimes (Admin)
   *     responses:
   *       200:
   *         description: Calendar details retrieved successfully.
   *       401:
   *         description: Unauthorized (Not logged in).
   *       403:
   *         description: Forbidden (Admin access required).
   *       500:
   *         description: Server error while fetching calendar.
   */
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

  /**
   * @openapi
   * /api/showtimes/admin:
   *   post:
   *     summary: Create a public or private showtime (Admin)
   *     description: >
   *       Creates a new movie showtime in an auditorium.
   *       Administrators can create either public showtimes or private
   *       screenings. Private screening creation requires a valid
   *       private screening request, a paid invoice, and matching
   *       movie, auditorium, date and time information.
   *       The backend validates scheduling rules, calculates ticket
   *       prices and prevents overlapping showtimes in the same auditorium.
   *       Requires administrator authentication.
   *     tags:
   *       - Showtimes (Admin)
   *     security:
   *       - cookieAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - movieId
   *               - auditoriumId
   *               - showDate
   *               - startTime
   *             properties:
   *               movieId:
   *                 type: integer
   *                 description: TMDB ID of the selected active movie.
   *                 example: 1400837
   *               auditoriumId:
   *                 type: string
   *                 description: Unique identifier of the selected auditorium.
   *                 example: oulu-1
   *               showDate:
   *                 type: string
   *                 format: date
   *                 description: Screening date in YYYY-MM-DD format.
   *                 example: "2027-01-15"
   *               startTime:
   *                 type: string
   *                 description: Screening start time in HH:MM format.
   *                 example: "18:00"
   *               isPrivate:
   *                 type: boolean
   *                 default: false
   *                 description: >
   *                   Set to true to create a private screening.
   *                   If omitted, the showtime is public.
   *                 example: false
   *               privateScreeningRequestId:
   *                 type: integer
   *                 nullable: true
   *                 description: >
   *                   ID of the associated private screening request.
   *                   Required when creating a private screening.
   *                   The invoice must be paid and the selected movie,
   *                   auditorium, date and time must match the invoice.
   *                 example: 12
   *     responses:
   *       201:
   *         description: Showtime created successfully.
   *       400:
   *         description: >
   *           Invalid input, invalid auditorium, or private screening
   *           request validation failed.
   *       401:
   *         description: User is not logged in.
   *       403:
   *         description: Administrator access required.
   *       404:
   *         description: Movie not found or is disabled.
   *       409:
   *         description: >
   *           Scheduling conflict, overlapping showtime, or invalid
   *           private screening booking state.
   *       500:
   *         description: Server error while creating showtime.
   */

  router.post("/admin", requireAdmin, async (req, res) => {
    try {
      const {
        movieId,
        auditoriumId,
        showDate,
        startTime,
        isPrivate = false,
        privateScreeningRequestId = null,
      } = req.body;

      if (typeof isPrivate !== "boolean") {
        return res.status(400).json({
          error: "Private screening must be true or false.",
        });
      }

      if (
        privateScreeningRequestId !== null &&
        (!isPrivate ||
          !Number.isSafeInteger(Number(privateScreeningRequestId)) ||
          Number(privateScreeningRequestId) <= 0)
      ) {
        return res.status(400).json({
          error: "Invalid private screening request selection.",
        });
      }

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
      const schedule = await validateShowtimeInput(pool, {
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
        endsAt: schedule.endsAt,
        pricing,
        screeningType: isPrivate ? "private" : "public",
        privateScreeningRequestId:
          privateScreeningRequestId === null
            ? null
            : Number(privateScreeningRequestId),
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
      // Handle application validation errors.
      if ([400, 404, 409].includes(error.status)) {
        return res.status(error.status).json({
          error: error.message,
        });
      }

      return res.status(500).json({
        error: "Failed to create showtime.",
      });
    }
  });

  return router;
};
