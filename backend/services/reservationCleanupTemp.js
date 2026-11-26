/**
 * TODO: Automatically release expired unpaid reservations.
 *
 * This service runs inside the existing Node.js backend.
 * It uses the existing PostgreSQL connection pool.
 *
 * No cron package or additional database table is required.
 */

/**
 * Start the automatic reservation cleanup task.
 *
 * @param {Pool} pool - The existing PostgreSQL connection pool.
 * @param {number} intervalMs - How often to check for expired reservations.
 * @returns {Function} - A function that stops the scheduled task.
 */
function startReservationCleanup(pool, intervalMs = 60 * 1000) {
  // TODO: Prevent two cleanup queries from running simultaneously.
  let isRunning = false;

  /**
   * Find and delete expired unpaid reservations.
   *
   * IMPORTANT:
   * - Only reserved bookings are deleted.
   * - Bookings linked to a payment are not deleted.
   * - Confirmed bookings are never deleted.
   * - expires_at determines when the reservation expires.
   */
  async function cleanupExpiredReservations() {
    // Skip this run if the previous cleanup query is still running.
    if (isRunning) {
      return;
    }

    isRunning = true;

    try {
      // Delete only temporary reservations whose expiration time has passed.
      const result = await pool.query(`
        DELETE FROM public.bookings
        WHERE status = 'reserved'
          AND payment_id IS NULL
          AND expires_at IS NOT NULL
          AND expires_at <= NOW()
      `);

      // Log how many reservations were automatically released.
      if (result.rowCount > 0) {
        console.log(
          `[Reservation Cleanup] Released ${result.rowCount} expired seat reservation(s).`,
        );
      }
    } catch (error) {
      // Log errors without crashing the backend server.
      console.error(
        "[Reservation Cleanup] Failed to release expired reservations:",
        error.message,
      );
    } finally {
      // Allow the next scheduled cleanup to run.
      isRunning = false;
    }
  }

  // TODO: Run once immediately when the backend starts.
  cleanupExpiredReservations();

  // Check for expired reservations every 60 seconds by default.
  const timer = setInterval(cleanupExpiredReservations, intervalMs);

  // Allow Node.js to exit normally if this timer is the only active handle.
  timer.unref();

  console.log("[Reservation Cleanup] Automatic cleanup started.");

  // Return a function so tests or shutdown handling can stop the timer.
  return function stopReservationCleanup() {
    clearInterval(timer);
    console.log("[Reservation Cleanup] Automatic cleanup stopped.");
  };
}

module.exports = {
  startReservationCleanup,
};
