const express = require("express");
const Stripe = require("stripe");
const { randomUUID } = require("crypto");

const stripe = Stripe(process.env.STRIPE_KEY);

const { calculateTicketPricing } = require("../services/BookingRules");

const {
  validateSeatsForShowtime,
  createReservation,
  deleteReservationsByGroup,
} = require("../models/bookingModel");

module.exports = (pool) => {
  const router = express.Router();

  /**
   * @swagger
   * /api/stripe/create-checkout-session:
   *   post:
   *     summary: Create a Stripe Checkout session and temporarily reserve seats
   *     tags: [Stripe]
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
   *               seatNumbers:
   *                 type: array
   *                 items:
   *                   type: integer
   *               seatNumber:
   *                 type: integer
   *               seats:
   *                 type: array
   *                 items:
   *                   type: integer
   *               basePrice:
   *                 type: number
   *               childCount:
   *                 type: integer
   *               email:
   *                 type: string
   *     responses:
   *       200:
   *         description: Checkout session created successfully
   *       400:
   *         description: Invalid booking request
   *       409:
   *         description: One or more selected seats are unavailable
   *       500:
   *         description: Failed to create Checkout session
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

      // --------------------------------------------------
      // 1. Normalize the different seat formats accepted
      //    by the existing frontend.
      // --------------------------------------------------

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

      // --------------------------------------------------
      // 2. Validate the request.
      // --------------------------------------------------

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

      // --------------------------------------------------
      // 3. Resolve the customer email.
      // --------------------------------------------------

      const customerEmail =
        req.session?.email || req.body.email || req.body.customerEmail;

      if (!customerEmail) {
        return res.status(400).json({
          error: "Customer email is required.",
        });
      }

      // --------------------------------------------------
      // 4. Calculate adult and child ticket prices.
      //    Children receive the existing 50% discount.
      // --------------------------------------------------

      const pricing = calculateTicketPricing(
        normalizedBasePrice,
        seatNumbers.length,
        normalizedChildCount,
      );

      // --------------------------------------------------
      // 5. Validate the selected seats against existing
      //    bookings and permanent booking rules.
      // --------------------------------------------------

      await validateSeatsForShowtime(
        pool,
        showtimeId,
        seatNumbers,
        customerEmail,
      );

      // --------------------------------------------------
      // 6. Create a unique reservation group.
      // --------------------------------------------------

      reservationGroupId = randomUUID();

      // A provisional expiry is used while creating the
      // Stripe session. It is updated to Stripe's actual
      // expiry immediately after session creation.
      const provisionalExpiresAt = new Date(Date.now() + 31 * 60 * 1000);

      // --------------------------------------------------
      // 7. Create temporary reservations in a transaction.
      // --------------------------------------------------

      const client = await pool.connect();

      try {
        await client.query("BEGIN");

        // Remove expired reservations for these exact seats.
        // This is necessary because the database has a unique
        // constraint on (showtime_id, seat_number).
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

        // Insert one temporary reservation per selected seat.
        for (const seat of seatNumbers) {
          await createReservation(client, {
            userId: req.session?.userId || null,
            reservationGroupId,
            showtimeId,
            seatNumber: seat,
            customerEmail,
            expiresAt: provisionalExpiresAt,
            adultCount: pricing.adultCount,
            childCount: pricing.childCount,
            totalPrice: pricing.totalPrice,
          });
        }

        await client.query("COMMIT");
      } catch (dbError) {
        await client.query("ROLLBACK");
        throw dbError;
      } finally {
        client.release();
      }

      // --------------------------------------------------
      // 8. Create the Stripe Checkout session.
      // --------------------------------------------------

      try {
        // Stripe requires the expiry to be at least
        // 30 minutes after Checkout Session creation.
        const checkoutExpiresAt = Math.floor(Date.now() / 1000) + 30 * 60;

        const clientUrl = (
          process.env.CLIENT_URL || "http://localhost:3000"
        ).replace(/\/$/, "");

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

                // Charge the exact calculated total.
                // This avoids incorrect equal-price
                // division between adult and child tickets.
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

        // ------------------------------------------------
        // 9. Synchronize database expiry with Stripe.
        // ------------------------------------------------

        // Stripe's returned expiry is authoritative.
        // All reservations in this group receive the same
        // expiry as the Checkout Session.
        const stripeExpiresAt = new Date(checkoutSession.expires_at * 1000);

        await pool.query(
          `
          UPDATE public.bookings
          SET expires_at = $1
          WHERE reservation_group_id = $2
            AND status = 'reserved'
          `,
          [stripeExpiresAt, reservationGroupId],
        );
      } catch (stripeError) {
        // If Checkout creation or expiry synchronization
        // fails, release only this reservation group.

        if (checkoutSession?.id) {
          try {
            await stripe.checkout.sessions.expire(checkoutSession.id);
          } catch (expireError) {
            console.error(
              "Could not expire Stripe Checkout session:",
              expireError.message,
            );
          }
        }

        await deleteReservationsByGroup(pool, reservationGroupId);

        throw stripeError;
      }

      // --------------------------------------------------
      // 10. Return the Checkout URL to the frontend.
      // --------------------------------------------------

      return res.status(200).json({
        id: checkoutSession.id,
        url: checkoutSession.url,
      });
    } catch (error) {
      console.error("Stripe Checkout creation error:", error);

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
