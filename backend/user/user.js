// backend/routes/user.js
const express = require("express");

function userRouter(pool) {
  const router = express.Router();

  // --- GENERAL AUTHENTICATION MIDDLEWARE ---
  const requireAuth = (req, res, next) => {
    if (req.session && req.session.userId) {
      return next();
    }
    return res
      .status(401)
      .json({ message: "Unauthorized: Please log in to continue" });
  };

  // --- GET USER BOOKINGS ROUTE ---
  router.get("/bookings", requireAuth, async (req, res) => {
    try {
      // Example query to fetch bookings for the logged-in user
      const bookingsResult = await pool.query(
        "SELECT * FROM bookings WHERE user_id = $1 ORDER BY created_at DESC",
        [req.session.userId],
      );

      res.json({
        success: true,
        bookings: bookingsResult.rows,
      });
    } catch (err) {
      console.error("User bookings route error:", err);
      res.status(500).json({ message: "Server error fetching user bookings" });
    }
  });

  return router;
}

module.exports = userRouter;
