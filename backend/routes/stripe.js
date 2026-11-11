// Import the Express framework library to handle routing and HTTP requests
const express = require("express");

// Create a new Express Router instance to mount modular routes
const router = express.Router();

// Initialize the Stripe library using the secret API key stored in environment variables
const stripe = require("stripe")(process.env.STRIPE_KEY);

// Export a function that accepts the database connection pool and returns the configured router
module.exports = (pool) => {
  /**
   * @openapi
   * /api/stripe/create-checkout-session:
   *   post:
   *     summary: Create a Stripe Checkout Session for multi-seat bookings
   *     description: Generates a secure Stripe checkout session for purchasing 1 to 6 movie tickets, parsing seat arrays/objects, and passing metadata.
   *     tags:
   *       - Stripe Payments
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - movieTitle
   *               - price
   *               - customerEmail
   *               - seatNumbers
   *               - showtimeId
   *             properties:
   *               movieTitle:
   *                 type: string
   *                 description: The title of the movie being booked.
   *               price:
   *                 type: number
   *                 description: Ticket price per seat in currency units (e.g., EUR).
   *               customerEmail:
   *                 type: string
   *                 format: email
   *                 description: Email of the customer making the purchase.
   *               seatNumbers:
   *                 type: array
   *                 items:
   *                   oneOf:
   *                     - type: integer
   *                     - type: object
   *                 description: Array of selected seat numbers or seat objects (1 to 6 seats).
   *               showtimeId:
   *                 type: integer
   *                 description: The unique identifier for the showtime.
   *     responses:
   *       200:
   *         description: Checkout session created successfully. Returns the Stripe URL and session ID.
   *       400:
   *         description: Missing parameters, invalid email format, empty seat array, or exceeded 6-seat limit.
   *       403:
   *         description: Forbidden - Seat #11 is permanently reserved for staff.
   *       500:
   *         description: Failed to create checkout session due to a Stripe or server error.
   */
  router.post("/create-checkout-session", async (req, res) => {
    // Wrap the route logic inside a try/catch block to gracefully handle unexpected exceptions
    try {
      // Extract movieTitle, price, customerEmail, seat array/objects, legacy single seat, and showtimeId from request body
      const {
        movieTitle,
        price,
        customerEmail,
        seatNumbers: rawSeatNumbers,
        seatNumber: legacySeat,
        showtimeId,
      } = req.body;

      // Initialize an empty array to safely store normalized seat numbers
      let seatNumbers = [];

      // Determine the source of incoming seat data (preferring multi-seat payload over legacy single seat)
      const incomingSeats =
        rawSeatNumbers !== undefined ? rawSeatNumbers : legacySeat;

      // Step 1: Safely parse incoming seat data (supports arrays, JSON strings, comma-separated lists, or single values)
      if (Array.isArray(incomingSeats)) {
        seatNumbers = incomingSeats;
      } else if (typeof incomingSeats === "string") {
        try {
          seatNumbers = JSON.parse(incomingSeats);
        } catch {
          seatNumbers = incomingSeats.split(",");
        }
      } else if (incomingSeats !== undefined && incomingSeats !== null) {
        seatNumbers = [incomingSeats];
      }

      // Step 2: Robust Object & Number Extractor
      // Handles plain numbers, strings, and frontend seat objects (e.g., { id: 63 }, { number: 64 })
      seatNumbers = seatNumbers
        .map((s) => {
          if (typeof s === "object" && s !== null) {
            return Number(s.seatNumber || s.number || s.id || s.value);
          }
          return Number(s);
        })
        .filter((n) => !isNaN(n) && n !== 0 && n !== null && n !== undefined);

      // Validate that all required booking payload fields are present and at least one valid seat exists
      if (
        !movieTitle ||
        !price ||
        !customerEmail ||
        seatNumbers.length === 0 ||
        !showtimeId
      ) {
        return res
          .status(400)
          .json({ error: "Missing required booking details or valid seats." });
      }

      // Enforce business rule: Limit bookings to a maximum of 6 seats per single transaction
      if (seatNumbers.length > 6) {
        return res.status(400).json({
          error: "You can book a maximum of 6 seats per transaction.",
        });
      }

      // Define standard regex pattern for validating email address formats
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      // Test provided customer email against the regex pattern
      if (!emailRegex.test(String(customerEmail).trim())) {
        return res
          .status(400)
          .json({ error: "Please provide a valid email address." });
      }

      // Loop through each requested seat number to enforce staff reservation restrictions (Seat #1 is allowed, Seat #11 is blocked)
      for (const seat of seatNumbers) {
        if (seat === 11 || String(seat) === "11") {
          return res.status(403).json({
            error: `Seat #11 is permanently reserved for staff.`,
          });
        }
      }

      // Convert ticket price from standard currency units to smallest currency units (cents) for Stripe
      const pricePerTicketCents = Math.round(Number(price) * 100);

      // Dynamically resolve frontend URL (checks production FRONTEND_URL, local CLIENT_URL, or falls back to localhost)
      const frontendUrl =
        process.env.FRONTEND_URL ||
        process.env.CLIENT_URL ||
        "http://localhost:3000";

      // Call Stripe's API to create a new hosted Checkout Session object
      const session = await stripe.checkout.sessions.create({
        // Specify allowed payment method types (e.g., credit/debit cards)
        payment_method_types: ["card"],
        // Pre-fill the customer's email address on the Stripe checkout page
        customer_email: String(customerEmail).trim(),
        // Define line items representing the products being purchased
        line_items: [
          {
            price_data: {
              currency: "eur", // Set currency to Euros
              product_data: {
                name: `Movie Ticket: ${movieTitle}`, // Set display name of product
                description: `Seats: ${seatNumbers.join(", #")} (Showtime ID: ${showtimeId})`, // Describe selected seats in description
              },
              unit_amount: pricePerTicketCents, // Price per individual ticket in cents
            },
            quantity: seatNumbers.length, // Automatically multiplies ticket price by the number of seats selected (1 to 6)
          },
        ],
        mode: "payment", // Set checkout mode to a one-time payment
        // Attach metadata as a JSON string so downstream confirmation routes can retrieve the clean seat array and showtime info
        metadata: {
          showtimeId: String(showtimeId),
          seatNumbers: JSON.stringify(seatNumbers),
        },
        // Set success redirect URL including checkout session token placeholder
        success_url: `${frontendUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
        // Set cancel redirect URL if customer cancels payment
        cancel_url: `${frontendUrl}/cancel`,
      });

      // Respond with a 200 OK status containing the hosted Stripe checkout URL and session ID
      res.status(200).json({ url: session.url, sessionId: session.id });
    } catch (err) {
      // Log any unexpected Stripe or server errors to the console
      console.error("Stripe error:", err);

      // Return a 500 Internal Server Error response with the error message
      res
        .status(500)
        .json({ error: err.message || "Failed to create checkout session" });
    }
  });

  // Export the configured Express router instance
  return router;
};
