// Import the Express framework to build routing endpoints
const express = require("express");

// Import the official Stripe library package
const Stripe = require("stripe");

// Initialize Stripe instance using the secret key from environment variables
const stripe = Stripe(process.env.STRIPE_KEY);

// Import database query helper functions from the booking model
const {
  getBookedSeatsByShowtimeId,
  checkSeatBooking,
  createBooking,
} = require("../models/bookingModel");

// Import email notification service functions for confirmations and refunds
const {
  sendBookingConfirmationEmail,
  sendRefundNoticeEmail,
} = require("../services/emailService");

// Import payment record tracking and status update functions from the stripe model
const {
  createPaymentRecord,
  updatePaymentStatus,
} = require("../models/stripeModel");

/**
 * Export a function that accepts the shared database connection pool
 * and returns a fully configured Express Router instance.
 */
module.exports = function (pool) {
  // Initialize a new Express Router instance
  const router = express.Router();

  /**
   * @openapi
   * /api/bookings/showtime/{showtimeId}:
   *   get:
   *     summary: Fetch booked and reserved seats for a specific showtime
   *     description: Queries the database for all currently booked seat numbers for a given showtime ID and applies business rules (like injecting staff-reserved seats).
   *     tags:
   *       - Bookings
   *     parameters:
   *       - in: path
   *         name: showtimeId
   *         required: true
   *         schema:
   *           type: integer
   *         description: The unique identifier of the showtime
   *     responses:
   *       200:
   *         description: Returns an array of occupied seat numbers.
   *       500:
   *         description: Internal server error while retrieving booked seats.
   */
  router.get("/showtime/:showtimeId", async (req, res) => {
    try {
      // Extract the showtimeId parameter from the request URL path
      const { showtimeId } = req.params;

      // Query the database and apply business rules to fetch all occupied seats
      const bookedSeats = await getBookedSeatsByShowtimeId(pool, showtimeId);

      // Respond with the array of booked seat numbers in JSON format
      res.json(bookedSeats);
    } catch (err) {
      // Log any unexpected database errors to the server console
      console.error("Error fetching booked seats:", err);

      // Return a 500 Internal Server Error response to the client
      res.status(500).json({ error: "Failed to fetch bookings" });
    }
  });

  /**
   * @openapi
   * /api/bookings/confirm:
   *   post:
   *     summary: Confirm Stripe payment and save multi-seat booking atomically (1 to 6 seats)
   *     description: Verifies payment with Stripe, enforces 1-6 seat limits, checks seat availability, performs idempotency checks, wraps multi-seat saves in a PostgreSQL transaction, and automatically refunds if a concurrency race condition occurs.
   *     tags:
   *       - Bookings
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - sessionId
   *             properties:
   *               sessionId:
   *                 type: string
   *                 description: The Stripe Checkout Session ID returned after payment completion.
   *     responses:
   *       200:
   *         description: Booking was already confirmed (Idempotent safe return).
   *       201:
   *         description: Payment verified, seats locked atomically, and confirmation email sent.
   *       400:
   *         description: Invalid session, exceeded 6 seat limit, or seat conflict triggered automatic refund.
   *       500:
   *         description: Internal server error during confirmation processing.
   */
  router.post("/confirm", async (req, res) => {
    // Declare session variable in outer scope so the catch block can reference it for refunds
    let session;

    try {
      // Extract the Stripe Checkout Session ID from the incoming HTTP request body
      const { sessionId } = req.body;

      // Reject the request immediately if no session ID was provided
      if (!sessionId) {
        return res.status(400).json({ error: "Session ID is required." });
      }

      // Retrieve real-time payment status and metadata directly from Stripe's servers
      session = await stripe.checkout.sessions.retrieve(sessionId);

      // Ensure that the customer actually completed the payment flow
      if (session.payment_status !== "paid") {
        return res
          .status(400)
          .json({ error: "Payment has not been completed." });
      }

      // Extract showtime ID and raw seat numbers from Stripe session metadata
      const {
        showtimeId,
        seatNumbers: rawSeatNumbers,
        seatNumber: legacySeat,
      } = session.metadata || {};

      // Safely parse seat numbers (supports JSON array string, comma-separated, or single legacy seat)
      let seatNumbers = [];
      try {
        seatNumbers = rawSeatNumbers
          ? JSON.parse(rawSeatNumbers)
          : [legacySeat];
      } catch {
        seatNumbers = rawSeatNumbers
          ? rawSeatNumbers
              .split(",")
              .map((s) => s.trim().replace(/[\[\]"]/g, ""))
          : [legacySeat];
      }

      // Filter out null/undefined entries and ensure clean numeric formatting
      seatNumbers = seatNumbers.filter(Boolean).map(Number);

      // Validate that seat count is strictly between 1 and 6 seats per transaction
      if (seatNumbers.length === 0 || seatNumbers.length > 6) {
        if (session.payment_intent) {
          await stripe.refunds.create({
            payment_intent: session.payment_intent,
          });
        }
        return res
          .status(400)
          .json({
            error: "You can book between 1 and 6 seats per transaction.",
          });
      }

      // Retrieve customer email from Stripe details or fall back to default cinema address
      const customerEmail =
        session.customer_email ||
        session.customer_details?.email ||
        "user@riocinema.fi";

      // Ensure required metadata attributes are present
      if (!showtimeId || seatNumbers.length === 0) {
        return res
          .status(400)
          .json({ error: "Missing booking details in session metadata." });
      }

      // IDEMPOTENCY CHECK: Check if this payment intent was already recorded in the database
      const existingPayment = await pool.query(
        `SELECT id, status FROM public.payments WHERE stripe_payment_intent_id = $1`,
        [session.payment_intent],
      );

      if (existingPayment.rows.length > 0) {
        const paymentRecord = existingPayment.rows[0];

        if (paymentRecord.status === "succeeded") {
          const existingBookings = await pool.query(
            `SELECT * FROM public.bookings WHERE payment_id = $1`,
            [paymentRecord.id],
          );

          return res.status(200).json({
            message: "Booking already confirmed!",
            bookings: existingBookings.rows,
          });
        }
      }

      // Pre-check availability for EVERY requested seat before touching the write transaction
      for (const seat of seatNumbers) {
        const isAlreadyBooked = await checkSeatBooking(pool, showtimeId, seat);

        if (isAlreadyBooked) {
          try {
            await createPaymentRecord(pool, {
              stripePaymentIntentId: session.payment_intent,
              customerEmail,
              amount: session.amount_total ? session.amount_total / 100 : 0.0,
              currency: session.currency || "eur",
              status: "refunded",
            });
          } catch (dbLogErr) {
            console.error("Failed to log refunded payment to DB:", dbLogErr);
          }

          if (session.payment_intent) {
            await stripe.refunds.create({
              payment_intent: session.payment_intent,
            });
          }

          try {
            await sendRefundNoticeEmail(customerEmail);
          } catch (emailErr) {
            console.error("Failed to send refund notice email:", emailErr);
          }

          return res.status(400).json({
            error: `Seat ${seat} was just booked by someone else. Your payment has been automatically refunded.`,
          });
        }
      }

      // Record the successful payment transaction in the database
      const paymentRecord = await createPaymentRecord(pool, {
        stripePaymentIntentId: session.payment_intent,
        customerEmail,
        amount: session.amount_total ? session.amount_total / 100 : 0.0,
        currency: session.currency || "eur",
        status: "succeeded",
      });

      const paymentId = paymentRecord.id;

      // Acquire a dedicated client from the pool to execute atomic database transactions
      const client = await pool.connect();
      const savedBookings = [];

      try {
        await client.query("BEGIN");

        for (const seat of seatNumbers) {
          const newBooking = await createBooking(
            client,
            showtimeId,
            seat,
            customerEmail,
            paymentId,
          );
          savedBookings.push(newBooking);
        }

        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }

      // Send the booking confirmation email listing all booked seats (non-blocking)
      try {
        await sendBookingConfirmationEmail(customerEmail, {
          showtime_id: showtimeId,
          seat_numbers: seatNumbers.join(", #"),
          id: paymentId,
        });
      } catch (emailErr) {
        console.error("Failed to send booking confirmation email:", emailErr);
      }

      res.status(201).json({
        message: "Payment verified and multi-seat bookings saved successfully!",
        bookings: savedBookings,
      });
    } catch (err) {
      console.error("Error confirming multi-seat booking from Stripe:", err);

      if (err.code === "23505") {
        try {
          if (session && session.payment_intent) {
            await updatePaymentStatus(pool, session.payment_intent, "refunded");

            await stripe.refunds.create({
              payment_intent: session.payment_intent,
            });

            try {
              const customerEmail =
                session.customer_email ||
                session.customer_details?.email ||
                "user@riocinema.fi";
              await sendRefundNoticeEmail(customerEmail);
            } catch (emailErr) {
              console.error(
                "Failed to send refund notice email on DB conflict:",
                emailErr,
              );
            }
          }
        } catch (refundErr) {
          console.error(
            "Failed to process automatic refund or update DB status:",
            refundErr,
          );
        }

        return res.status(400).json({
          error:
            "One or more of your selected seats were just booked by someone else. Your payment has been automatically refunded.",
        });
      }

      res.status(500).json({ error: "Failed to confirm and save booking." });
    }
  });

  /**
   * @openapi
   * /api/bookings:
   *   post:
   *     summary: Create manual bookings (1 to 6 seats)
   *     description: Creates direct seat bookings for a showtime manually (restricted from booking seat #1 which is permanently reserved for staff, and enforces a 1-6 seat limit).
   *     tags:
   *       - Bookings
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - showtimeId
   *               - seatNumbers
   *             properties:
   *               showtimeId:
   *                 type: integer
   *                 description: Unique identifier of the movie showtime
   *               seatNumbers:
   *                 type: array
   *                 items:
   *                   type: integer
   *                 description: Array of seat numbers to book (1 to 6 seats)
   *               customeremail:
   *                 type: string
   *                 format: email
   *                 description: Email address of the customer
   *     responses:
   *       201:
   *         description: Bookings created successfully.
   *       400:
   *         description: Missing parameters, invalid seat count, or seat already booked.
   *       403:
   *         description: Forbidden - Seat #1 is permanently reserved for staff.
   *       500:
   *         description: Internal server error while creating bookings.
   */
  router.post("/", async (req, res) => {
    try {
      // Extract showtimeId, seatNumbers (or legacy single seatNumber), and customer email from body
      const {
        showtimeId,
        seatNumbers: rawSeatNumbers,
        seatNumber: legacySeat,
        customeremail,
      } = req.body;

      // Normalize seat numbers into an array
      let seatNumbers = [];
      try {
        seatNumbers = rawSeatNumbers
          ? Array.isArray(rawSeatNumbers)
            ? rawSeatNumbers
            : JSON.parse(rawSeatNumbers)
          : [legacySeat];
      } catch {
        seatNumbers = rawSeatNumbers
          ? String(rawSeatNumbers)
              .split(",")
              .map((s) => Number(s.trim()))
          : [legacySeat];
      }

      seatNumbers = seatNumbers.filter(Boolean).map(Number);

      // Validate basic presence of required fields
      if (!showtimeId || seatNumbers.length === 0) {
        return res
          .status(400)
          .json({
            error: "Showtime ID and at least one seat number are required.",
          });
      }

      // Enforce 1 to 6 seat limit
      if (seatNumbers.length > 6) {
        return res
          .status(400)
          .json({
            error: "You can book a maximum of 6 seats per transaction.",
          });
      }

      // Check if any requested seat is staff-reserved seat #1
      for (const seat of seatNumbers) {
        if (seat === 1 || seat === "1") {
          return res
            .status(403)
            .json({ error: "Seat #1 is permanently reserved for staff." });
        }
      }

      // Check availability for all requested seats
      for (const seat of seatNumbers) {
        const isAlreadyBooked = await checkSeatBooking(pool, showtimeId, seat);
        if (isAlreadyBooked) {
          return res
            .status(400)
            .json({ error: `Seat #${seat} is already booked.` });
        }
      }

      // Use a database transaction client to save all bookings atomically
      const client = await pool.connect();
      const savedBookings = [];

      try {
        await client.query("BEGIN");

        for (const seat of seatNumbers) {
          const newBooking = await createBooking(
            client,
            showtimeId,
            seat,
            customeremail || "user@riocinema.fi",
            null, // no Stripe payment ID for manual/direct admin bookings
          );
          savedBookings.push(newBooking);
        }

        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }

      // Respond with a 201 Created success status and saved bookings
      res.status(201).json({
        message: "Manual bookings created successfully!",
        bookings: savedBookings,
      });
    } catch (err) {
      console.error("Error creating manual bookings:", err);

      // Handle PostgreSQL Unique Constraint Violation fallback
      if (err.code === "23505") {
        return res
          .status(400)
          .json({
            error:
              "One or more of these seats have just been booked by someone else.",
          });
      }

      res.status(500).json({ error: "Failed to create bookings" });
    }
  });

  return router;
};
