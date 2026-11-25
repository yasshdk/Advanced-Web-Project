const express = require("express");

function cashierRouter(pool) {
  const router = express.Router();

  // --- CASHIER OR ADMIN MIDDLEWARE ---
  const requireCashier = (req, res, next) => {
    // Check authentication first
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please log in.",
      });
    }

    // Check authorization
    if (!["cashier", "admin"].includes(req.session.role)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Cashier or Admin access required.",
      });
    }

    next();
  };

  // Apply protection to all cashier routes.
  router.use(requireCashier);

  // --- CASHIER DASHBOARD ROUTE ---

  /**
   * @swagger
   * /api/cashier/dashboard:
   *   get:
   *     tags:
   *       - Cashier
   *     summary: Get cashier dashboard
   *     description: >
   *       Retrieves cashier dashboard information.
   *       Access is restricted to authenticated cashiers and admins.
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
   *                   example: Cashier dashboard retrieved successfully.
   *                 user:
   *                   type: object
   *                   properties:
   *                     id:
   *                       type: integer
   *                     email:
   *                       type: string
   *                     role:
   *                       type: string
   *       401:
   *         description: Authentication required.
   *       403:
   *         description: Cashier or admin role required.
   *       500:
   *         description: Server error fetching cashier data.
   */

  router.get("/dashboard", async (req, res) => {
    try {
      return res.status(200).json({
        success: true,
        message: "Cashier dashboard retrieved successfully.",
        user: {
          id: req.session.userId,
          email: req.session.email,
          role: req.session.role,
        },
        stats: {
          todaySales: 0,
          ticketsSold: 0,
          upcomingShowtimes: 0,
          availableSeats: 0,
        },
      });
    } catch (err) {
      console.error("Cashier dashboard error:", err);

      return res.status(500).json({
        success: false,
        message: "Server error fetching cashier dashboard.",
      });
    }
  });

  return router;
}

module.exports = cashierRouter;
