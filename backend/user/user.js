const express = require("express");

const {
  getUserEmail,
  getUserBookings,
  cancelReservationGroup,
  cancelUserBooking,
} = require("../models/userModel");

function userRouter(pool) {
  const router = express.Router();

  // --------------------------------------------------
  // AUTHENTICATION
  // --------------------------------------------------

  const requireAuth = (req, res, next) => {
    if (req.session && req.session.userId) {
      return next();
    }

    return res.status(401).json({
      success: false,
      message: "Unauthorized: Please log in to continue",
    });
  };

  // --------------------------------------------------
  // GET ALL USER BOOKINGS
  // --------------------------------------------------

  /**
   * @swagger
   * /api/user/bookings:
   *   get:
   *     summary: Get all bookings for the logged-in user
   *     description: Retrieves all reserved and confirmed bookings belonging to the authenticated user.
   *     tags:
   *       - User
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: User bookings retrieved successfully
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 bookings:
   *                   type: array
   *                   items:
   *                     type: object
   *                     properties:
   *                       id:
   *                         type: integer
   *                       user_id:
   *                         type: integer
   *                       showtime_id:
   *                         type: integer
   *                       seat_number:
   *                         type: string
   *                       status:
   *                         type: string
   *                         example: confirmed
   *                       customer_email:
   *                         type: string
   *                       movie_title:
   *                         type: string
   *                       auditorium_name:
   *                         type: string
   *                       show_date:
   *                         type: string
   *                         format: date
   *                       start_time:
   *                         type: string
   *                       total_price:
   *                         type: number
   *       401:
   *         description: Unauthorized - Please log in
   *       500:
   *         description: Server error fetching user bookings
   */
  router.get("/bookings", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;

      const userEmail =
        (await getUserEmail(pool, userId)) || req.session.email || "";

      const bookings = await getUserBookings(pool, userId, userEmail);

      console.log(
        `Profile bookings loaded for user ${userId}:`,
        bookings.length,
      );

      return res.status(200).json({
        success: true,
        bookings,
      });
    } catch (err) {
      console.error("User bookings route error:", err);

      return res.status(500).json({
        success: false,
        message: "Server error fetching user bookings",
        error: err.message,
      });
    }
  });

  // --------------------------------------------------
  // CANCEL ENTIRE RESERVATION GROUP
  // --------------------------------------------------

  /**
   * @swagger
   * /api/user/reservations/{groupId}:
   *   delete:
   *     summary: Cancel an entire reservation group
   *     description: Cancels all reserved seats belonging to a reservation group for the authenticated user.
   *     tags:
   *       - User
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: groupId
   *         required: true
   *         description: Reservation group ID
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Reservation group successfully cancelled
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
   *                 deletedSeats:
   *                   type: integer
   *       401:
   *         description: Unauthorized
   *       404:
   *         description: Reservation group not found, already paid, or unauthorized
   *       500:
   *         description: Server error cancelling reservation group
   */
  router.delete("/reservations/:groupId", requireAuth, async (req, res) => {
    try {
      const { groupId } = req.params;
      const userId = req.session.userId;

      const deletedSeats = await cancelReservationGroup(pool, groupId, userId);

      if (deletedSeats === 0) {
        return res.status(404).json({
          success: false,
          message:
            "Reservation group not found, already paid, or unauthorized.",
        });
      }

      return res.json({
        success: true,
        message: "Reservation group successfully cancelled.",
        deletedSeats,
      });
    } catch (err) {
      console.error("Cancel reservation group error:", err);

      return res.status(500).json({
        success: false,
        message: "Server error cancelling reservation group",
      });
    }
  });

  // --------------------------------------------------
  // CANCEL INDIVIDUAL SEAT
  // --------------------------------------------------

  /**
   * @swagger
   * /api/user/bookings/{bookingId}:
   *   delete:
   *     summary: Cancel an individual booking
   *     description: Cancels an individual reserved seat belonging to the authenticated user.
   *     tags:
   *       - User
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: bookingId
   *         required: true
   *         description: Booking ID
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Individual booking successfully cancelled
   *       401:
   *         description: Unauthorized
   *       404:
   *         description: Booking not found, already paid, or unauthorized
   *       500:
   *         description: Server error cancelling individual booking
   */
  router.delete("/bookings/:bookingId", requireAuth, async (req, res) => {
    try {
      const { bookingId } = req.params;
      const userId = req.session.userId;

      const deleted = await cancelUserBooking(pool, bookingId, userId);

      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: "Booking not found, already paid, or unauthorized.",
        });
      }

      return res.json({
        success: true,
        message: "Individual seat successfully cancelled.",
      });
    } catch (err) {
      console.error("Cancel individual booking error:", err);

      return res.status(500).json({
        success: false,
        message: "Server error cancelling individual booking",
      });
    }
  });

  // --------------------------------------------------
  // USER MOVIE NOTIFICATIONS
  // --------------------------------------------------

  // Subscribe the logged-in user to notifications for a movie
  router.post("/notifications", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { movieId } = req.body;

      if (!Number.isInteger(Number(movieId)) || !movieId) {
        return res.status(400).json({
          success: false,
          message: "A valid movie ID is required.",
        });
      }

      const result = await pool.query(
        `INSERT INTO public.notifications (user_id, movie_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id, movie_id)
         DO UPDATE SET
           status = CASE
             WHEN notifications.status = 'cancelled' THEN 'pending'
             ELSE notifications.status
           END,
           notified_at = CASE
             WHEN notifications.status = 'cancelled' THEN NULL
             ELSE notifications.notified_at
           END
         RETURNING *`,
        [userId, Number(movieId)],
      );

      return res.status(201).json({
        success: true,
        message: "Movie notification subscription saved successfully.",
        notification: result.rows[0],
      });
    } catch (err) {
      console.error("Subscribe to movie notification error:", err);

      if (err.code === "23503") {
        return res.status(404).json({
          success: false,
          message: "Movie not found.",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Server error subscribing to movie notifications.",
      });
    }
  });

  // Check whether the logged-in user subscribed to a specific movie
  router.get("/notifications/movie/:movieId", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const movieId = Number(req.params.movieId);

      if (!Number.isInteger(movieId) || movieId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid movie ID.",
        });
      }

      const result = await pool.query(
        `SELECT id, movie_id, status, created_at, notified_at
         FROM public.notifications
         WHERE user_id = $1
           AND movie_id = $2`,
        [userId, movieId],
      );

      const notification = result.rows[0] || null;

      return res.status(200).json({
        success: true,
        subscribed:
          notification !== null && notification.status !== "cancelled",
        notification,
      });
    } catch (err) {
      console.error("Check movie notification error:", err);

      return res.status(500).json({
        success: false,
        message: "Server error checking movie notification.",
      });
    }
  });

  return router;
}

module.exports = userRouter;
