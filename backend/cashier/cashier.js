const express = require("express");

function cashierRouter(pool) {
  const router = express.Router();

  // --- CASHIER OR ADMIN MIDDLEWARE ---
  const requireCashier = (req, res, next) => {
    if (
      req.session &&
      req.session.userId &&
      (req.session.role === "cashier" || req.session.role === "admin")
    ) {
      return next();
    }
    return res
      .status(403)
      .json({ message: "Forbidden: Cashier or Admin access required" });
  };

  // --- CASHIER DASHBOARD ROUTE ---
  router.get("/dashboard", requireCashier, async (req, res) => {
    try {
      res.json({
        success: true,
        message: "This is cashier dashboard",
      });
    } catch (err) {
      console.error("Cashier route error:", err);
      res.status(500).json({ message: "Server error fetching cashier data" });
    }
  });

  return router;
}

module.exports = cashierRouter;
