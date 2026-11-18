// Import the Express framework to build routing endpoints
const express = require("express");

// Import the official Stripe library package
const Stripe = require("stripe");

// Initialize Stripe instance using the secret key from environment variables
const stripe = Stripe(process.env.STRIPE_KEY);
const { randomUUID } = require("crypto");

// Import database query helper functions from the booking model
const {
  getBookedSeatsByShowtimeId,
  getDetailedBookingsByShowtimeId,
  checkSeatBooking,
  createBooking,
  validateSeatsForShowtime,
  createReservation,
  getShowtimeDateTime,
  getPaymentByIntentId,
  getBookingsByPaymentId,
} = require("../models/bookingModel");

// Import reservation timing rule from BookingRules
const { validateReservationTiming } = require("../services/BookingRules");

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
  // Initialize a new Express Router instance INSIDE the wrapper function
  const router = express.Router();

  // --- AUTHENTICATION MIDDLEWARE FOR RESERVATIONS ---
  const requireAuth = (req, res, next) => {
    if (req.session && req.session.userId) {
      return next();
    }
    return res
      .status(401)
      .json({ error: "Unauthorized: Please log in to reserve seats." });
  };

  /**
   * @swagger
   * /api/bookings/showtime/{showtimeId}:
   *   get:
   *     summary: Fetch booked and reserved seats for a specific showtime
   *     description: Queries the database for all occupied seats for a given showtime ID, returning detailed objects including seat number, status (confirmed/reserved), and customer email.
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
   *         description: Returns an array of detailed booking objects containing seat numbers, statuses, and customer emails.
   *         content:
   *           application/json:
   *             schema:
   *               type: array
   *               items:
   *                 type: object
   *                 properties:
   *                   seat_number:
   *                     type: integer
   *                   status:
   *                     type: string
   *                     description: "'confirmed' or 'reserved'"
   *                   customer_email:
   *                     type: string
   *       500:
   *         description: Internal server error while retrieving booked seats.
   */
  router.get("/showtime/:showtimeId", async (req, res) => {
    try {
      const { showtimeId } = req.params;
      const detailedBookings = await getDetailedBookingsByShowtimeId(
        pool,
        showtimeId,
      );
      res.json(detailedBookings);
    } catch (err) {
      console.error("Error fetching detailed booked seats:", err);
      res.status(500).json({ error: "Failed to fetch bookings" });
    }
  });

  /**
   * @swagger
   * /api/reservations:
   *   post:
   *     summary: Create a temporary seat reservation (Pay Later flow)
   *     description: Validates seat availability, enforces 4-hour reservation cutoff, locks seats with status 'reserved' and expiration set to 2 hours before showtime for authenticated users.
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
   *               seatNumbers:
   *                 type: array
   *                 items:
   *                   type: integer
   *               adultCount:
   *                 type: integer
   *               childCount:
   *                 type: integer
   *               totalPrice:
   *                 type: number
   *     responses:
   *       201:
   *         description: Reservation created successfully.
   *       400:
   *         description: Seat conflict, invalid seat data, or attempted reservation within 4 hours of showtime.
   *       401:
   *         description: Unauthorized.
   */
  router.post("/reservations", requireAuth, async (req, res) => {
    try {
      const {
        showtimeId,
        seatNumbers: rawSeatNumbers,
        seatNumber: legacySeat,
        adultCount = 0,
        childCount = 0,
        totalPrice = 0.0,
      } = req.body;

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

      if (!showtimeId || seatNumbers.length === 0) {
        return res.status(400).json({
          error: "Showtime ID and at least one seat number are required.",
        });
      }

      const userId = req.session.userId;
      const customerEmail = req.session.email || "user@riocinema.fi";
      const reservationGroupId = randomUUID();

      // 1. Fetch showtime start time and enforce 4-hour reservation cutoff rule
      const showtimeDateTime = await getShowtimeDateTime(pool, showtimeId);
      validateReservationTiming(showtimeDateTime);

      // 2. Validate seats against business rules (availability, limits, staff seat #11)
      await validateSeatsForShowtime(
        pool,
        showtimeId,
        seatNumbers,
        customerEmail,
      );

      // 3. Set expiration timestamp to exactly 2 hours before showtime
      const expiresAt = new Date(
        showtimeDateTime.getTime() - 2 * 60 * 60 * 1000,
      );

      const client = await pool.connect();
      const savedReservations = [];

      try {
        await client.query("BEGIN");

        for (const seat of seatNumbers) {
          const newReservation = await createReservation(client, {
            userId,
            reservationGroupId,
            showtimeId,
            seatNumber: seat,
            customerEmail,
            expiresAt,
            adultCount,
            childCount,
            totalPrice,
          });

          savedReservations.push(newReservation);
        }

        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }

      res.status(201).json({
        message:
          "Seats reserved successfully! Complete payment up to 2 hours before showtime.",
        reservations: savedReservations,
      });
    } catch (err) {
      console.error("Error creating reservation:", err);
      const statusCode = err.statusCode || 500;

      if (err.code === "23505") {
        return res.status(400).json({
          error:
            "One or more of these seats have just been reserved or booked by someone else.",
        });
      }

      res
        .status(statusCode)
        .json({ error: err.message || "Failed to create reservation" });
    }
  });

  /**
   * @swagger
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
    let session;

    try {
      const { sessionId } = req.body;

      if (!sessionId) {
        return res.status(400).json({ error: "Session ID is required." });
      }

      session = await stripe.checkout.sessions.retrieve(sessionId);

      if (session.payment_status !== "paid") {
        return res
          .status(400)
          .json({ error: "Payment has not been completed." });
      }

      const {
        showtimeId,
        seatNumbers: rawSeatNumbers,
        seatNumber: legacySeat,
        adultCount = 0,
        childCount = 0,
        totalPrice = 0.0,
      } = session.metadata || {};

      let seatNumbers = [];
      if (rawSeatNumbers) {
        try {
          const parsed = JSON.parse(rawSeatNumbers);
          seatNumbers = Array.isArray(parsed) ? parsed : [parsed];
        } catch (e) {
          seatNumbers = String(rawSeatNumbers)
            .split(",")
            .map((s) => s.trim().replace(/[\[\]"]/g, ""));
        }
      } else {
        seatNumbers = [legacySeat];
      }

      seatNumbers = seatNumbers.filter(Boolean).map(Number);

      if (seatNumbers.length === 0 || seatNumbers.length > 6) {
        if (session.payment_intent) {
          await stripe.refunds.create({
            payment_intent: session.payment_intent,
          });
        }
        return res.status(400).json({
          error: "You can book between 1 and 6 seats per transaction.",
        });
      }

      const customerEmail =
        session.customer_email ||
        session.customer_details?.email ||
        "user@riocinema.fi";

      if (!showtimeId || seatNumbers.length === 0) {
        return res
          .status(400)
          .json({ error: "Missing booking details in session metadata." });
      }

      const paymentRecord = await getPaymentByIntentId(
        pool,
        session.payment_intent,
      );

      if (paymentRecord && paymentRecord.status === "succeeded") {
        const existingBookings = await getBookingsByPaymentId(
          pool,
          paymentRecord.id,
        );

        return res.status(200).json({
          message: "Booking already confirmed!",
          bookings: existingBookings,
        });
      }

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

      const newPayment = await createPaymentRecord(pool, {
        stripePaymentIntentId: session.payment_intent,
        customerEmail,
        amount: session.amount_total ? session.amount_total / 100 : 0.0,
        currency: session.currency || "eur",
        status: "succeeded",
      });

      const paymentId = newPayment.id;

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
            parseInt(adultCount, 10) || 0,
            parseInt(childCount, 10) || 0,
            parseFloat(totalPrice) || 0.0,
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
   * @swagger
   * /api/bookings:
   *   post:
   *     summary: Create manual/direct bookings (1 to 6 seats)
   *     description: Creates direct seat bookings for a showtime manually. Enforces all business rules including seat availability, staff-reserved seat #11, 1-6 seat limit, and orphan-seat validation. Uses null for payment_id.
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
   *         description: Manual bookings created successfully.
   *       400:
   *         description: Missing parameters, invalid seat count, orphan-seat violation, or seat already booked.
   *       403:
   *         description: Forbidden - Seat #11 is permanently reserved for staff.
   *       500:
   *         description: Internal server error while creating bookings.
   */
  router.post("/", async (req, res) => {
    try {
      const {
        showtimeId,
        seatNumbers: rawSeatNumbers,
        seatNumber: legacySeat,
        customeremail,
      } = req.body;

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

      if (!showtimeId || seatNumbers.length === 0) {
        return res.status(400).json({
          error: "Showtime ID and at least one seat number are required.",
        });
      }

      const emailToUse = customeremail || "user@riocinema.fi";

      await validateSeatsForShowtime(pool, showtimeId, seatNumbers, emailToUse);

      const client = await pool.connect();
      const savedBookings = [];

      try {
        await client.query("BEGIN");

        for (const seat of seatNumbers) {
          const newBooking = await createBooking(
            client,
            showtimeId,
            seat,
            emailToUse,
            null,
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

      res.status(201).json({
        message: "Manual bookings created successfully!",
        bookings: savedBookings,
      });
    } catch (err) {
      console.error("Error creating manual bookings:", err);

      const statusCode = err.statusCode || 500;

      if (err.code === "23505") {
        return res.status(400).json({
          error:
            "One or more of these seats have just been booked by someone else.",
        });
      }

      res
        .status(statusCode)
        .json({ error: err.message || "Failed to create bookings" });
    }
  });

  return router;
};
