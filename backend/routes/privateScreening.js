const express = require("express");
const {
  createPrivateScreeningRequest,
  getAllPrivateScreeningRequests,
  updatePrivateScreeningStatus,
} = require("../models/privateScreening");

module.exports = function (pool) {
  const router = express.Router();

  // --- ADMIN-ONLY MIDDLEWARE ---
  const requireAdmin = (req, res, next) => {
    if (req.session && req.session.userId && req.session.role === "admin") {
      return next();
    }
    return res
      .status(403)
      .json({ message: "Forbidden: Admin access required" });
  };

  /**
   * @openapi
   * /api/private-screenings/requests:
   *   post:
   *     summary: Submit a private screening request
   *     description: Submits a corporate or private screening request for an auditorium at least 14 days in advance. The selected movie must exist and be active.
   *     tags:
   *       - Private Screenings
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - auditoriumId
   *               - movieId
   *               - requestedMovieTitle
   *               - preferredDate
   *               - preferredStartTime
   *               - guestCount
   *               - companyName
   *               - contactPerson
   *               - email
   *               - phone
   *               - refreshments
   *             properties:
   *               auditoriumId:
   *                 type: string
   *                 description: Identifier of the requested auditorium.
   *               movieId:
   *                 type: integer
   *                 description: TMDB ID of the selected movie from the movies table.
   *                 example: 1400837
   *               requestedMovieTitle:
   *                 type: string
   *                 description: Title of the selected movie.
   *                 example: Other Mommy
   *               preferredDate:
   *                 type: string
   *                 format: date
   *                 description: Preferred screening date (YYYY-MM-DD), at least 14 days from today.
   *               preferredStartTime:
   *                 type: string
   *                 description: Preferred start time (HH:MM format).
   *                 example: "14:00"
   *               guestCount:
   *                 type: integer
   *                 minimum: 1
   *                 description: Total number of guests attending.
   *               companyName:
   *                 type: string
   *                 description: Name of the organization or company.
   *               contactPerson:
   *                 type: string
   *                 description: Name of the primary contact person.
   *               email:
   *                 type: string
   *                 format: email
   *                 description: Contact email address.
   *               phone:
   *                 type: string
   *                 description: Contact phone number.
   *               refreshments:
   *                 type: boolean
   *                 description: Whether catering or refreshments are required.
   *               additionalNotes:
   *                 type: string
   *                 description: Optional extra notes or special requests.
   *     responses:
   *       201:
   *         description: Private screening request submitted successfully.
   *       400:
   *         description: Validation error, invalid movie, invalid email, guest count, time, or date less than 14 days out.
   *       500:
   *         description: Server error while submitting the request.
   */
  router.post("/requests", async (req, res) => {
    try {
      const {
        auditoriumId,
        movieId,
        requestedMovieTitle,
        preferredDate,
        preferredStartTime,
        guestCount,
        companyName,
        contactPerson,
        email,
        phone,
        refreshments,
        additionalNotes,
      } = req.body;

      const requiredFields = [
        auditoriumId,
        requestedMovieTitle,
        preferredDate,
        preferredStartTime,
        guestCount,
        companyName,
        contactPerson,
        email,
        phone,
      ];

      if (
        requiredFields.some(
          (field) =>
            field === undefined ||
            field === null ||
            String(field).trim() === "",
        )
      ) {
        return res.status(400).json({
          message: "Please fill in all required fields.",
        });
      }

      // Validate movie ID
      const numericMovieId = Number(movieId);

      if (
        movieId === undefined ||
        movieId === null ||
        String(movieId).trim() === "" ||
        !Number.isSafeInteger(numericMovieId) ||
        numericMovieId <= 0
      ) {
        return res.status(400).json({
          message: "Please select a valid movie.",
        });
      }

      // Check that the selected movie exists and is active
      const movieResult = await pool.query(
        `SELECT tmdb_id, title
         FROM public.movies
         WHERE tmdb_id = $1
           AND is_active = TRUE`,
        [numericMovieId],
      );

      if (movieResult.rows.length === 0) {
        return res.status(400).json({
          message: "Selected movie does not exist or is not available.",
        });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          message: "Please provide a valid email address.",
        });
      }

      const guests = Number(guestCount);

      if (!Number.isInteger(guests) || guests < 1) {
        return res.status(400).json({
          message: "Guest count must be a positive whole number.",
        });
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
        return res.status(400).json({
          message: "Invalid preferred date.",
        });
      }

      const requestedDate = new Date(`${preferredDate}T00:00:00.000Z`);

      if (
        Number.isNaN(requestedDate.getTime()) ||
        requestedDate.toISOString().slice(0, 10) !== preferredDate
      ) {
        return res.status(400).json({
          message: "Invalid preferred date.",
        });
      }

      const minimumDate = new Date();
      minimumDate.setUTCHours(0, 0, 0, 0);
      minimumDate.setUTCDate(minimumDate.getUTCDate() + 14);

      if (requestedDate < minimumDate) {
        return res.status(400).json({
          message: "Please request a date at least 14 days in advance.",
        });
      }

      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredStartTime)) {
        return res.status(400).json({
          message: "Invalid start time.",
        });
      }

      if (typeof refreshments !== "boolean") {
        return res.status(400).json({
          message: "Please specify whether refreshments are required.",
        });
      }

      const requestData = {
        auditoriumId,
        movieId: numericMovieId,
        requestedMovieTitle: requestedMovieTitle.trim(),
        preferredDate,
        preferredStartTime,
        guestCount: guests,
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        phone: phone.trim(),
        refreshments,
        additionalNotes:
          typeof additionalNotes === "string" ? additionalNotes.trim() : "",
      };

      const newRequest = await createPrivateScreeningRequest(pool, requestData);

      return res.status(201).json({
        message: "Private screening request submitted successfully.",
        request: newRequest,
      });
    } catch (error) {
      console.error("Private screening request error:", error);

      return res.status(error.status || 500).json({
        message: error.status
          ? error.message
          : "An error occurred while submitting your request.",
      });
    }
  });

  /**
   * @openapi
   * /api/private-screenings/admin/requests:
   *   get:
   *     summary: Get all private screening requests (Admin)
   *     description: Retrieves all submitted private screening requests. Requires administrator authentication.
   *     tags:
   *       - Private Screenings
   *     responses:
   *       200:
   *         description: Successfully retrieved list of private screening requests.
   *       401:
   *         description: Unauthorized - User is not logged in.
   *       403:
   *         description: Forbidden - User does not have administrator privileges.
   *       500:
   *         description: Server error while fetching private screening requests.
   */
  router.get("/admin/requests", requireAdmin, async (req, res) => {
    try {
      const requests = await getAllPrivateScreeningRequests(pool);
      return res.json(requests);
    } catch (error) {
      console.error("Error fetching admin private screenings:", error);
      return res
        .status(500)
        .json({ message: "Failed to fetch private screening requests." });
    }
  });

  /**
   * @swagger
   * /api/private-screenings/admin/requests/{id}/status:
   *   patch:
   *     summary: Update a private screening request status
   *     description: >
   *       Approves, rejects, or cancels a private screening request.
   *       When approving, the backend uses the movie_id saved in the request
   *       if movieId is not provided. If privatePrice is not provided,
   *       the movie's original_price is used.
   *     tags:
   *       - Private Screenings
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: Private screening request ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - status
   *             properties:
   *               status:
   *                 type: string
   *                 enum:
   *                   - pending
   *                   - approved
   *                   - rejected
   *                   - cancelled
   *                 example: approved
   *               adminNotes:
   *                 type: string
   *                 nullable: true
   *                 example: Approved for the requested date.
   *               movieId:
   *                 type: integer
   *                 nullable: true
   *                 description: >
   *                   Optional movie ID. If omitted during approval,
   *                   the movie ID saved in the private screening request is used.
   *                 example: 1400837
   *               privatePrice:
   *                 type: number
   *                 minimum: 0
   *                 nullable: true
   *                 description: >
   *                   Optional private screening price. If omitted,
   *                   the movie's original_price is used.
   *                 example: 12.50
   *     responses:
   *       200:
   *         description: Private screening request status updated successfully
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: Request status updated successfully.
   *                 request:
   *                   type: object
   *                   description: Updated private screening request, including created_showtime when approved.
   *       400:
   *         description: Invalid request ID, status, or missing/invalid movie information
   *       401:
   *         description: Authentication required
   *       403:
   *         description: Admin access required
   *       404:
   *         description: Private screening request not found
   *       409:
   *         description: Auditorium already has a screening scheduled during that time
   *       500:
   *         description: Server error
   */
  router.patch("/admin/requests/:id/status", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { status, adminNotes, movieId, privatePrice } = req.body;

      const validStatuses = ["pending", "approved", "rejected", "cancelled"];

      // Validate request ID.
      if (!/^\d+$/.test(id) || Number(id) <= 0) {
        return res.status(400).json({
          message: "Invalid request ID.",
        });
      }

      // Validate status.
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          message: "Invalid status value.",
        });
      }

      const updatedRequest = await updatePrivateScreeningStatus(
        pool,
        Number(id),
        status,
        adminNotes,
        movieId,
        privatePrice,
      );

      return res.status(200).json({
        message: "Request status updated successfully.",
        request: updatedRequest,
      });
    } catch (error) {
      console.error("Error updating screening request status:", {
        message: error.message,
        code: error.code,
        constraint: error.constraint,
        detail: error.detail,
      });

      // Handle PostgreSQL auditorium overlap constraint.
      if (error.code === "23P01") {
        return res.status(409).json({
          message:
            "This auditorium already has a screening scheduled during that time.",
        });
      }

      return res.status(error.status || 500).json({
        message: error.message || "Failed to update request status.",
      });
    }
  });

  return router;
};
