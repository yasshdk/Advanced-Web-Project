const express = require("express");
const Stripe = require("stripe");
const stripe = Stripe(process.env.STRIPE_KEY);

const { calculateTicketPricing } = require("../services/BookingRules");

const {
  getShowtimeCapacity,
  getBookedSeatsByShowtimeId,
  getBookingCountByEmail,
  validateSeatsForShowtime,
} = require("../models/bookingModel");

/**
 * Export a function that accepts the shared database connection pool
 * and returns an Express Router for handling Stripe checkouts.
 */
module.exports = function (pool) {
  const router = express.Router();

  /**
   * @swagger
   * /api/stripe/create-checkout-session:
   *   post:
   *     tags:
   *       - Stripe
   *     summary: Create a Stripe Checkout Session
   *     description: >
   *       Validates the requested showtime and seats, calculates ticket pricing
   *       including child discounts, and creates a Stripe Checkout Session.
   *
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
   *                 description: Array of selected seat numbers.
   *               seatNumber:
   *                 type: integer
   *                 example: 1
   *                 description: Alternative single-seat input.
   *               seats:
   *                 type: array
   *                 items:
   *                   type: integer
   *                 example: [1, 2]
   *                 description: Alternative seat input.
   *               basePrice:
   *                 type: number
   *                 format: float
   *                 default: 12.0
   *                 example: 12.0
   *                 description: Base price per ticket.
   *               childCount:
   *                 type: integer
   *                 default: 0
   *                 example: 1
   *                 description: Number of child tickets.
   *               email:
   *                 type: string
   *                 format: email
   *                 example: customer@example.com
   *                 description: Customer email address.
   *               customerEmail:
   *                 description: Customer email or an object containing customer details.
   *                 oneOf:
   *                   - type: string
   *                     format: email
   *                     example: customer@example.com
   *                   - type: object
   *                     properties:
   *                       email:
   *                         type: string
   *                         format: email
   *                         example: customer@example.com
   *                       seats:
   *                         type: array
   *                         items:
   *                           type: integer
   *                         example: [1, 2]
   *
   *     responses:
   *       200:
   *         description: Stripe Checkout Session created successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 url:
   *                   type: string
   *                   format: uri
   *                   example: https://checkout.stripe.com/c/pay/example
   *                   description: Stripe Checkout URL.
   *                 sessionId:
   *                   type: string
   *                   example: cs_test_a1b2c3d4
   *                   description: Stripe Checkout Session ID.
   *
   *       400:
   *         description: Missing showtime ID or seat numbers, or invalid booking request.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 error:
   *                   type: string
   *                   example: "Showtime ID and at least one seat number are required."
   *
   *       500:
   *         description: Server or Stripe error while creating the checkout session.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 error:
   *                   type: string
   *                   example: Failed to create checkout session.
   */
  router.post("/create-checkout-session", async (req, res) => {
    try {
      const {
        showtimeId,
        seatNumbers: rawSeatNumbers,
        seatNumber: altRawSeatNumber,
        seats: altRawSeats,
        basePrice = 12.0,
        childCount = 0,
      } = req.body;

      // Check all possible locations where the frontend might pass the seats
      const inputSeats =
        rawSeatNumbers !== undefined
          ? rawSeatNumbers
          : altRawSeatNumber !== undefined
            ? altRawSeatNumber
            : altRawSeats !== undefined
              ? altRawSeats
              : req.body.customerEmail?.seats;

      // Bulletproof seat normalizer
      let seatNumbers = [];
      if (inputSeats) {
        if (Array.isArray(inputSeats)) {
          seatNumbers = inputSeats;
        } else if (typeof inputSeats === "string") {
          try {
            const parsed = JSON.parse(inputSeats);
            seatNumbers = Array.isArray(parsed) ? parsed : [parsed];
          } catch (e) {
            seatNumbers = inputSeats.split(",").map((s) => s.trim());
          }
        } else {
          seatNumbers = [inputSeats];
        }
      }

      seatNumbers = seatNumbers.filter(Boolean).map(Number);

      if (!showtimeId || seatNumbers.length === 0) {
        return res.status(400).json({
          error: "Showtime ID and at least one seat number are required.",
        });
      }

      // Safely extract string email whether it's sent as a direct string or nested inside an object
      const customerEmail =
        req.session?.email ||
        req.body.email ||
        (typeof req.body.customerEmail === "string"
          ? req.body.customerEmail
          : null) ||
        req.body.customerEmail?.email ||
        "user@riocinema.fi";

      // 1. Enforce business rule validations before opening checkout
      await validateSeatsForShowtime(
        pool,
        showtimeId,
        seatNumbers,
        customerEmail,
      );

      // 2. Calculate pricing with child discount logic using BookingRules
      const pricing = calculateTicketPricing(
        Number(basePrice),
        seatNumbers.length,
        Number(childCount),
      );

      const frontendUrl = process.env.CLIENT_URL || "http://localhost:3000";

      // 3. Create Stripe Checkout Session with full metadata and original URL paths
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "eur",
              product_data: {
                name: `Movie Showtime #${showtimeId} Tickets`,
                description: `${seatNumbers.length} seat(s): ${pricing.adultCount} Adult, ${pricing.childCount} Child`,
              },
              unit_amount: Math.round(pricing.totalPrice * 100),
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${frontendUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${frontendUrl}/cancel`,
        customer_email: customerEmail,
        metadata: {
          showtimeId: String(showtimeId),
          seatNumbers: JSON.stringify(seatNumbers),
          adultCount: String(pricing.adultCount),
          childCount: String(pricing.childCount),
          totalPrice: String(pricing.totalPrice),
        },
      });

      res.status(200).json({ url: session.url, sessionId: session.id });
    } catch (err) {
      console.error("Error creating Stripe checkout session:", err);
      const statusCode = err.statusCode || 500;
      res
        .status(statusCode)
        .json({ error: err.message || "Failed to create checkout session" });
    }
  });

  return router;
};
