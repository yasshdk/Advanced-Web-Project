const express = require("express");
const Stripe = require("stripe");

const stripe = Stripe(process.env.STRIPE_KEY);

const {
  getDetailedBookingsByShowtimeId,
  createBooking,
  validateSeatsForShowtime,
  createReservation,
  getShowtimeDateTime,
} = require("../models/bookingModel");

const { validateReservationTiming } = require("../services/BookingRules");

module.exports = function (pool) {
  const router = express.Router();

  // Authentication middleware for Pay Later reservations.
  const requireAuth = (req, res, next) => {
    if (req.session && req.session.userId) {
      return next();
    }

    return res.status(401).json({
      error: "Unauthorized: Please log in to reserve seats.",
    });
  };

  // Normalize supported frontend seat input formats.
  const normalizeSeatNumbers = (rawSeatNumbers, legacySeat) => {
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
            .map((seat) => seat.trim())
        : [legacySeat];
    }

    return seatNumbers
      .filter((seat) => seat !== undefined && seat !== null && seat !== "")
      .map(Number);
  };

  // Validate positive integer seats and reject duplicates.
  const validateSeatNumbers = (seatNumbers) => {
    return (
      Array.isArray(seatNumbers) &&
      seatNumbers.length > 0 &&
      seatNumbers.every((seat) => Number.isInteger(seat) && seat > 0) &&
      new Set(seatNumbers).size === seatNumbers.length
    );
  };

  // Delete expired temporary reservations for the requested seats.
  // Required because the database has a unique constraint on
  // (showtime_id, seat_number).
  const deleteExpiredReservations = async (client, showtimeId, seatNumbers) => {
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
  };

  /**
   * @swagger
   * /api/bookings/showtime/{showtimeId}:
   *   get:
   *     summary: Fetch booked and reserved seats for a showtime
   *     description: Returns active reservations and confirmed bookings for the selected showtime.
   *     tags:
   *       - Bookings
   *     parameters:
   *       - in: path
   *         name: showtimeId
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Booked and reserved seats returned successfully.
   *       500:
   *         description: Failed to retrieve bookings.
   */
  router.get("/showtime/:showtimeId", async (req, res) => {
    try {
      const { showtimeId } = req.params;

      const detailedBookings = await getDetailedBookingsByShowtimeId(
        pool,
        showtimeId,
      );

      return res.json(detailedBookings);
    } catch (err) {
      console.error("Error fetching detailed booked seats:", err);

      return res.status(500).json({
        error: "Failed to fetch bookings.",
      });
    }
  });

  /**
   * @swagger
   * /api/bookings/reservations:
   *   post:
   *     summary: Create a Pay Later seat reservation
   *     description: Creates temporary reservations for authenticated customers. Reservations expire two hours before showtime, subject to the existing four-hour reservation cutoff.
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
   *         description: Reservations created successfully.
   *       400:
   *         description: Invalid seat data or reservation conflict.
   *       401:
   *         description: Authentication required.
   *       409:
   *         description: One or more seats are unavailable.
   */
  router.post("/reservations", requireAuth, async (req, res) => {
    try {
      const {
        showtimeId,
        seatNumbers: rawSeatNumbers,
        seatNumber: legacySeat,
        adultCount = 0,
        childCount = 0,
        totalPrice = 0,
      } = req.body;

      const seatNumbers = normalizeSeatNumbers(rawSeatNumbers, legacySeat);

      if (!showtimeId || !validateSeatNumbers(seatNumbers)) {
        return res.status(400).json({
          error: "Please provide a valid showtime and seat selection.",
        });
      }

      const userId = req.session.userId;
      const customerEmail = req.session.email || "user@riocinema.fi";
      const { randomUUID } = require("crypto");
      const reservationGroupId = randomUUID();

      // Preserve the existing four-hour reservation cutoff.
      const showtimeDateTime = await getShowtimeDateTime(pool, showtimeId);

      validateReservationTiming(showtimeDateTime);

      // Check seat availability and existing cinema booking rules.
      await validateSeatsForShowtime(
        pool,
        showtimeId,
        seatNumbers,
        customerEmail,
      );

      // Pay Later reservations expire two hours before showtime.
      const expiresAt = new Date(
        showtimeDateTime.getTime() - 2 * 60 * 60 * 1000,
      );

      const client = await pool.connect();
      const savedReservations = [];

      try {
        await client.query("BEGIN");

        // Remove expired rows before inserting new reservations.
        await deleteExpiredReservations(client, showtimeId, seatNumbers);

        for (const seat of seatNumbers) {
          const reservation = await createReservation(client, {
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

          savedReservations.push(reservation);
        }

        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }

      return res.status(201).json({
        message:
          "Seats reserved successfully! Complete payment up to 2 hours before showtime.",
        reservations: savedReservations,
      });
    } catch (err) {
      console.error("Error creating reservation:", err);

      if (err.code === "23505") {
        return res.status(409).json({
          error:
            "One or more of these seats have just been reserved or booked by someone else.",
        });
      }

      return res.status(err.statusCode || 500).json({
        error: err.message || "Failed to create reservation.",
      });
    }
  });

  /**
   * @swagger
   * /api/bookings/confirm:
   *   post:
   *     summary: Verify an existing Stripe booking
   *     description: Verifies Stripe payment and checks the existing reservation group. This endpoint never inserts or updates bookings. The Stripe webhook is responsible for confirming reservations.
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
   *                 description: Stripe Checkout Session ID.
   *     responses:
   *       200:
   *         description: All reservations have been confirmed by the webhook.
   *       202:
   *         description: Payment succeeded but the webhook has not confirmed the reservations yet.
   *       400:
   *         description: Invalid session or payment not completed.
   *       404:
   *         description: Reservation group not found.
   *       409:
   *         description: Reservation data does not match Stripe metadata.
   *       500:
   *         description: Verification failed.
   */
  router.post("/confirm", async (req, res) => {
    try {
      const { sessionId } = req.body;

      if (!sessionId) {
        return res.status(400).json({
          error: "Session ID is required.",
        });
      }

      // Verify payment directly with Stripe.
      // This endpoint does not use the browser redirect as proof of payment.
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      if (session.mode !== "payment" || session.payment_status !== "paid") {
        return res.status(400).json({
          error: "Payment has not been completed.",
        });
      }

      const metadata = session.metadata || {};
      const showtimeId = metadata.showtimeId;
      const reservationGroupId = metadata.reservationGroupId;

      if (!showtimeId || !reservationGroupId) {
        return res.status(400).json({
          error:
            "Missing showtime or reservation group information in Stripe metadata.",
        });
      }

      const paymentIntentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id;

      if (!paymentIntentId) {
        return res.status(400).json({
          error: "Stripe PaymentIntent ID is missing.",
        });
      }

      // Read and validate the seats stored in Stripe metadata.
      let seatNumbers;

      try {
        const parsedSeats = JSON.parse(metadata.seatNumbers || "[]");

        seatNumbers = Array.isArray(parsedSeats)
          ? parsedSeats.map(Number)
          : [Number(parsedSeats)];
      } catch {
        seatNumbers = String(metadata.seatNumbers || "")
          .split(",")
          .map((seat) => Number(seat.trim()));
      }

      if (!validateSeatNumbers(seatNumbers) || seatNumbers.length > 6) {
        return res.status(400).json({
          error: "Invalid seat numbers. You can book between 1 and 6 seats.",
        });
      }

      // Read the existing reservation group and its payment record.
      // This query is READ-ONLY: it does not insert or update anything.
      const groupResult = await pool.query(
        `
        SELECT
          b.id,
          b.reservation_group_id,
          b.showtime_id,
          b.seat_number,
          b.status,
          b.payment_id,
          b.expires_at,
          p.stripe_payment_intent_id
        FROM public.bookings b
        LEFT JOIN public.payments p
          ON p.id = b.payment_id
        WHERE b.reservation_group_id = $1
        ORDER BY b.seat_number
        `,
        [reservationGroupId],
      );

      const groupRows = groupResult.rows;

      if (groupRows.length === 0) {
        return res.status(404).json({
          paymentStatus: "paid",
          bookingStatus: "not_found",
          error:
            "No reservations were found for this Stripe reservation group.",
        });
      }

      // Verify that the database reservation group matches Stripe metadata.
      const databaseShowtimeIds = new Set(
        groupRows.map((row) => String(row.showtime_id)),
      );

      const databaseSeats = groupRows
        .map((row) => Number(row.seat_number))
        .sort((a, b) => a - b);

      const metadataSeats = [...seatNumbers].sort((a, b) => a - b);

      const seatsMatch =
        databaseSeats.length === metadataSeats.length &&
        databaseSeats.every((seat, index) => seat === metadataSeats[index]);

      if (
        databaseShowtimeIds.size !== 1 ||
        !databaseShowtimeIds.has(String(showtimeId)) ||
        !seatsMatch
      ) {
        return res.status(409).json({
          paymentStatus: "paid",
          bookingStatus: "mismatch",
          error: "Stripe metadata does not match the saved reservation group.",
        });
      }

      // Only the webhook is allowed to change reserved rows to confirmed.
      const allConfirmed = groupRows.every(
        (row) =>
          row.status === "confirmed" &&
          row.payment_id !== null &&
          row.stripe_payment_intent_id === paymentIntentId,
      );

      if (!allConfirmed) {
        const allStillReserved = groupRows.every(
          (row) => row.status === "reserved" && row.payment_id === null,
        );

        if (allStillReserved) {
          return res.status(202).json({
            paymentStatus: "paid",
            bookingStatus: "pending",
            message:
              "Payment received. Your booking is waiting for webhook confirmation.",
            bookings: [],
          });
        }

        return res.status(409).json({
          paymentStatus: "paid",
          bookingStatus: "invalid",
          error:
            "The reservation group is not fully confirmed or does not match this Stripe payment.",
        });
      }

      // Return existing confirmed rows. No booking or payment writes occur here.
      const confirmedBookings = groupRows.map((row) => ({
        id: row.id,
        reservation_group_id: row.reservation_group_id,
        showtime_id: row.showtime_id,
        seat_number: row.seat_number,
        status: row.status,
        payment_id: row.payment_id,
        expires_at: row.expires_at,
      }));

      return res.status(200).json({
        paymentStatus: "paid",
        bookingStatus: "confirmed",
        message: "Your payment and booking have been confirmed.",
        bookings: confirmedBookings,
      });
    } catch (err) {
      console.error("Error verifying Stripe booking:", err);

      return res.status(500).json({
        error: "Failed to verify booking status.",
      });
    }
  });

  /**
   * @swagger
   * /api/bookings:
   *   post:
   *     summary: Create manual or direct bookings
   *     description: Creates direct confirmed bookings without a Stripe payment. Applies existing seat availability and cinema seat rules.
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
   *               customeremail:
   *                 type: string
   *                 format: email
   *     responses:
   *       201:
   *         description: Manual bookings created successfully.
   *       400:
   *         description: Invalid seat data or seat conflict.
   *       409:
   *         description: One or more seats are unavailable.
   *       500:
   *         description: Failed to create manual bookings.
   */
  router.post("/", async (req, res) => {
    try {
      const {
        showtimeId,
        seatNumbers: rawSeatNumbers,
        seatNumber: legacySeat,
        customeremail,
      } = req.body;

      const seatNumbers = normalizeSeatNumbers(rawSeatNumbers, legacySeat);

      if (!showtimeId || !validateSeatNumbers(seatNumbers)) {
        return res.status(400).json({
          error: "Please provide a valid showtime and seat selection.",
        });
      }

      const emailToUse = customeremail || "user@riocinema.fi";

      await validateSeatsForShowtime(pool, showtimeId, seatNumbers, emailToUse);

      const client = await pool.connect();
      const savedBookings = [];

      try {
        await client.query("BEGIN");

        // Remove expired temporary reservations before direct booking.
        await deleteExpiredReservations(client, showtimeId, seatNumbers);

        for (const seat of seatNumbers) {
          const booking = await createBooking(
            client,
            showtimeId,
            seat,
            emailToUse,
            null,
          );

          savedBookings.push(booking);
        }

        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }

      return res.status(201).json({
        message: "Manual bookings created successfully!",
        bookings: savedBookings,
      });
    } catch (err) {
      console.error("Error creating manual bookings:", err);

      if (err.code === "23505") {
        return res.status(409).json({
          error:
            "One or more of these seats have just been booked by someone else.",
        });
      }

      return res.status(err.statusCode || 500).json({
        error: err.message || "Failed to create bookings.",
      });
    }
  });

  return router;
};
