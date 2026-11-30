const express = require("express");
const Stripe = require("stripe");
const { randomUUID } = require("crypto");

const stripe = Stripe(process.env.STRIPE_KEY);

const {
  calculateTicketPricing,
  getCheckoutHoldExpiration,
} = require("../services/BookingRules");

const { validateSeatsForShowtime } = require("../models/bookingModel");

module.exports = (pool) => {
  const router = express.Router();

  /**
   * @swagger
   * /api/stripe/create-checkout-session:
   *   post:
   *     summary: Create a Stripe Checkout session and temporarily reserve seats
   *     description: >
   *       Validates selected seats and transfers existing temporary seat holds
   *       belonging to either a registered user or guest session into a Stripe
   *       reservation group. Calculates adult and child ticket prices and creates
   *       a Stripe Checkout Session.
   *     tags:
   *       - Stripe
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - showtimeId
   *             properties:
   *               showtimeId:
   *                 type: integer
   *                 example: 12
   *                 description: ID of the selected showtime.
   *               seatNumbers:
   *                 type: array
   *                 items:
   *                   type: integer
   *                 example: [1, 2, 3]
   *                 description: Selected seat numbers.
   *               seatNumber:
   *                 type: integer
   *                 example: 1
   *                 description: Single-seat alternative to seatNumbers.
   *               seats:
   *                 type: array
   *                 items:
   *                   type: integer
   *                 example: [1, 2]
   *                 description: Alternative array format for selected seats.
   *               basePrice:
   *                 type: number
   *                 default: 12
   *                 example: 12
   *                 description: Base adult ticket price in EUR.
   *               childCount:
   *                 type: integer
   *                 default: 0
   *                 example: 1
   *                 description: Number of child tickets. Children receive the existing 50 percent discount.
   *               email:
   *                 type: string
   *                 format: email
   *                 example: customer@example.com
   *                 description: Customer email if not available from the session.
   *               customerEmail:
   *                 type: string
   *                 format: email
   *                 example: customer@example.com
   *                 description: Alternative customer email field.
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
   *                   example: cs_test_123456789
   *                 url:
   *                   type: string
   *                   format: uri
   *                   example: https://checkout.stripe.com/c/pay/cs_test_example
   *       400:
   *         description: Invalid booking request, ticket price, child count, or missing customer email.
   *       409:
   *         description: One or more selected seats are unavailable, or the user's temporary holds have expired.
   *       500:
   *         description: Failed to create the Stripe Checkout Session or associate it with the reservations.
   */

  router.post("/create-checkout-session", async (req, res) => {
    let reservationGroupId = null;
    let checkoutSession = null;

    try {
      const {
        showtimeId,
        seatNumbers: requestedSeatNumbers,
        seatNumber,
        seats,
        basePrice = 12,
        childCount = 0,
      } = req.body;

      // 1. Normalize the different seat formats.
      let seatNumbers = requestedSeatNumbers || seats || seatNumber;

      if (!Array.isArray(seatNumbers)) {
        if (typeof seatNumbers === "string") {
          seatNumbers = seatNumbers.split(",");
        } else {
          seatNumbers = [seatNumbers];
        }
      }

      seatNumbers = seatNumbers
        .filter((seat) => seat !== undefined && seat !== null && seat !== "")
        .map(Number);

      // 2. Validate the request.
      if (
        !showtimeId ||
        seatNumbers.length === 0 ||
        seatNumbers.some((seat) => !Number.isInteger(seat) || seat <= 0)
      ) {
        return res.status(400).json({
          error: "Please provide a valid showtime and seat selection.",
        });
      }

      if (new Set(seatNumbers).size !== seatNumbers.length) {
        return res.status(400).json({
          error: "Duplicate seats are not allowed.",
        });
      }

      const normalizedBasePrice = Number(basePrice);
      const normalizedChildCount = Number(childCount);

      if (!Number.isFinite(normalizedBasePrice) || normalizedBasePrice <= 0) {
        return res.status(400).json({
          error: "Invalid ticket price.",
        });
      }

      if (
        !Number.isInteger(normalizedChildCount) ||
        normalizedChildCount < 0 ||
        normalizedChildCount > seatNumbers.length
      ) {
        return res.status(400).json({
          error: "Invalid number of child tickets.",
        });
      }

      // 3. Resolve customer identity and email.
      const customerEmail =
        req.session?.email || req.body.email || req.body.customerEmail;

      const loggedInUserId = req.session?.userId || null;

      // Guests must use the same session ID that owns their existing holds.
      let guestSessionId = null;

      if (!loggedInUserId) {
        if (!req.session.guestSessionId) {
          req.session.guestSessionId = randomUUID();
        }

        guestSessionId = req.session.guestSessionId;
      }

      if (!customerEmail) {
        return res.status(400).json({
          error: "Customer email is required.",
        });
      }

      // 4. Calculate ticket pricing.
      const pricing = calculateTicketPricing(
        normalizedBasePrice,
        seatNumbers.length,
        normalizedChildCount,
      );

      // 5. Validate selected seats.
      await validateSeatsForShowtime(
        pool,
        showtimeId,
        seatNumbers,
        customerEmail,
        loggedInUserId,
        0,
        guestSessionId,
      );

      // 6. Create a unique reservation group.
      reservationGroupId = randomUUID();

      const provisionalExpiresAt = getCheckoutHoldExpiration();

      // 7. Create temporary reservations in a transaction.
      const client = await pool.connect();

      try {
        await client.query("BEGIN");

        await client.query(
          `
          DELETE FROM public.bookings
          WHERE showtime_id = $1
            AND seat_number = ANY($2::int[])
            AND status = 'reserved'
            AND expires_at <= NOW()
          `,
          [showtimeId, seatNumbers],
        );

        if (loggedInUserId) {
          const holds = await client.query(
            `
            SELECT id, seat_number
            FROM public.bookings
            WHERE showtime_id = $1
              AND user_id = $2
              AND seat_number = ANY($3::int[])
              AND status = 'reserved'
              AND reservation_group_id IS NULL
              AND payment_id IS NULL
              AND expires_at > NOW()
            FOR UPDATE
            `,
            [showtimeId, loggedInUserId, seatNumbers],
          );

          if (holds.rowCount !== seatNumbers.length) {
            const error = new Error(
              "One or more of your seat reservations have expired. Please select your seats again.",
            );
            error.statusCode = 409;
            throw error;
          }

          const updateResult = await client.query(
            `
            UPDATE public.bookings
            SET reservation_group_id = $1,
                expires_at = $2,
                customer_email = $3,
                adult_count = $4,
                child_count = $5,
                total_price = $6
            WHERE showtime_id = $7
              AND user_id = $8
              AND seat_number = ANY($9::int[])
              AND status = 'reserved'
              AND reservation_group_id IS NULL
              AND payment_id IS NULL
              AND expires_at > NOW()
            `,
            [
              reservationGroupId,
              provisionalExpiresAt,
              customerEmail,
              pricing.adultCount,
              pricing.childCount,
              pricing.totalPrice,
              showtimeId,
              loggedInUserId,
              seatNumbers,
            ],
          );

          if (updateResult.rowCount !== seatNumbers.length) {
            const error = new Error(
              "Could not transfer all registered-user seat reservations into checkout.",
            );
            error.statusCode = 409;
            throw error;
          }
        } else {
          // Find this guest's existing temporary holds.
          const holds = await client.query(
            `
            SELECT id, seat_number
            FROM public.bookings
            WHERE showtime_id = $1
              AND guest_session_id = $2
              AND user_id IS NULL
              AND seat_number = ANY($3::int[])
              AND status = 'reserved'
              AND reservation_group_id IS NULL
              AND payment_id IS NULL
              AND expires_at > NOW()
            FOR UPDATE
            `,
            [showtimeId, guestSessionId, seatNumbers],
          );

          if (holds.rowCount !== seatNumbers.length) {
            const error = new Error(
              "One or more of your seat reservations have expired. Please select your seats again.",
            );
            error.statusCode = 409;
            throw error;
          }

          // Transfer the guest holds into the Stripe reservation group.
          const updateResult = await client.query(
            `
            UPDATE public.bookings
            SET reservation_group_id = $1,
                expires_at = $2,
                customer_email = $3,
                adult_count = $4,
                child_count = $5,
                total_price = $6
            WHERE showtime_id = $7
              AND guest_session_id = $8
              AND user_id IS NULL
              AND seat_number = ANY($9::int[])
              AND status = 'reserved'
              AND reservation_group_id IS NULL
              AND payment_id IS NULL
              AND expires_at > NOW()
            `,
            [
              reservationGroupId,
              provisionalExpiresAt,
              customerEmail,
              pricing.adultCount,
              pricing.childCount,
              pricing.totalPrice,
              showtimeId,
              guestSessionId,
              seatNumbers,
            ],
          );

          if (updateResult.rowCount !== seatNumbers.length) {
            const error = new Error(
              "Could not transfer all guest seat reservations into checkout.",
            );
            error.statusCode = 409;
            throw error;
          }
        }

        await client.query("COMMIT");
      } catch (dbError) {
        await client.query("ROLLBACK");
        throw dbError;
      } finally {
        client.release();
      }

      // 8. Create the Stripe Checkout Session.
      const clientUrl = (
        process.env.CLIENT_URL || "http://localhost:3000"
      ).replace(/\/$/, "");

      const checkoutExpiresAt = Math.floor(Date.now() / 1000) + 30 * 60;

      checkoutSession = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        mode: "payment",
        expires_at: checkoutExpiresAt,

        success_url: `${clientUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/cancel`,

        customer_email: customerEmail,

        line_items: [
          {
            price_data: {
              currency: "eur",
              product_data: {
                name:
                  `Rio Cinema tickets ` +
                  `(${pricing.adultCount} adult, ` +
                  `${pricing.childCount} child)`,
              },
              unit_amount: Math.round(pricing.totalPrice * 100),
            },
            quantity: 1,
          },
        ],

        metadata: {
          showtimeId: String(showtimeId),
          seatNumbers: JSON.stringify(seatNumbers),
          adultCount: String(pricing.adultCount),
          childCount: String(pricing.childCount),
          totalPrice: String(pricing.totalPrice),
          reservationGroupId,
        },
      });

      // 9. Save the Stripe Checkout Session ID.
      const updateResult = await pool.query(
        `
        UPDATE public.bookings
        SET stripe_checkout_session_id = $1
        WHERE reservation_group_id = $2
          AND status = 'reserved'
        `,
        [checkoutSession.id, reservationGroupId],
      );

      if (updateResult.rowCount !== seatNumbers.length) {
        throw new Error(
          "Could not associate the Stripe Checkout Session with all reservations.",
        );
      }

      // 10. Return the Checkout URL.
      return res.status(200).json({
        id: checkoutSession.id,
        url: checkoutSession.url,
      });
    } catch (error) {
      console.error("Stripe Checkout creation error:", error);

      // 11. Safely clean up reservations if Stripe created a session
      // but checkout setup did not complete successfully.
      if (checkoutSession && reservationGroupId) {
        try {
          try {
            await stripe.checkout.sessions.expire(checkoutSession.id);
          } catch (expireError) {
            console.error(
              "Stripe session expiry attempt failed:",
              expireError.message,
            );
          }

          const latestSession = await stripe.checkout.sessions.retrieve(
            checkoutSession.id,
          );

          if (
            latestSession.status === "expired" &&
            latestSession.payment_status !== "paid"
          ) {
            const cleanupResult = await pool.query(
              `
              DELETE FROM public.bookings
              WHERE reservation_group_id = $1
                AND (
                  stripe_checkout_session_id IS NULL
                  OR stripe_checkout_session_id = $2
                )
                AND status = 'reserved'
                AND payment_id IS NULL
              `,
              [reservationGroupId, checkoutSession.id],
            );

            console.warn(
              `Released ${cleanupResult.rowCount} reservations from failed Stripe checkout group ${reservationGroupId}.`,
            );
          } else {
            console.error(
              "Stripe session was not confirmed expired and unpaid. Reservations have been left untouched.",
            );
          }
        } catch (cleanupError) {
          console.error(
            "Stripe checkout cleanup could not be completed:",
            cleanupError,
          );
        }
      }

      if (error.code === "23505") {
        return res.status(409).json({
          error: "One or more selected seats are no longer available.",
        });
      }

      return res.status(error.statusCode || 500).json({
        error: error.message || "Unable to create Stripe Checkout session.",
      });
    }
  });

  return router;
};
