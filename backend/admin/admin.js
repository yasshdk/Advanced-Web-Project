// backend/routes/admin.js
const express = require("express");

function adminRouter(pool) {
  const router = express.Router();

  // --- ADMIN-ONLY MIDDLEWARE ---
  const requireAdmin = (req, res, next) => {
    if (req.session && req.session.userId && req.session.role === "admin") {
      return next();
    }
    return res
      .status(403)
      .json({ message: "Forbidden: Admin access required" });
  };

  // --- ADMIN DASHBOARD STATS ROUTE ---
  router.get("/dashboard", requireAdmin, async (req, res) => {
    try {
      // Example: Query users or theater stats securely
      const userCountResult = await pool.query("SELECT COUNT(*) FROM users");

      res.json({
        success: true,
        message: "Welcome to the secure admin dashboard!",
        stats: {
          totalUsers: userCountResult.rows[0].count,
          activeAdmin: req.session.email,
        },
      });
    } catch (err) {
      console.error("Admin route error:", err);
      res.status(500).json({ message: "Server error fetching admin data" });
    }
  });

  return router;
}

module.exports = adminRouter;
