const express = require("express");
const Stripe = require("stripe");

const stripe = Stripe(process.env.STRIPE_KEY);

const { createPaymentRecord } = require("../models/stripeModel");

const {
  confirmReservationsByGroup,
  deleteReservationsByGroup,
} = require("../models/bookingModel");

const { sendBookingConfirmationEmail } = require("../services/emailService");

module.exports = (pool) => {
  const router = express.Router();

  /**
   * Parse and validate seat numbers stored in Stripe Checkout metadata.
   */
  function parseSeatNumbers(metadata) {
    try {
      const parsed = JSON.parse(metadata?.seatNumbers || "[]");
      const seats = Array.isArray(parsed) ? parsed : [parsed];

      if (
        seats.length === 0 ||
        seats.length > 6 ||
        !seats.every(
          (seat) => Number.isInteger(Number(seat)) && Number(seat) > 0,
        )
      ) {
        return [];
      }

      const normalizedSeats = seats.map(Number);

      if (new Set(normalizedSeats).size !== normalizedSeats.length) {
        return [];
      }

      return normalizedSeats;
    } catch {
      return [];
    }
  }

  /**
   * Confirm temporary reservations after Stripe confirms payment.
   *
   * Updates existing reservation rows instead of creating new bookings.
   * Verifies that Stripe metadata matches the saved reservation group.
   */
  async function handleSuccessfulPayment(eventSession) {
    // Retrieve the latest Checkout Session directly from Stripe.
    const session = await stripe.checkout.sessions.retrieve(eventSession.id);

    if (session.mode !== "payment") {
      throw new Error(
        `Checkout Session ${session.id} is not a payment session.`,
      );
    }

    // Never confirm unless Stripe currently reports successful payment.
    if (session.payment_status !== "paid") {
      console.log(
        `Session ${session.id} is not paid. Waiting for payment confirmation.`,
      );
      return;
    }

    const metadata = session.metadata || {};
    const reservationGroupId = metadata.reservationGroupId;
    const showtimeId = metadata.showtimeId;
    const seatNumbers = parseSeatNumbers(metadata);

    if (!reservationGroupId || !showtimeId || seatNumbers.length === 0) {
      throw new Error(
        `Missing or invalid reservation metadata for Checkout Session ${session.id}.`,
      );
    }

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;

    if (!paymentIntentId) {
      throw new Error(
        `Missing PaymentIntent ID for Checkout Session ${session.id}.`,
      );
    }

    const customerEmail =
      session.customer_details?.email ||
      session.customer_email ||
      "user@riocinema.fi";

    const amount = Number(session.amount_total || 0) / 100;
    const currency = session.currency || "eur";

    const client = await pool.connect();

    let confirmedBookings = [];
    let paymentId;

    try {
      await client.query("BEGIN");

      // Lock the reservation group to coordinate with browser confirmation.
      const groupResult = await client.query(
        `
        SELECT
          id,
          showtime_id,
          seat_number,
          status,
          payment_id
        FROM public.bookings
        WHERE reservation_group_id = $1
        ORDER BY seat_number
        FOR UPDATE
        `,
        [reservationGroupId],
      );

      const groupRows = groupResult.rows;

      if (groupRows.length === 0) {
        throw new Error(
          `No reservations found for group ${reservationGroupId}. Payment requires review.`,
        );
      }

      // Verify the database reservation group belongs to the same
      // showtime and contains exactly the seats in Stripe metadata.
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
        throw new Error(
          `Stripe metadata does not match reservation group ${reservationGroupId}.`,
        );
      }

      // Create or retrieve the payment record.
      const payment = await createPaymentRecord(client, {
        stripePaymentIntentId: paymentIntentId,
        customerEmail,
        amount,
        currency,
        status: "succeeded",
      });

      paymentId = payment.id;

      const allAlreadyConfirmed = groupRows.every(
        (row) =>
          row.status === "confirmed" &&
          Number(row.payment_id) === Number(payment.id),
      );

      if (allAlreadyConfirmed) {
        // Another request already confirmed this group for this payment.
        confirmedBookings = [];
      } else {
        const allStillReserved = groupRows.every(
          (row) => row.status === "reserved",
        );

        if (!allStillReserved) {
          throw new Error(
            `Reservation group ${reservationGroupId} is not in a valid state for confirmation.`,
          );
        }

        // Confirm existing reservation rows. Do not insert new bookings.
        confirmedBookings = await confirmReservationsByGroup(
          client,
          reservationGroupId,
          payment.id,
        );

        if (confirmedBookings.length !== groupRows.length) {
          throw new Error(
            `Not all reservations in group ${reservationGroupId} could be confirmed.`,
          );
        }
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    // Only send an email when this request actually confirmed
    // the temporary reservation rows.
    if (confirmedBookings.length > 0) {
      try {
        await sendBookingConfirmationEmail(customerEmail, {
          showtime_id: showtimeId,
          seat_numbers: seatNumbers,
          id: paymentId,
        });
      } catch (emailError) {
        // Email failure must not undo a successful payment.
        console.error(
          "Booking was confirmed, but confirmation email failed:",
          emailError,
        );
      }
    }

    console.log(
      `Payment ${paymentIntentId} processed. Reservation group ${reservationGroupId} confirmed.`,
    );
  }

  /**
   * Release temporary reservations when Checkout expires or
   * an asynchronous payment fails.
   *
   * Retrieves the latest session from Stripe before deleting anything.
   * Only reserved rows belonging to this reservation group are deleted.
   */
  async function handleUnsuccessfulPayment(eventSession) {
    const session = await stripe.checkout.sessions.retrieve(eventSession.id);

    const reservationGroupId = session.metadata?.reservationGroupId;

    if (!reservationGroupId) {
      console.warn(
        `Missing reservationGroupId for Checkout Session ${session.id}.`,
      );
      return;
    }

    // Protect against releasing seats if payment has succeeded.
    if (session.payment_status === "paid") {
      console.log(
        `Session ${session.id} is paid. Reservations will not be released.`,
      );
      return;
    }

    // Delete only temporary reservations belonging to this group.
    const deletedReservations = await deleteReservationsByGroup(
      pool,
      reservationGroupId,
    );

    console.log(
      `Released ${deletedReservations.length} reservation(s) from group ${reservationGroupId}.`,
    );
  }

  /**
   * @swagger
   * /api/stripe/webhook:
   *   post:
   *     summary: Handle Stripe webhook events
   *     description: >
   *       Verifies Stripe webhook signatures, confirms existing temporary
   *       reservations after successful payment, sends booking confirmation
   *       emails, and releases matching temporary reservations when Checkout
   *       expires or an asynchronous payment fails. Requires the original
   *       raw request body.
   *     tags:
   *       - Stripe
   *     parameters:
   *       - in: header
   *         name: stripe-signature
   *         required: true
   *         schema:
   *           type: string
   *         description: Stripe webhook signature used for verification.
   *     requestBody:
   *       required: true
   *       description: Raw Stripe webhook event payload.
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             description: Stripe event object.
   *     responses:
   *       200:
   *         description: Webhook event received and processed successfully.
   *       400:
   *         description: Invalid request body or Stripe signature.
   *       500:
   *         description: Webhook configuration or processing error.
   */
  router.post("/", async (req, res) => {
    const signature = req.headers["stripe-signature"];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error("STRIPE_WEBHOOK_SECRET is not configured.");
      return res.status(500).send("Webhook secret is not configured.");
    }

    // Stripe signature verification requires the original raw body.
    if (!signature || !Buffer.isBuffer(req.body)) {
      return res.status(400).send("Invalid webhook request body.");
    }

    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        signature,
        webhookSecret,
      );
    } catch (error) {
      console.error(
        "Stripe webhook signature verification failed:",
        error.message,
      );

      return res.status(400).send(`Webhook Error: ${error.message}`);
    }

    try {
      const session = event.data.object;

      switch (event.type) {
        case "checkout.session.completed":
          await handleSuccessfulPayment(session);
          break;

        case "checkout.session.async_payment_succeeded":
          await handleSuccessfulPayment(session);
          break;

        case "checkout.session.expired":
          await handleUnsuccessfulPayment(session);
          break;

        case "checkout.session.async_payment_failed":
          await handleUnsuccessfulPayment(session);
          break;

        default:
          console.log(`Unhandled Stripe event: ${event.type}`);
      }

      return res.status(200).json({
        received: true,
      });
    } catch (error) {
      console.error(`Error processing Stripe event ${event.type}:`, error);

      // Return 500 so Stripe can retry failed processing.
      return res.status(500).json({
        error: "Webhook processing failed.",
      });
    }
  });

  return router;
};
