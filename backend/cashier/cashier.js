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

  /**
   * @swagger
   * /api/cashier/dashboard:
   *   get:
   *     tags:
   *       - Cashier
   *     summary: Get cashier dashboard
   *     description: >
   *       Retrieves the cashier dashboard. Access is restricted to
   *       authenticated users with the cashier or admin role.
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: Cashier dashboard retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 message:
   *                   type: string
   *                   example: This is cashier dashboard
   *
   *       403:
   *         description: Access forbidden. Cashier or admin role required.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: "Forbidden: Cashier or Admin access required"
   *
   *       500:
   *         description: Server error fetching cashier data.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: Server error fetching cashier data
   */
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
