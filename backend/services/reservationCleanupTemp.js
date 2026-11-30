const Stripe = require("stripe");

const { deleteExpiredStripeReservations } = require("../models/bookingModel");

const stripe = Stripe(process.env.STRIPE_KEY);

/**
 * Start the automatic reservation cleanup task.
 *
 * @param {Pool} pool - Existing PostgreSQL connection pool.
 * @param {number} intervalMs - How often to check for expired reservations.
 * @returns {Function} - Stops the scheduled task.
 */
function startReservationCleanup(pool, intervalMs = 60 * 1000) {
  let isRunning = false;

  async function cleanupExpiredReservations() {
    if (isRunning) {
      return;
    }

    isRunning = true;

    try {
      // --------------------------------------------------
      // 1. Release expired temporary holds without Stripe.
      // --------------------------------------------------

      const holdsResult = await pool.query(`
        DELETE FROM public.bookings
        WHERE status = 'reserved'
          AND payment_id IS NULL
          AND expires_at IS NOT NULL
          AND expires_at <= NOW()
          AND stripe_checkout_session_id IS NULL
      `);

      if (holdsResult.rowCount > 0) {
        console.log(
          `[Reservation Cleanup] Released ${holdsResult.rowCount} expired temporary hold(s).`,
        );
      }

      // --------------------------------------------------
      // 2. Find expired reservations linked to Stripe.
      // --------------------------------------------------

      const groupsResult = await pool.query(`
        SELECT DISTINCT
          reservation_group_id,
          stripe_checkout_session_id
        FROM public.bookings
        WHERE status = 'reserved'
          AND payment_id IS NULL
          AND expires_at IS NOT NULL
          AND expires_at <= NOW()
          AND stripe_checkout_session_id IS NOT NULL
          AND reservation_group_id IS NOT NULL
      `);

      // --------------------------------------------------
      // 3. Check each Stripe Checkout Session.
      // --------------------------------------------------

      for (const group of groupsResult.rows) {
        const {
          reservation_group_id: groupId,
          stripe_checkout_session_id: sessionId,
        } = group;

        try {
          // First attempt to expire the Checkout Session.
          try {
            await stripe.checkout.sessions.expire(sessionId);
          } catch (expireError) {
            // The session may already be expired or completed.
            // Retrieve its actual status below.
            console.log(
              `[Reservation Cleanup] Could not expire session ${sessionId}: ${expireError.message}`,
            );
          }

          // Retrieve the latest Stripe status.
          const session = await stripe.checkout.sessions.retrieve(sessionId);

          // Never release seats if payment succeeded.
          if (session.payment_status === "paid") {
            console.log(
              `[Reservation Cleanup] Group ${groupId} has been paid. Seats retained.`,
            );
            continue;
          }

          // Do not release seats unless Stripe confirms expiration.
          if (session.status !== "expired") {
            console.log(
              `[Reservation Cleanup] Group ${groupId} is not confirmed expired. Seats retained. Status: ${session.status}`,
            );
            continue;
          }

          // ------------------------------------------------
          // 4. Release confirmed-expired unpaid reservations.
          // ------------------------------------------------

          const deletedReservations = await deleteExpiredStripeReservations(
            pool,
            groupId,
            sessionId,
          );

          if (deletedReservations.length > 0) {
            console.log(
              `[Reservation Cleanup] Released ${deletedReservations.length} expired seat(s) from group ${groupId}.`,
            );
          }
        } catch (error) {
          // If Stripe cannot be checked, keep the reservations.
          console.error(
            `[Reservation Cleanup] Could not safely process group ${groupId}:`,
            error.message,
          );
        }
      }
    } catch (error) {
      console.error("[Reservation Cleanup] Cleanup failed:", error.message);
    } finally {
      isRunning = false;
    }
  }

  // Run once immediately when the backend starts.
  cleanupExpiredReservations();

  // Run again every 60 seconds.
  const timer = setInterval(cleanupExpiredReservations, intervalMs);

  timer.unref();

  console.log("[Reservation Cleanup] Automatic cleanup started.");

  return function stopReservationCleanup() {
    clearInterval(timer);

    console.log("[Reservation Cleanup] Automatic cleanup stopped.");
  };
}

module.exports = {
  startReservationCleanup,
};
