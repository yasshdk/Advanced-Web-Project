const express = require("express");
const Stripe = require("stripe");
const stripe = Stripe(process.env.STRIPE_KEY);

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

      const userData = await getUserEmail(pool, userId);

      const userEmail = userData.email || req.session.email || "";

      const bookings = await getUserBookings(pool, userId, userEmail);

      console.log(
        `Profile bookings loaded for user ${userId}:`,
        bookings.length,
      );

      return res.status(200).json({
        success: true,
        bookings,
        loyalty: {
          ticketCount: userData.loyalty_ticket_count,
          rewardsAvailable: userData.loyalty_rewards_available,
        },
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

  /**
   * @swagger
   * /api/user/reservations/{groupId}/stripe-checkout:
   *   post:
   *     summary: Create Stripe Checkout for an existing reservation
   *     description: >
   *       Creates a Stripe Checkout Session for an unpaid reservation group
   *       belonging to the authenticated user. Reservation details and price
   *       are retrieved from the database.
   *     tags:
   *       - User
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: groupId
   *         required: true
   *         schema:
   *           type: string
   *         description: Existing reservation group ID.
   *     responses:
   *       200:
   *         description: Stripe Checkout Session created successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 id:
   *                   type: string
   *                   example: cs_test_123456
   *                 url:
   *                   type: string
   *                   format: uri
   *       401:
   *         description: User is not authenticated.
   *       404:
   *         description: Reservation group not found.
   *       409:
   *         description: Reservation is expired, already paid, or not eligible for checkout.
   *       500:
   *         description: Failed to create Stripe Checkout Session.
   */
  router.post(
    "/reservations/:groupId/stripe-checkout",
    requireAuth,
    async (req, res) => {
      const { groupId } = req.params;
      const userId = req.session.userId;

      let checkoutSession;

      try {
        const client = await pool.connect();

        let reservation;

        try {
          await client.query("BEGIN");

          const result = await client.query(
            `
            SELECT
              reservation_group_id,
              user_id,
              showtime_id,
              seat_number,
              status,
              payment_id,
              expires_at,
              total_price,
              customer_email,
              stripe_checkout_session_id
            FROM public.bookings
            WHERE reservation_group_id = $1
              AND user_id = $2
            ORDER BY seat_number
            FOR UPDATE
            `,
            [groupId, userId],
          );

          const bookings = result.rows;

          if (bookings.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({
              success: false,
              message: "Reservation group not found.",
            });
          }

          const first = bookings[0];

          const validGroup = bookings.every(
            (booking) =>
              booking.status === "reserved" &&
              booking.payment_id === null &&
              Number(booking.showtime_id) === Number(first.showtime_id) &&
              Number(booking.total_price) === Number(first.total_price) &&
              booking.customer_email === first.customer_email,
          );

          if (!validGroup) {
            await client.query("ROLLBACK");
            return res.status(409).json({
              success: false,
              message: "Reservation is not eligible for payment.",
            });
          }

          const expiry = new Date(first.expires_at);

          if (!Number.isFinite(expiry.getTime()) || expiry <= new Date()) {
            await client.query("ROLLBACK");
            return res.status(409).json({
              success: false,
              message:
                "Reservation has expired. Please make a new reservation.",
            });
          }

          if (!first.customer_email || Number(first.total_price) <= 0) {
            await client.query("ROLLBACK");
            return res.status(409).json({
              success: false,
              message: "Reservation is missing valid payment details.",
            });
          }

          if (
            bookings.some(
              (booking) =>
                booking.stripe_checkout_session_id !==
                first.stripe_checkout_session_id,
            )
          ) {
            await client.query("ROLLBACK");
            return res.status(409).json({
              success: false,
              message: "Reservation has inconsistent checkout details.",
            });
          }

          // Reuse an existing open Checkout Session if possible.
          if (first.stripe_checkout_session_id) {
            const existingSession = await stripe.checkout.sessions.retrieve(
              first.stripe_checkout_session_id,
            );

            if (
              existingSession.status === "open" &&
              existingSession.payment_status !== "paid"
            ) {
              await client.query("COMMIT");

              return res.status(200).json({
                id: existingSession.id,
                url: existingSession.url,
              });
            }

            if (existingSession.payment_status === "paid") {
              await client.query("ROLLBACK");
              return res.status(409).json({
                success: false,
                message: "This reservation has already been paid.",
              });
            }
          }

          const seatNumbers = bookings.map((booking) =>
            Number(booking.seat_number),
          );

          if (
            seatNumbers.length === 0 ||
            seatNumbers.length > 6 ||
            seatNumbers.some((seat) => !Number.isInteger(seat) || seat <= 0) ||
            new Set(seatNumbers).size !== seatNumbers.length
          ) {
            await client.query("ROLLBACK");
            return res.status(409).json({
              success: false,
              message: "Reservation contains invalid seat numbers.",
            });
          }

          reservation = {
            showtimeId: Number(first.showtime_id),
            seatNumbers,
            amount: Math.round(Number(first.total_price) * 100),
            customerEmail: first.customer_email,
          };

          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }

        const clientUrl = (
          process.env.CLIENT_URL || "http://localhost:3000"
        ).replace(/\/$/, "");

        checkoutSession = await stripe.checkout.sessions.create({
          payment_method_types: ["card"],
          mode: "payment",

          success_url: `${clientUrl}/profile?payment=success&reservationGroupId=${encodeURIComponent(groupId)}&session_id={CHECKOUT_SESSION_ID}`,

          cancel_url: `${clientUrl}/profile?payment=cancelled`,

          customer_email: reservation.customerEmail,

          line_items: [
            {
              price_data: {
                currency: "eur",
                product_data: {
                  name: `Rio Cinema tickets (${reservation.seatNumbers.length} seats)`,
                },
                unit_amount: reservation.amount,
              },
              quantity: 1,
            },
          ],

          metadata: {
            reservationGroupId: String(groupId),
            userId: String(userId),
            showtimeId: String(reservation.showtimeId),
            seatNumbers: JSON.stringify(reservation.seatNumbers),
            paymentType: "existing_reservation",
          },
        });

        const updateResult = await pool.query(
          `
          UPDATE public.bookings
          SET stripe_checkout_session_id = $1
          WHERE reservation_group_id = $2
            AND user_id = $3
            AND status = 'reserved'
            AND payment_id IS NULL
          `,
          [checkoutSession.id, groupId, userId],
        );

        if (updateResult.rowCount !== reservation.seatNumbers.length) {
          // Do not delete the reservation. The payment may still be attempted.
          try {
            await stripe.checkout.sessions.expire(checkoutSession.id);
          } catch (expireError) {
            console.error(
              "Could not expire incomplete Checkout Session:",
              expireError.message,
            );
          }

          return res.status(409).json({
            success: false,
            message:
              "Could not associate Checkout Session with all reservations.",
          });
        }

        return res.status(200).json({
          id: checkoutSession.id,
          url: checkoutSession.url,
        });
      } catch (error) {
        console.error("Existing reservation Stripe checkout error:", error);

        return res.status(500).json({
          success: false,
          message: "Unable to create Stripe Checkout Session.",
        });
      }
    },
  );

  return router;
}

module.exports = userRouter;
