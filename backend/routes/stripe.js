// routes/stripe.js
const express = require("express");
const router = express.Router();
const stripe = require("stripe")(process.env.STRIPE_KEY);

module.exports = (pool) => {
  // Endpoint to create a Stripe Checkout Session
  router.post("/create-checkout-session", async (req, res) => {
    try {
      const { movieTitle, price, customerEmail, seatNumber, showtimeId } =
        req.body;

      // Convert price to cents (Stripe expects amounts in the smallest currency unit, e.g., cents for Euros)
      const unitAmount = Math.round(Number(price) * 100);

      // Use environment variable for client URL (or fallback to localhost)
      const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        customer_email: customerEmail,
        line_items: [
          {
            price_data: {
              currency: "eur",
              product_data: {
                name: `Movie Ticket: ${movieTitle}`,
                description: `Seat Number: ${seatNumber} (Showtime ID: ${showtimeId})`,
              },
              unit_amount: unitAmount,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        // 🌟 Attach metadata so Stripe remembers what was booked!
        metadata: {
          showtimeId: String(showtimeId),
          seatNumber: String(seatNumber),
        },
        success_url: `${clientUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/cancel`,
      });

      res.status(200).json({ url: session.url, sessionId: session.id });
    } catch (err) {
      console.error("Stripe error:", err);
      res
        .status(500)
        .json({ error: err.message || "Failed to create checkout session" });
    }
  });

  return router;
};
