// routes/stripe.js
const express = require("express");
const router = express.Router();
// Uncomment when you install stripe package: const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

module.exports = (pool) => {
  // Endpoint to create a payment intent
  router.post("/create-payment-intent", async (req, res) => {
    try {
      const { amount, customerEmail } = req.body;

      // TODO: Replace with real Stripe logic once package is configured
      /*
      const paymentIntent = await stripe.paymentIntents.create({
        amount: amount, // in cents (e.g. 3000 for €30.00)
        currency: 'eur',
        metadata: { customerEmail }
      });
      */

      // Mock response for structure testing right now
      res.json({
        clientSecret: "pi_mock_secret_12345",
        message: "Stripe route ready to process payment intents",
      });
    } catch (err) {
      console.error("Stripe error:", err);
      res.status(500).json({ error: "Failed to create payment intent" });
    }
  });

  return router;
};
