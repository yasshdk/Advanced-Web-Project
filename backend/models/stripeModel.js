// models/stripeModel.js

/**
 * Inserts a new payment record or updates its status if it already exists.
 * @param {Object} pool - The PostgreSQL database connection pool.
 * @param {Object} paymentData - Object containing payment details.
 * @returns {Promise<Object>} The database row containing the payment ID.
 */
async function createPaymentRecord(
  pool,
  { stripePaymentIntentId, customerEmail, amount, currency, status },
) {
  // Execute an SQL query to insert the payment record into the database table
  const result = await pool.query(
    `INSERT INTO public.payments (stripe_payment_intent_id, customer_email, amount, currency, status)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (stripe_payment_intent_id) 
     DO UPDATE SET status = EXCLUDED.status
     RETURNING id`,
    [
      stripePaymentIntentId,
      customerEmail,
      amount,
      currency || "eur",
      status || "succeeded",
    ],
  );

  // Return the newly created or updated database row containing the payment record id
  return result.rows[0];
}

/**
 * Updates the status of an existing payment record using its Stripe payment intent ID.
 * @param {Object} pool - The PostgreSQL database connection pool.
 * @param {string} stripePaymentIntentId - The unique Stripe payment intent string.
 * @param {string} status - The new status string (e.g., 'refunded', 'succeeded').
 */
async function updatePaymentStatus(pool, stripePaymentIntentId, status) {
  // Execute an SQL query to update the status column for the matching payment intent
  await pool.query(
    `UPDATE public.payments SET status = $1 WHERE stripe_payment_intent_id = $2`,
    [status, stripePaymentIntentId],
  );
}

// Export the model functions so they can be imported inside your route files
module.exports = {
  createPaymentRecord,
  updatePaymentStatus,
};
