const express = require("express");
const Stripe = require("stripe");

const stripe = Stripe(process.env.STRIPE_KEY);

const { createPaymentRecord } = require("../models/stripeModel");

const {
  confirmReservationsByGroup,
  deleteExpiredStripeReservations,
  deleteFailedStripeReservations,
} = require("../models/bookingModel");
const { getLoyaltyRewardCount } = require("../services/BookingRules");

const { sendBookingConfirmationEmail } = require("../services/emailService");
const { logPaymentEvent } = require("../services/paymentsEvents");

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
    const session = await stripe.checkout.sessions.retrieve(eventSession.id);

    if (session.mode !== "payment" || session.payment_status !== "paid") {
      console.log("Checkout Session is not paid. Skipping.");
      return;
    }

    const reservationGroupId = session.metadata?.reservationGroupId;
    const showtimeId = Number(session.metadata?.showtimeId);
    const seatNumbers = parseSeatNumbers(session.metadata);

    if (
      !reservationGroupId ||
      !Number.isInteger(showtimeId) ||
      !seatNumbers ||
      seatNumbers.length === 0
    ) {
      throw new Error("Invalid reservation metadata in Checkout Session.");
    }

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;

    if (!paymentIntentId) {
      throw new Error("Checkout Session has no PaymentIntent ID.");
    }

    const customerEmail =
      session.customer_details?.email ||
      session.customer_email ||
      "user@riocinema.fi";

    const amount = session.amount_total / 100;
    const currency = session.currency || "eur";
    await logPaymentEvent({
      stripeEventId: eventSession._stripeEventId,
      bookingId: session.metadata?.reservationGroupId,
      customerEmail,
      amount,
      currency,
      paymentStatus: "Paid",
      transactionId: paymentIntentId,
      details: `Checkout Session: ${session.id}`,
    });

    const client = await pool.connect();

    let confirmedReservations = [];

    try {
      await client.query("BEGIN");
      const reservationResult = await client.query(
        `SELECT
     b.id,
     b.showtime_id,
     b.seat_number,
     b.status,
     b.payment_id,
     b.stripe_checkout_session_id,
     b.user_id,
     b.expires_at,
     s.screening_type
   FROM public.bookings b
   JOIN public.showtimes s ON s.id = b.showtime_id
   WHERE b.reservation_group_id = $1
   FOR UPDATE OF b`,
        [reservationGroupId],
      );

      const reservations = reservationResult.rows;

      if (reservations.length !== seatNumbers.length) {
        throw new Error(
          "Reservation count does not match Checkout Session metadata.",
        );
      }

      const allMatchShowtime = reservations.every(
        (reservation) => Number(reservation.showtime_id) === showtimeId,
      );

      if (!allMatchShowtime) {
        throw new Error(
          "Reservation showtime does not match Checkout Session.",
        );
      }

      const reservedSeats = reservations
        .map((reservation) => Number(reservation.seat_number))
        .sort((a, b) => a - b);

      const expectedSeats = [...seatNumbers].sort((a, b) => a - b);

      if (JSON.stringify(reservedSeats) !== JSON.stringify(expectedSeats)) {
        throw new Error(
          "Reserved seats do not match Checkout Session metadata.",
        );
      }

      // Verify that every reservation belongs to this exact Stripe session.
      const allMatchCheckoutSession = reservations.every(
        (reservation) => reservation.stripe_checkout_session_id === session.id,
      );

      if (!allMatchCheckoutSession) {
        throw new Error(
          "Checkout Session ID does not match the stored reservations.",
        );
      }

      const payment = await createPaymentRecord(client, {
        stripePaymentIntentId: paymentIntentId,
        customerEmail,
        amount,
        currency,
        status: "succeeded",
      });

      const allAlreadyConfirmed = reservations.every(
        (reservation) =>
          reservation.status === "confirmed" &&
          Number(reservation.payment_id) === Number(payment.id),
      );

      if (allAlreadyConfirmed) {
        await client.query("COMMIT");

        await logPaymentEvent({
          stripeEventId: eventSession._stripeEventId,
          bookingId: reservationGroupId,
          customerEmail,
          amount,
          currency,
          paymentStatus: "Paid",
          transactionId: paymentIntentId,
          details: `Checkout Session: ${session.id}`,
        });

        return;
      }

      const hasExpiredReservation = reservations.some(
        (reservation) =>
          reservation.expires_at === null ||
          new Date(reservation.expires_at).getTime() <= Date.now(),
      );

      if (hasExpiredReservation) {
        throw new Error(
          `Reservation group ${reservationGroupId} has expired. Cannot confirm booking.`,
        );
      }

      const allReserved = reservations.every(
        (reservation) => reservation.status === "reserved",
      );

      if (!allReserved) {
        throw new Error(
          "Reservations are not all in a valid state for confirmation.",
        );
      }

      confirmedReservations = await confirmReservationsByGroup(
        client,
        reservationGroupId,
        payment.id,
      );

      if (confirmedReservations.length !== reservations.length) {
        throw new Error("Not all reservations could be confirmed.");
      }

      // Award loyalty tickets only for registered users
      // booking public screenings.
      const userId = reservations[0]?.user_id;

      const isEligibleForLoyalty =
        userId !== null &&
        userId !== undefined &&
        reservations.every(
          (reservation) =>
            String(reservation.user_id) === String(userId) &&
            reservation.screening_type === "public",
        );

      if (isEligibleForLoyalty) {
        const ticketCount = confirmedReservations.length;

        // Retrieve the number of tickets required to earn one loyalty reward.
        const loyaltyRewardCount = await getLoyaltyRewardCount(client);

        const loyaltyResult = await client.query(
          `UPDATE public.users
     SET
       loyalty_rewards_available =
         loyalty_rewards_available +
         FLOOR((loyalty_ticket_count + $2)::numeric / $3)::int,
       loyalty_ticket_count =
         MOD(loyalty_ticket_count + $2, $3)
     WHERE id = $1`,
          [userId, ticketCount, loyaltyRewardCount],
        );

        if (loyaltyResult.rowCount !== 1) {
          throw new Error("Could not update customer loyalty points.");
        }
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    try {
      await sendBookingConfirmationEmail(customerEmail, confirmedReservations);
    } catch (emailError) {
      console.error("Failed to send booking confirmation email:", emailError);
    }
  }

  /**
   * Release temporary reservations when Checkout expires or
   * an asynchronous payment fails.
   *
   * Retrieves the latest session from Stripe before deleting anything.
   * Only reserved rows belonging to this reservation group are deleted.
   */
  async function handleUnsuccessfulPayment(eventSession, eventType) {
    const session = await stripe.checkout.sessions.retrieve(eventSession.id);

    if (session.payment_status === "paid") {
      console.log(
        `Checkout Session ${session.id} is paid. Reservations will be kept.`,
      );
      return;
    }

    const reservationGroupId = session.metadata?.reservationGroupId;
    const customerEmail =
      session.customer_details?.email || session.customer_email || "";

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;

    const amount = (session.amount_total || 0) / 100;
    const currency = session.currency || "eur";

    if (!reservationGroupId) {
      console.warn(
        `Checkout Session ${session.id} has no reservation group ID.`,
      );
      return;
    }

    let deletedReservations = [];

    if (eventType === "checkout.session.expired") {
      await logPaymentEvent({
        stripeEventId: eventSession._stripeEventId,
        bookingId: reservationGroupId,
        customerEmail,
        amount,
        currency,
        paymentStatus: "Expired",
        transactionId: paymentIntentId || "",
        details: `Checkout Session: ${session.id}`,
      });

      if (session.status !== "expired") {
        console.log(
          `Checkout Session ${session.id} is not confirmed expired. Reservations will be kept.`,
        );
        return;
      }

      deletedReservations = await deleteExpiredStripeReservations(
        pool,
        reservationGroupId,
        session.id,
      );
    } else if (eventType === "checkout.session.async_payment_failed") {
      await logPaymentEvent({
        stripeEventId: eventSession._stripeEventId,
        bookingId: reservationGroupId,
        customerEmail,
        amount,
        currency,
        paymentStatus: "Failed",
        transactionId: paymentIntentId || "",
        failureReason: "Stripe asynchronous payment failed",
        details: `Checkout Session: ${session.id}`,
      });
      deletedReservations = await deleteFailedStripeReservations(
        pool,
        reservationGroupId,
        session.id,
      );
    }

    console.log(
      `Released ${deletedReservations.length} reservations for Checkout Session ${session.id}.`,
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
          await handleSuccessfulPayment({
            ...session,
            _stripeEventId: event.id,
          });
          break;

        case "checkout.session.async_payment_succeeded":
          await handleSuccessfulPayment({
            ...session,
            _stripeEventId: event.id,
          });
          break;

        case "checkout.session.expired":
        case "checkout.session.async_payment_failed":
          await handleUnsuccessfulPayment(
            {
              ...session,
              _stripeEventId: event.id,
            },
            event.type,
          );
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
