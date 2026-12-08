const express = require("express");
const Stripe = require("stripe");
const { randomUUID } = require("crypto");

const stripe = Stripe(process.env.STRIPE_KEY);

const {
  getDetailedBookingsByShowtimeId,
  createBooking,
  validateSeatsForShowtime,
  createReservation,
  getShowtimeDateTime,
  getShowtimeCapacity,
  deleteReservationsByGroup,
  getUnpaidReservationCount,
} = require("../models/bookingModel");

const {
  validateReservationTiming,
  hasOrphanSeatViolation,
  getSeatHoldExpiration,
  getCheckoutHoldExpiration,
  getSeatHoldDuration,
  getCheckoutHoldDuration,
  getMaxSeatsPerBooking,
} = require("../services/BookingRules");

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

  // Create a guest session when the customer is not logged in.
  const ensureGuestSession = (req, res, next) => {
    if (!req.session.userId && !req.session.guestSessionId) {
      req.session.guestSessionId = randomUUID();
    }

    next();
  };

  // Allow either a registered user or a guest session to hold seats.
  const requireBookingIdentity = (req, res, next) => {
    if (req.session?.userId) {
      return next();
    }

    if (!req.session) {
      return res.status(500).json({
        error: "Session could not be initialized.",
      });
    }

    if (!req.session.guestSessionId) {
      req.session.guestSessionId = randomUUID();
    }

    return next();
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

  // Delete only expired, unpaid reservations for the requested seats.
  // This frees the seat so a new reservation can be created.
  const deleteExpiredReservations = async (client, showtimeId, seatNumbers) => {
    await client.query(
      `
    DELETE FROM public.bookings
    WHERE showtime_id = $1
      AND seat_number = ANY($2::int[])
      AND status = 'reserved'
      AND payment_id IS NULL
      AND expires_at IS NOT NULL
      AND expires_at <= NOW()
    `,
      [showtimeId, seatNumbers],
    );
  };

  /**
   * @swagger
   * /api/bookings/hold:
   *   post:
   *     summary: Temporarily hold seats
   *     description: >
   *       Temporarily holds one or more seats for a registered customer
   *       or guest session. The duration is retrieved from
   *       public.business_rules.seat_hold_duration.
   *       When additional seats are added to an existing hold, the earliest
   *       existing expiration time is preserved.
   *       Seat 11 is reserved for staff.
   *     tags:
   *       - Bookings
   *     security:
   *       - cookieAuth: []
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
   *                 example: 25
   *               seatNumbers:
   *                 type: array
   *                 minItems: 1
   *                 uniqueItems: true
   *                 items:
   *                   type: integer
   *                 example: [12, 13]
   *               seatNumber:
   *                 type: integer
   *                 description: Legacy single-seat input.
   *                 example: 12
   *               email:
   *                 type: string
   *                 format: email
   *                 example: customer@example.com
   *               customerEmail:
   *                 type: string
   *                 format: email
   *                 example: customer@example.com
   *     responses:
   *       201:
   *         description: Seats held successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: Seats held successfully for 3 minutes.
   *                 showtimeId:
   *                   type: integer
   *                   example: 25
   *                 seatNumbers:
   *                   type: array
   *                   items:
   *                     type: integer
   *                   example: [12, 13]
   *                 createdSeats:
   *                   type: array
   *                   items:
   *                     type: integer
   *                   example: [12, 13]
   *                 existingSeats:
   *                   type: array
   *                   items:
   *                     type: integer
   *                   example: []
   *                 expiresAt:
   *                   type: string
   *                   format: date-time
   *                 holdDurationMinutes:
   *                   type: integer
   *                   description: Duration configured in business_rules.
   *                   example: 3
   *       400:
   *         description: Invalid seat selection, seat limit exceeded, or isolated seat violation.
   *       404:
   *         description: Showtime not found.
   *       409:
   *         description: One or more seats are unavailable.
   *       500:
   *         description: Session or server error.
   */

  router.post("/hold", requireBookingIdentity, async (req, res) => {
    const { showtimeId } = req.body;
    const userId = req.session.userId || null;
    const guestSessionId = userId ? null : req.session.guestSessionId;
    const customerEmail =
      req.session.email || req.body.email || req.body.customerEmail || null;

    const rawSeats = req.body.seatNumbers ?? [req.body.seatNumber];
    const seatNumbers = Array.isArray(rawSeats) ? rawSeats.map(Number) : [];

    if (
      !Number.isInteger(Number(showtimeId)) ||
      Number(showtimeId) <= 0 ||
      seatNumbers.length === 0 ||
      seatNumbers.includes(11) ||
      seatNumbers.some((seat) => !Number.isInteger(seat) || seat <= 0) ||
      new Set(seatNumbers).size !== seatNumbers.length
    ) {
      return res.status(400).json({
        message: "Provide unique valid seat numbers. Seat 11 is reserved.",
      });
    }

    let client;

    try {
      client = await pool.connect();
      await client.query("BEGIN");

      const userRole = String(req.session?.role || "").toLowerCase();
      const isCashierOrAdmin = ["cashier", "admin"].includes(userRole);

      let maxSeatsPerBooking = null;

      // Only regular customers have the configured seat limit.
      if (!isCashierOrAdmin) {
        maxSeatsPerBooking = await getMaxSeatsPerBooking(client);

        if (seatNumbers.length > maxSeatsPerBooking) {
          await client.query("ROLLBACK");

          return res.status(400).json({
            message: `You can hold a maximum of ${maxSeatsPerBooking} seats per showtime.`,
          });
        }
      }

      const showtime = await client.query(
        `SELECT id
       FROM public.showtimes
       WHERE id = $1
       FOR UPDATE`,
        [showtimeId],
      );

      if (showtime.rowCount === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "Showtime not found." });
      }

      await deleteExpiredReservations(client, showtimeId, seatNumbers);

      // Get all active temporary holds belonging to this user or guest.
      const existingHolds = await client.query(
        `SELECT seat_number, expires_at
       FROM public.bookings
       WHERE showtime_id = $1
         AND status = 'reserved'
         AND reservation_group_id IS NULL
         AND payment_id IS NULL
         AND expires_at > NOW()
         AND (
           ($2::int IS NOT NULL AND user_id = $2)
           OR
           ($3::uuid IS NOT NULL AND guest_session_id = $3 AND user_id IS NULL)
         )`,
        [showtimeId, userId, guestSessionId],
      );

      const existingSeatNumbers = new Set(
        existingHolds.rows.map((row) => Number(row.seat_number)),
      );

      // Combine existing holds with newly requested seats.
      const allUserSeats = new Set([...existingSeatNumbers, ...seatNumbers]);

      // Enforce the configured limit across all active holds for customers.
      // Cashiers and admins are exempt from this limit.
      if (!isCashierOrAdmin && allUserSeats.size > maxSeatsPerBooking) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          message: `You cannot hold more than ${maxSeatsPerBooking} seats for one showtime.`,
        });
      }

      // Check auditorium capacity.
      const capacity = Number(await getShowtimeCapacity(client, showtimeId));

      if (!Number.isFinite(capacity) || capacity <= 0) {
        throw new Error("Could not verify auditorium capacity.");
      }

      const invalidSeats = [...allUserSeats].filter(
        (seat) => seat > capacity + 11,
      );

      if (invalidSeats.length > 0) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          message: `Invalid seat number(s): ${invalidSeats.join(", ")}.`,
        });
      }

      // Check seats occupied by other customers.
      const occupiedResult = await client.query(
        `SELECT seat_number
       FROM public.bookings
       WHERE showtime_id = $1
         AND status IN ('reserved', 'confirmed')
         AND (
           status = 'confirmed'
           OR expires_at > NOW()
         )
         AND NOT (
           ($2::int IS NOT NULL
             AND user_id = $2
             AND reservation_group_id IS NULL
             AND payment_id IS NULL)
           OR
           ($3::uuid IS NOT NULL
             AND guest_session_id = $3
             AND user_id IS NULL
             AND reservation_group_id IS NULL
             AND payment_id IS NULL)
         )`,
        [showtimeId, userId, guestSessionId],
      );

      const occupiedSeats = occupiedResult.rows.map((row) =>
        Number(row.seat_number),
      );

      // Seat 11 is always reserved for staff.
      if (!occupiedSeats.includes(11)) {
        occupiedSeats.push(11);
      }

      // Check requested seats against existing occupied seats.
      const unavailableSeats = seatNumbers.filter((seat) =>
        occupiedSeats.includes(seat),
      );

      if (unavailableSeats.length > 0) {
        await client.query("ROLLBACK");

        return res.status(409).json({
          message: "One or more selected seats are no longer available.",
          unavailableSeats,
        });
      }

      // Apply the shared orphan-seat rule from BookingRules.js.
      if (
        !isCashierOrAdmin &&
        hasOrphanSeatViolation(capacity, occupiedSeats, [...allUserSeats])
      ) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          message:
            "The selected seats would leave an isolated seat. Please choose different seats.",
        });
      }

      // Reuse the earliest expiration across all existing holds.
      // Adding seats never restarts the 3-minute timer.
      // Read the configured seat-hold duration from business_rules.
      const holdDurationMinutes = await getSeatHoldDuration(client);

      // Reuse the earliest expiration across all existing holds.
      // Adding seats never restarts the original timer.
      const expiresAt =
        existingHolds.rows.length > 0
          ? new Date(
              Math.min(
                ...existingHolds.rows.map((hold) =>
                  new Date(hold.expires_at).getTime(),
                ),
              ),
            )
          : getSeatHoldExpiration(holdDurationMinutes);

      const createdSeats = [];

      for (const seatNumber of seatNumbers) {
        if (existingSeatNumbers.has(seatNumber)) {
          continue;
        }

        await createReservation(client, {
          userId,
          guestSessionId,
          reservationGroupId: null,
          showtimeId: Number(showtimeId),
          seatNumber,
          customerEmail,
          expiresAt,
        });

        createdSeats.push(seatNumber);
      }

      await client.query("COMMIT");

      return res.status(201).json({
        message: `Seats held successfully for ${holdDurationMinutes} minutes.`,
        showtimeId: Number(showtimeId),
        seatNumbers,
        createdSeats,
        existingSeats: seatNumbers.filter((seat) =>
          existingSeatNumbers.has(seat),
        ),
        expiresAt,
        holdDurationMinutes,
      });
    } catch (error) {
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }

      if (error.code === "23505") {
        return res.status(409).json({
          message: "One or more selected seats are no longer available.",
        });
      }

      console.error("Temporary seat hold error:", error);

      return res.status(500).json({
        message: "Failed to hold seats.",
      });
    } finally {
      if (client) client.release();
    }
  });

  /**
   * @swagger
   * /api/bookings/hold:
   *   delete:
   *     summary: Release multiple temporary seat holds
   *     description: >
   *       Releases one or more temporary seat holds belonging
   *       to the current registered user or guest session.
   *       It cannot release another customer's holds, Pay Later reservations,
   *       or confirmed bookings.
   *     tags:
   *       - Bookings
   *     security:
   *       - cookieAuth: []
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
   *                 example: 1
   *               seatNumbers:
   *                 type: array
   *                 minItems: 1
   *                 uniqueItems: true
   *                 items:
   *                   type: integer
   *                 example: [12, 13, 14]
   *     responses:
   *       200:
   *         description: Temporary seat holds processed successfully.
   *       400:
   *         description: Invalid showtime or seat numbers.
   *       500:
   *         description: Server error.
   */
  router.delete("/hold", requireBookingIdentity, async (req, res) => {
    const { showtimeId } = req.body;
    const userId = req.session.userId || null;
    const guestSessionId = userId ? null : req.session.guestSessionId;

    // Support both single-seat and multiple-seat requests.
    const rawSeats = req.body.seatNumbers ?? [req.body.seatNumber];
    const seatNumbers = Array.isArray(rawSeats) ? rawSeats.map(Number) : [];

    if (
      !Number.isInteger(Number(showtimeId)) ||
      Number(showtimeId) <= 0 ||
      seatNumbers.length === 0 ||
      seatNumbers.some((seat) => !Number.isInteger(seat) || seat <= 0) ||
      new Set(seatNumbers).size !== seatNumbers.length
    ) {
      return res.status(400).json({
        message: "A valid showtimeId and unique seatNumbers are required.",
      });
    }

    let client;

    try {
      client = await pool.connect();
      await client.query("BEGIN");

      // Delete only this user's or guest's own temporary holds.
      const result = await client.query(
        `DELETE FROM public.bookings
       WHERE showtime_id = $1
         AND seat_number = ANY($2::int[])
         AND status = 'reserved'
         AND reservation_group_id IS NULL
         AND payment_id IS NULL
         AND (
           ($3::int IS NOT NULL AND user_id = $3)
           OR
           ($4::uuid IS NOT NULL AND guest_session_id = $4 AND user_id IS NULL)
         )
       RETURNING seat_number`,
        [showtimeId, seatNumbers, userId, guestSessionId],
      );

      await client.query("COMMIT");

      const releasedSeats = result.rows.map((row) => Number(row.seat_number));

      return res.status(200).json({
        message: "Temporary seat holds processed.",
        releasedSeats,
        releasedCount: releasedSeats.length,
      });
    } catch (error) {
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }

      console.error("Release seat holds error:", error);

      return res.status(500).json({
        message: "Failed to release seat holds.",
      });
    } finally {
      if (client) client.release();
    }
  });

  /**
   * @swagger
   * /api/bookings/showtime/{showtimeId}:
   *   get:
   *     summary: Fetch booked and reserved seats for a showtime
   *     description: Returns active reservations, confirmed bookings, the current user's or guest's own temporary holds, and the configured seat hold duration from business rules.
   *     tags:
   *       - Bookings
   *     parameters:
   *       - in: path
   *         name: showtimeId
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID of the showtime.
   *     responses:
   *       200:
   *         description: Bookings and seat hold duration returned successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 bookings:
   *                   type: array
   *                   description: Booked and reserved seat information.
   *                   items:
   *                     type: object
   *                     properties:
   *                       id:
   *                         type: integer
   *                         nullable: true
   *                       seat_number:
   *                         type: integer
   *                       status:
   *                         type: string
   *                         example: reserved
   *                       customer_email:
   *                         type: string
   *                         nullable: true
   *                       reservation_group_id:
   *                         type: integer
   *                         nullable: true
   *                       payment_id:
   *                         type: integer
   *                         nullable: true
   *                       expires_at:
   *                         type: string
   *                         format: date-time
   *                         nullable: true
   *                       is_mine:
   *                         type: boolean
   *                 seatHoldDuration:
   *                   type: integer
   *                   description: Temporary seat hold duration in minutes, read from business_rules.
   *                   example: 3
   *       500:
   *         description: Failed to retrieve bookings or booking rules.
   */
  router.get("/showtime/:showtimeId", ensureGuestSession, async (req, res) => {
    try {
      const { showtimeId } = req.params;

      const detailedBookings = await getDetailedBookingsByShowtimeId(
        pool,
        showtimeId,
        req.session?.userId || null,
        req.session?.userId ? null : req.session?.guestSessionId || null,
      );

      // Retrieve the configured seat hold duration from business_rules.
      const seatHoldDuration = await getSeatHoldDuration(pool);

      // Return both the existing booking data and the configured duration.
      return res.json({
        bookings: detailedBookings,
        seatHoldDuration,
      });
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
   *     description: Converts the authenticated customer's active 5-minute seat holds into normal Pay Later reservations. Reservations expire two hours before showtime, subject to the existing four-hour reservation cutoff.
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
   *         description: One or more seats are unavailable or their temporary holds have expired.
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
      const reservationGroupId = randomUUID();

      // Preserve the existing four-hour reservation cutoff.
      const showtimeDateTime = await getShowtimeDateTime(pool, showtimeId);

      validateReservationTiming(showtimeDateTime);

      // Count the user's existing unpaid reserved seats for this showtime.
      const existingUnpaidReservationsCount = await getUnpaidReservationCount(
        pool,
        showtimeId,
        userId,
        seatNumbers,
      );

      // Check seat availability and existing cinema booking rules.
      await validateSeatsForShowtime(
        pool,
        showtimeId,
        seatNumbers,
        customerEmail,
        userId,
        existingUnpaidReservationsCount,
      );

      // Pay Later reservations expire two hours before showtime.
      const expiresAt = new Date(
        showtimeDateTime.getTime() - 2 * 60 * 60 * 1000,
      );

      const client = await pool.connect();
      const savedReservations = [];

      try {
        await client.query("BEGIN");

        // Remove expired rows before processing reservations.
        await deleteExpiredReservations(client, showtimeId, seatNumbers);

        // Find this user's active temporary holds.
        const existingHolds = await client.query(
          `SELECT id, seat_number
           FROM public.bookings
           WHERE showtime_id = $1
             AND user_id = $2
             AND seat_number = ANY($3::int[])
             AND status = 'reserved'
             AND reservation_group_id IS NULL
             AND payment_id IS NULL
             AND expires_at > NOW()
           FOR UPDATE`,
          [showtimeId, userId, seatNumbers],
        );

        const heldSeats = existingHolds.rows.map((row) =>
          Number(row.seat_number),
        );

        // Convert existing temporary holds into normal Pay Later reservations.
        if (heldSeats.length > 0) {
          const updatedReservations = await client.query(
            `UPDATE public.bookings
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
             RETURNING *`,
            [
              reservationGroupId,
              expiresAt,
              customerEmail,
              adultCount,
              childCount,
              totalPrice,
              showtimeId,
              userId,
              heldSeats,
            ],
          );

          if (updatedReservations.rowCount !== heldSeats.length) {
            throw new Error("Some temporary seat holds have expired.");
          }

          savedReservations.push(...updatedReservations.rows);
        }

        // Create reservations only for seats without an existing temporary hold.
        const seatsToCreate = seatNumbers.filter(
          (seat) => !heldSeats.includes(Number(seat)),
        );

        for (const seat of seatsToCreate) {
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
   *     summary: Create cashier bookings with cash or card payment
   *     description: Creates confirmed bookings and records manual cash or physical card payment.
   *     tags:
   *       - Bookings
   *     security:
   *       - sessionAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - showtimeId
   *               - seatNumbers
   *               - paymentMethod
   *             properties:
   *               showtimeId:
   *                 type: integer
   *               seatNumbers:
   *                 type: array
   *                 items:
   *                   type: integer
   *               paymentMethod:
   *                 type: string
   *                 enum: [cash, card]
   *               customeremail:
   *                 type: string
   *                 format: email
   *               externalReference:
   *                 type: string
   *                 description: Optional receipt or card terminal reference.
   *     responses:
   *       201:
   *         description: Payment and bookings created successfully.
   *       400:
   *         description: Invalid booking or payment data.
   *       403:
   *         description: Cashier or admin access required.
   *       409:
   *         description: One or more seats are unavailable.
   *       500:
   *         description: Failed to create cashier booking.
   */
  router.post("/", async (req, res) => {
    // Only cashiers and admins can create cashier bookings.
    if (!["cashier", "admin"].includes(req.session?.role)) {
      return res.status(403).json({
        error: "Only cashiers and admins can create these bookings.",
      });
    }

    const {
      showtimeId,
      seatNumbers: rawSeatNumbers,
      seatNumber: legacySeat,
      customeremail,
      paymentMethod,
      externalReference,
    } = req.body;

    const seatNumbers = normalizeSeatNumbers(rawSeatNumbers, legacySeat);

    if (!showtimeId || !validateSeatNumbers(seatNumbers)) {
      return res.status(400).json({
        error: "Please provide a valid showtime and seat selection.",
      });
    }

    if (!["cash", "card"].includes(paymentMethod)) {
      return res.status(400).json({
        error: "Payment method must be cash or card.",
      });
    }

    const emailToUse = customeremail?.trim() || null;

    if (emailToUse && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailToUse)) {
      return res.status(400).json({
        error: "Please provide a valid customer email.",
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Remove expired temporary reservations.
      await deleteExpiredReservations(client, showtimeId, seatNumbers);

      // Lock the showtime while checking and creating bookings.
      const showtimeResult = await client.query(
        `SELECT
          s.id,
          s.price,
          s.original_price,
          s.price_increase_enabled,
          m.original_price AS movie_original_price,
          m.price_increase_enabled AS movie_price_increase_enabled
       FROM showtimes s
       JOIN movies m ON m.tmdb_id = s.movie_id
       WHERE s.id = $1
       FOR UPDATE OF s`,
        [showtimeId],
      );

      if (showtimeResult.rowCount === 0) {
        const error = new Error("Showtime not found.");
        error.statusCode = 404;
        throw error;
      }

      // Remove this cashier's own temporary holds for the selected seats.
      // The showtime lock ensures another hold request cannot race this sale.
      await client.query(
        `DELETE FROM public.bookings
   WHERE showtime_id = $1
     AND seat_number = ANY($2::int[])
     AND user_id = $3
     AND status = 'reserved'
     AND reservation_group_id IS NULL
     AND payment_id IS NULL`,
        [showtimeId, seatNumbers, req.session.userId],
      );
      // Check seat availability inside the transaction.
      await validateSeatsForShowtime(
        client,
        showtimeId,
        seatNumbers,
        emailToUse,
        null,
        0,
        null,
        { cashier: true },
      );

      const showtime = showtimeResult.rows[0];

      // Use the configured showtime price.
      const unitPrice = Number(showtime.price);

      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        throw new Error("Invalid showtime price.");
      }

      const totalAmount = Number((unitPrice * seatNumbers.length).toFixed(2));

      // Record successful manual payment.
      // The cashier confirms that cash was received or the
      // physical card terminal transaction succeeded.
      const paymentResult = await client.query(
        `INSERT INTO payments (
          stripe_payment_intent_id,
          customer_email,
          amount,
          currency,
          status,
          payment_method,
          processed_by_user_id,
          external_reference
       )
       VALUES (NULL, $1, $2, 'eur', 'succeeded', $3, $4, $5)
       RETURNING *`,
        [
          emailToUse,
          totalAmount,
          paymentMethod,
          req.session.userId,
          externalReference?.trim() || null,
        ],
      );

      const payment = paymentResult.rows[0];

      const savedBookings = [];

      // Create confirmed bookings linked to this payment.
      for (const seat of seatNumbers) {
        const booking = await createBooking(
          client,
          showtimeId,
          seat,
          emailToUse,
          payment.id,
          1,
          0,
          unitPrice,
        );

        savedBookings.push(booking);
      }

      await client.query("COMMIT");

      return res.status(201).json({
        message: "Cashier payment and bookings created successfully.",
        payment,
        bookings: savedBookings,
        totalAmount,
        currency: "EUR",
      });
    } catch (err) {
      await client.query("ROLLBACK");

      console.error("Error creating cashier booking:", err);

      if (err.code === "23505") {
        return res.status(409).json({
          error: "One or more seats have just been booked by someone else.",
        });
      }

      return res.status(err.statusCode || 500).json({
        error: err.message || "Failed to create cashier booking.",
      });
    } finally {
      client.release();
    }
  });

  /**
   * @swagger
   * /api/bookings/{reservationGroupId}/cancel:
   *   delete:
   *     summary: Cancel an unpaid customer reservation
   *     description: >
   *       Allows an authenticated cashier or administrator to cancel
   *       an entire customer reservation group or selected seats.
   *       Only active, unpaid reservations can be cancelled.
   *       Confirmed bookings and bookings linked to payments cannot be deleted.
   *       Cashiers cannot cancel their own reservations.
   *       The cancellation reason is validated but is not stored in the database.
   *     tags:
   *       - Cashier Bookings
   *     security:
   *       - sessionAuth: []
   *     parameters:
   *       - in: path
   *         name: reservationGroupId
   *         required: true
   *         schema:
   *           type: string
   *         description: Reservation group ID to cancel.
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - reason
   *             properties:
   *               reason:
   *                 type: string
   *                 enum:
   *                   - CUSTOMER_REQUEST
   *                   - NO_SHOW
   *                 description: Reason for cancelling the reservation.
   *                 example: CUSTOMER_REQUEST
   *               cancelAll:
   *                 type: boolean
   *                 default: false
   *                 description: Set true to cancel the entire reservation group.
   *                 example: false
   *               seatNumbers:
   *                 type: array
   *                 description: >
   *                   Seat numbers to cancel when cancelAll is false.
   *                   Required when cancelling selected seats.
   *                 items:
   *                   type: integer
   *                 example: [12, 13]
   *     responses:
   *       200:
   *         description: Reservation seats cancelled successfully.
   *       400:
   *         description: Invalid cancellation reason, invalid seats, or reservation cannot be cancelled.
   *       403:
   *         description: Cashier or administrator access required, or attempting to cancel own reservation.
   *       404:
   *         description: Reservation group not found.
   *       500:
   *         description: Internal server error.
   */
  router.delete("/:reservationGroupId/cancel", async (req, res) => {
    // TODO: Allow only authenticated cashiers and admins to cancel reservations.
    const userRole = String(req.session?.role || "").toLowerCase();

    if (!req.session?.userId || !["cashier", "admin"].includes(userRole)) {
      return res.status(403).json({
        error: "Cashier or admin access required.",
      });
    }

    const { reservationGroupId } = req.params;
    const { reason, cancelAll = false, seatNumbers } = req.body;

    // TODO: Validate the cancellation reason.
    if (!["CUSTOMER_REQUEST", "NO_SHOW"].includes(reason)) {
      return res.status(400).json({
        error: "A valid cancellation reason is required.",
      });
    }

    // TODO: Validate the selected seat numbers.
    if (
      cancelAll !== true &&
      !validateSeatNumbers(
        Array.isArray(seatNumbers) ? seatNumbers.map(Number) : [],
      )
    ) {
      return res.status(400).json({
        error: "Please provide valid seat numbers to cancel.",
      });
    }

    const requestedSeats = cancelAll === true ? null : seatNumbers.map(Number);

    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query("BEGIN");
      transactionStarted = true;

      // TODO: Find the showtime belonging to this reservation group.
      const groupLookup = await client.query(
        `SELECT showtime_id
         FROM public.bookings
         WHERE reservation_group_id = $1
         LIMIT 1`,
        [reservationGroupId],
      );

      if (groupLookup.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          error: "Reservation not found.",
        });
      }

      const showtimeId = groupLookup.rows[0].showtime_id;

      // TODO: Lock the showtime to prevent concurrent seat changes.
      const showtimeResult = await client.query(
        `SELECT id
         FROM public.showtimes
         WHERE id = $1
         FOR UPDATE`,
        [showtimeId],
      );

      if (showtimeResult.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          error: "Showtime not found.",
        });
      }

      // TODO: Lock the reservation rows while checking cancellation eligibility.
      const reservationResult = await client.query(
        `SELECT *
         FROM public.bookings
         WHERE reservation_group_id = $1
         ORDER BY id
         FOR UPDATE`,
        [reservationGroupId],
      );

      const reservationRows = reservationResult.rows;

      // TODO: Determine whether to cancel the whole group or selected seats.
      const targetRows =
        cancelAll === true
          ? reservationRows
          : reservationRows.filter((booking) =>
              requestedSeats.includes(Number(booking.seat_number)),
            );

      if (targetRows.length === 0) {
        throw new Error("No matching reservation seats were found.");
      }

      if (cancelAll !== true && targetRows.length !== requestedSeats.length) {
        throw new Error(
          "One or more selected seats do not belong to this reservation.",
        );
      }

      // TODO: Protect paid and confirmed bookings from deletion.
      const validReservations = targetRows.every(
        (booking) =>
          booking.status === "reserved" &&
          booking.payment_id === null &&
          booking.expires_at &&
          new Date(booking.expires_at).getTime() > Date.now(),
      );

      if (!validReservations) {
        throw new Error("Only active, unpaid reservations can be cancelled.");
      }

      // TODO: Prevent cashiers from cancelling their own reservations.
      const isOwnReservation = targetRows.some(
        (booking) =>
          booking.user_id !== null &&
          String(booking.user_id) === String(req.session.userId),
      );

      if (isOwnReservation) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(403).json({
          error: "You cannot cancel your own reservation.",
        });
      }

      // TODO: Delete only the selected unpaid seats or the entire group.
      const deletedReservations = await deleteReservationsByGroup(
        client,
        reservationGroupId,
        requestedSeats,
      );

      // Verify that every requested seat was deleted.
      if (deletedReservations.length !== targetRows.length) {
        throw new Error(
          "Could not cancel all selected seats. Please try again.",
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return res.status(200).json({
        success: true,
        message: "Customer reservation cancelled successfully.",
        reservationGroupId,
        reason,
        cancelledSeats: deletedReservations.map((booking) =>
          Number(booking.seat_number),
        ),
        cancelledCount: deletedReservations.length,
      });
    } catch (error) {
      if (transactionStarted) {
        await client.query("ROLLBACK");
      }

      console.error("Cashier reservation cancellation error:", error);

      return res.status(400).json({
        error: error.message || "Failed to cancel reservation.",
      });
    } finally {
      client.release();
    }
  });

  /**
   * @swagger
   * /api/bookings/{reservationGroupId}/cashier-payment:
   *   post:
   *     summary: Complete an existing reservation with manual cashier payment
   *     description: >
   *       Allows an authenticated cashier or administrator to change the seats
   *       of an existing Pay Later reservation and complete payment using cash
   *       or a card terminal. Existing booking rows are updated rather than
   *       creating duplicate bookings.
   *     tags:
   *       - Cashier Bookings
   *     security:
   *       - sessionAuth: []
   *     parameters:
   *       - in: path
   *         name: reservationGroupId
   *         required: true
   *         schema:
   *           type: string
   *         description: Reservation group ID.
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - showtimeId
   *               - seatNumbers
   *               - paymentMethod
   *             properties:
   *               showtimeId:
   *                 type: integer
   *                 example: 25
   *               seatNumbers:
   *                 type: array
   *                 minItems: 1
   *                 maxItems: 6
   *                 uniqueItems: true
   *                 items:
   *                   type: integer
   *                 example: [52, 53]
   *               paymentMethod:
   *                 type: string
   *                 enum:
   *                   - cash
   *                   - card
   *                 example: cash
   *               customerEmail:
   *                 type: string
   *                 format: email
   *                 example: customer@example.com
   *               externalReference:
   *                 type: string
   *                 nullable: true
   *                 example: RECEIPT-12345
   *     responses:
   *       200:
   *         description: Reservation payment completed successfully.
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
   *                 reservationGroupId:
   *                   type: string
   *                 customerEmail:
   *                   type: string
   *                 payment:
   *                   type: object
   *                 bookings:
   *                   type: array
   *                   items:
   *                     type: object
   *                 totalAmount:
   *                   type: number
   *                   example: 28.76
   *                 currency:
   *                   type: string
   *                   example: eur
   *       400:
   *         description: Invalid request, unavailable seats, or expired reservation.
   *       403:
   *         description: Cashier or administrator access required.
   *       404:
   *         description: Reservation or showtime not found.
   *       409:
   *         description: Reservation has already been processed.
   *       500:
   *         description: Internal server error.
   */
  router.post("/:reservationGroupId/cashier-payment", async (req, res) => {
    const userRole = String(req.session?.role || "").toLowerCase();

    if (!req.session?.userId || !["cashier", "admin"].includes(userRole)) {
      return res.status(403).json({
        error: "Cashier or admin access required.",
      });
    }

    const { reservationGroupId } = req.params;

    const {
      showtimeId,
      seatNumbers,
      paymentMethod,
      customerEmail,
      externalReference,
    } = req.body;

    const normalizedPaymentMethod = String(paymentMethod || "").toLowerCase();

    if (!reservationGroupId || !Number.isInteger(Number(showtimeId))) {
      return res.status(400).json({
        error: "A valid reservation group and showtime are required.",
      });
    }

    if (
      !Array.isArray(seatNumbers) ||
      seatNumbers.length < 1 ||
      seatNumbers.length > 6 ||
      !seatNumbers.every(
        (seat) => Number.isInteger(Number(seat)) && Number(seat) > 0,
      )
    ) {
      return res.status(400).json({
        error: "Please provide between 1 and 6 valid seat numbers.",
      });
    }

    const requestedSeats = seatNumbers.map(Number);

    if (
      new Set(requestedSeats).size !== requestedSeats.length ||
      requestedSeats.includes(11)
    ) {
      return res.status(400).json({
        error: "Duplicate seats or the staff seat are not allowed.",
      });
    }

    if (!["cash", "card"].includes(normalizedPaymentMethod)) {
      return res.status(400).json({
        error: "Payment method must be cash or card.",
      });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query("BEGIN");
      transactionStarted = true;

      // Find the reservation's showtime.
      const groupLookup = await client.query(
        `SELECT showtime_id
       FROM bookings
       WHERE reservation_group_id = $1
       LIMIT 1`,
        [reservationGroupId],
      );

      if (groupLookup.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          error: "Reservation not found.",
        });
      }

      const actualShowtimeId = Number(groupLookup.rows[0].showtime_id);

      if (actualShowtimeId !== Number(showtimeId)) {
        throw new Error("Reservation does not belong to this showtime.");
      }

      // Lock the showtime to help prevent concurrent seat changes.
      const showtimeResult = await client.query(
        `SELECT id, screening_type
   FROM public.showtimes
   WHERE id = $1
   FOR UPDATE`,
        [actualShowtimeId],
      );

      if (showtimeResult.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          error: "Showtime not found.",
        });
      }

      // Lock all booking rows belonging to this reservation.
      const reservationResult = await client.query(
        `SELECT *
       FROM bookings
       WHERE reservation_group_id = $1
       ORDER BY id
       FOR UPDATE`,
        [reservationGroupId],
      );

      const reservationRows = reservationResult.rows;

      if (reservationRows.length === 0) {
        throw new Error("Reservation no longer exists.");
      }

      const firstBooking = reservationRows[0];

      // Verify that all rows are active reservations for this showtime.
      const validReservation = reservationRows.every(
        (booking) =>
          Number(booking.showtime_id) === actualShowtimeId &&
          booking.status === "reserved" &&
          booking.payment_id === null &&
          booking.expires_at &&
          new Date(booking.expires_at).getTime() > Date.now(),
      );

      if (!validReservation) {
        throw new Error(
          "This reservation is expired or has already been processed.",
        );
      }

      // The cashier must keep the original number of seats.
      if (requestedSeats.length !== reservationRows.length) {
        throw new Error(
          `This reservation contains ${reservationRows.length} seats. Please select the same number of seats.`,
        );
      }

      const reservationEmail = String(firstBooking.customer_email || "")
        .trim()
        .toLowerCase();

      if (!reservationEmail) {
        throw new Error(
          "The reservation does not have a customer email address.",
        );
      }

      if (
        customerEmail &&
        String(customerEmail).trim().toLowerCase() !== reservationEmail
      ) {
        throw new Error("Customer email does not match the reservation.");
      }

      // Make sure repeated group-level ticket information is consistent.
      const consistentRows = reservationRows.every(
        (booking) =>
          Number(booking.adult_count) === Number(firstBooking.adult_count) &&
          Number(booking.child_count) === Number(firstBooking.child_count) &&
          Number(booking.total_price) === Number(firstBooking.total_price),
      );

      if (!consistentRows) {
        throw new Error(
          "Reservation ticket counts or prices are inconsistent.",
        );
      }

      // Get auditorium capacity.
      const capacity = Number(
        await getShowtimeCapacity(client, actualShowtimeId),
      );

      if (!Number.isFinite(capacity) || capacity <= 0) {
        throw new Error("Could not verify auditorium capacity.");
      }

      // Get all other occupied seats, excluding this reservation.
      const occupiedResult = await client.query(
        `SELECT seat_number
       FROM bookings
       WHERE showtime_id = $1
         AND (
           status = 'confirmed'
           OR (status = 'reserved' AND expires_at > NOW())
         )
         AND reservation_group_id IS DISTINCT FROM $2`,
        [actualShowtimeId, reservationGroupId],
      );

      const occupiedSeats = occupiedResult.rows.map((row) =>
        Number(row.seat_number),
      );

      // Seat 11 is always reserved for staff.
      if (!occupiedSeats.includes(11)) {
        occupiedSeats.push(11);
      }

      // Validate the requested seat numbers against the auditorium layout.
      const invalidSeats = requestedSeats.filter(
        (seat) => seat > capacity + 11,
      );

      if (invalidSeats.length > 0) {
        throw new Error(`Invalid seat number(s): ${invalidSeats.join(", ")}.`);
      }

      // Check that no requested seat is already occupied.
      const unavailableSeats = requestedSeats.filter((seat) =>
        occupiedSeats.includes(seat),
      );

      if (unavailableSeats.length > 0) {
        throw new Error(
          `These seats are no longer available: ${unavailableSeats.join(", ")}.`,
        );
      }

      // Preserve the existing six-seat-per-email booking limit.
      const emailBookingCountResult = await client.query(
        `SELECT COUNT(*) AS count
       FROM bookings
       WHERE showtime_id = $1
         AND LOWER(customer_email) = LOWER($2)
         AND reservation_group_id IS DISTINCT FROM $3
         AND (
           status = 'confirmed'
           OR (status = 'reserved' AND expires_at > NOW())
         )`,
        [actualShowtimeId, reservationEmail, reservationGroupId],
      );

      const existingEmailBookingsCount = Number(
        emailBookingCountResult.rows[0].count,
      );

      if (existingEmailBookingsCount + requestedSeats.length > 6) {
        throw new Error(
          "This customer cannot have more than 6 seats for one showtime.",
        );
      }

      // Preserve the existing orphan-seat rule.
      if (hasOrphanSeatViolation(capacity, occupiedSeats, requestedSeats)) {
        throw new Error(
          "The selected seats would leave an isolated seat. Please choose different seats.",
        );
      }

      // The total price is repeated on each booking row.
      // Read it once; do not sum it across the group.
      const amount = Number(firstBooking.total_price);

      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Invalid reservation payment amount.");
      }

      // Move existing seats to unique temporary values to safely
      // support seat swaps under the unique seat index.
      await client.query(
        `UPDATE bookings
       SET seat_number = -1000000000 - id
       WHERE reservation_group_id = $1`,
        [reservationGroupId],
      );

      // Assign the new seats to the existing booking rows.
      const sortedSeats = [...requestedSeats].sort((a, b) => a - b);

      for (let index = 0; index < reservationRows.length; index++) {
        const booking = reservationRows[index];

        const updateResult = await client.query(
          `UPDATE bookings
         SET seat_number = $1
         WHERE id = $2
           AND reservation_group_id = $3
           AND status = 'reserved'`,
          [sortedSeats[index], booking.id, reservationGroupId],
        );

        if (updateResult.rowCount !== 1) {
          throw new Error("Could not update reservation seats.");
        }
      }

      // Create one manual payment record.
      const reference =
        typeof externalReference === "string"
          ? externalReference.trim() || null
          : null;

      const paymentResult = await client.query(
        `INSERT INTO payments (
         stripe_payment_intent_id,
         customer_email,
         amount,
         currency,
         status,
         payment_method,
         processed_by_user_id,
         external_reference
       )
       VALUES (NULL, $1, $2, 'eur', 'succeeded', $3, $4, $5)
       RETURNING *`,
        [
          reservationEmail,
          amount,
          normalizedPaymentMethod,
          req.session.userId,
          reference,
        ],
      );

      const payment = paymentResult.rows[0];

      // Confirm the existing booking rows.
      // No new booking rows are inserted.
      const confirmationResult = await client.query(
        `UPDATE bookings
       SET status = 'confirmed',
           payment_id = $1,
           expires_at = NULL
       WHERE reservation_group_id = $2
         AND status = 'reserved'
       RETURNING *`,
        [payment.id, reservationGroupId],
      );

      if (confirmationResult.rowCount !== reservationRows.length) {
        throw new Error("Could not confirm all reservation seats.");
      }

      // Award loyalty tickets only to registered customers
      // paying for public screenings.
      const userId = firstBooking.user_id;

      const isEligibleForLoyalty =
        userId !== null &&
        userId !== undefined &&
        showtimeResult.rows[0].screening_type === "public" &&
        reservationRows.every(
          (booking) => String(booking.user_id) === String(userId),
        );

      if (isEligibleForLoyalty) {
        const ticketCount = confirmationResult.rows.length;

        const loyaltyResult = await client.query(
          `UPDATE public.users
   SET
     loyalty_rewards_available =
       loyalty_rewards_available +
       FLOOR((loyalty_ticket_count + $2)::numeric / 10)::int,
     loyalty_ticket_count =
       MOD(loyalty_ticket_count + $2, 10)
   WHERE id = $1`,
          [userId, ticketCount],
        );

        if (loyaltyResult.rowCount !== 1) {
          throw new Error("Could not update customer loyalty points.");
        }
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return res.status(200).json({
        success: true,
        message: "Reservation payment completed successfully.",
        reservationGroupId,
        customerEmail: reservationEmail,
        payment,
        bookings: confirmationResult.rows,
        totalAmount: amount,
        currency: "eur",
      });
    } catch (error) {
      if (transactionStarted) {
        await client.query("ROLLBACK");
      }

      console.error("Cashier reservation payment error:", error);

      return res.status(400).json({
        error: error.message || "Failed to complete reservation payment.",
      });
    } finally {
      client.release();
    }
  });

  return router;
};
