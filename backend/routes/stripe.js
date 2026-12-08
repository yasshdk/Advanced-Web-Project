const express = require("express");
const Stripe = require("stripe");
const { randomUUID } = require("crypto");

const stripe = Stripe(process.env.STRIPE_KEY);

const {
  calculateTicketPrice,
  getBaseTicketPrice,
} = require("../services/PricingRules");

const {
  calculateTicketPricing,
  calculateLoyaltyDiscount,
  getCheckoutHoldExpiration,
  getCheckoutHoldDuration,
  getLoyaltyDiscountPercentage,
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
    let checkoutTotalPrice = null;
    let loyaltyDiscountAmount = 0;
    let loyaltyRewardClaimed = false;
    let pricing = null;

    try {
      const {
        showtimeId,
        seatNumbers: requestedSeatNumbers,
        seatNumber,
        seats,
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

      const normalizedChildCount = Number(childCount);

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

      // 4 skipped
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

      // 7. Create temporary reservations in a transaction.
      const client = await pool.connect();

      try {
        await client.query("BEGIN");
        // Read checkout hold duration from public.business_rules.
        const checkoutHoldDurationMinutes =
          await getCheckoutHoldDuration(client);

        // Calculate checkout reservation expiry.
        const provisionalExpiresAt = getCheckoutHoldExpiration(
          checkoutHoldDurationMinutes,
        );

        // Get the screening type and price increase setting.
        const showtimeResult = await client.query(
          `SELECT
     screening_type,
     price_increase_enabled
   FROM public.showtimes
   WHERE id = $1
   FOR UPDATE`,
          [showtimeId],
        );

        if (showtimeResult.rowCount !== 1) {
          const error = new Error("Showtime not found.");
          error.statusCode = 404;
          throw error;
        }

        const showtime = showtimeResult.rows[0];

        // Get the standard ticket price from business_rules.
        const basePrice = await getBaseTicketPrice(client);

        // Calculate the adult ticket price.
        const adultPricing = calculateTicketPrice(
          basePrice,
          showtime.price_increase_enabled,
        );

        // Calculate adult and child totals using existing BookingRules.
        pricing = calculateTicketPricing(
          adultPricing.finalPrice,
          seatNumbers.length,
          normalizedChildCount,
        );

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

        // Automatically use one loyalty reward for a registered
        // customer booking a public screening with at least one adult ticket.
        if (
          loggedInUserId &&
          showtime.screening_type === "public" &&
          pricing.adultCount > 0
        ) {
          // Read the discount percentage configured by the administrator.
          const discountPercentage = await getLoyaltyDiscountPercentage(client);

          // A 0% discount should not consume a loyalty reward.
          if (discountPercentage > 0) {
            // Atomically claim one reward.
            // Concurrent checkouts cannot spend the same reward.
            const rewardClaimResult = await client.query(
              `UPDATE public.users
       SET loyalty_rewards_available = loyalty_rewards_available - 1
       WHERE id = $1
         AND loyalty_rewards_available > 0
       RETURNING id`,
              [loggedInUserId],
            );

            if (rewardClaimResult.rowCount === 1) {
              // One reward gives the configured percentage off one
              // regular adult ticket.
              const reward = calculateLoyaltyDiscount(
                adultPricing.finalPrice,
                1,
                discountPercentage,
              );
              loyaltyDiscountAmount = Math.min(
                reward.discountAmount,
                pricing.totalPrice,
              );

              loyaltyRewardClaimed = reward.rewardUsed;

              checkoutTotalPrice = Number(
                (pricing.totalPrice - loyaltyDiscountAmount).toFixed(2),
              );

              // Mark every seat in this reservation group as having
              // claimed one reward. Restoration counts distinct groups.
              const markRewardResult = await client.query(
                `UPDATE public.bookings
         SET loyalty_reward_claimed = TRUE,
             total_price = $1
         WHERE reservation_group_id = $2
           AND status = 'reserved'
         RETURNING id`,
                [checkoutTotalPrice, reservationGroupId],
              );

              if (markRewardResult.rowCount !== seatNumbers.length) {
                throw new Error(
                  "Could not associate the loyalty reward with all reservations.",
                );
              }
            }
          }
        }
        if (checkoutTotalPrice === null) {
          checkoutTotalPrice = pricing.totalPrice;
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
              unit_amount: Math.round(checkoutTotalPrice * 100),
            },
            quantity: 1,
          },
        ],

        metadata: {
          showtimeId: String(showtimeId),
          seatNumbers: JSON.stringify(seatNumbers),
          adultCount: String(pricing.adultCount),
          childCount: String(pricing.childCount),
          totalPrice: String(checkoutTotalPrice),
          loyaltyRewardClaimed: String(loyaltyRewardClaimed),
          loyaltyDiscountAmount: String(loyaltyDiscountAmount),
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
      // Restore reservations and any claimed loyalty reward
      // when checkout creation fails.
      if (reservationGroupId) {
        try {
          let safeToDelete = !checkoutSession;

          if (checkoutSession) {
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

            safeToDelete =
              latestSession.status === "expired" &&
              latestSession.payment_status !== "paid";
          }

          if (safeToDelete) {
            const cleanupResult = await pool.query(
              `WITH deleted AS (
          DELETE FROM public.bookings
          WHERE reservation_group_id = $1
            AND (
              $2::text IS NULL
              OR stripe_checkout_session_id IS NULL
              OR stripe_checkout_session_id = $2
            )
            AND status = 'reserved'
            AND payment_id IS NULL
          RETURNING
            user_id,
            reservation_group_id,
            loyalty_reward_claimed
        ),
        rewards_to_restore AS (
          SELECT
            user_id,
            COUNT(DISTINCT reservation_group_id)::int AS reward_count
          FROM deleted
          WHERE loyalty_reward_claimed = TRUE
            AND user_id IS NOT NULL
          GROUP BY user_id
        ),
        restored AS (
          UPDATE public.users u
          SET loyalty_rewards_available =
            u.loyalty_rewards_available + r.reward_count
          FROM rewards_to_restore r
          WHERE u.id = r.user_id
          RETURNING u.id
        )
        SELECT * FROM deleted`,
              [reservationGroupId, checkoutSession?.id || null],
            );

            console.warn(
              `Cleaned up ${cleanupResult.rowCount} reservations from failed checkout ${reservationGroupId}.`,
            );
          } else {
            console.error(
              "Stripe session is not confirmed expired and unpaid. Reservations and reward claim were left untouched.",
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
