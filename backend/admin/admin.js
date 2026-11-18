const express = require("express");

function adminRouter(pool) {
  const router = express.Router();

  // --------------------------------------------------
  // ADMIN-ONLY MIDDLEWARE
  // --------------------------------------------------

  const requireAdmin = (req, res, next) => {
    if (req.session && req.session.userId && req.session.role === "admin") {
      return next();
    }

    return res
      .status(403)
      .json({ message: "Forbidden: Admin access required" });
  };

  // --------------------------------------------------
  // ADMIN DASHBOARD STATS
  // --------------------------------------------------

  /**
   * @swagger
   * /api/admin/dashboard:
   *   get:
   *     summary: Get admin dashboard statistics
   *     description: Retrieves dashboard statistics for authenticated administrators.
   *     tags:
   *       - Admin
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: Admin dashboard statistics retrieved successfully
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
   *                   example: Welcome to the secure admin dashboard!
   *                 stats:
   *                   type: object
   *                   properties:
   *                     totalUsers:
   *                       type: integer
   *                       example: 150
   *                     activeAdmin:
   *                       type: string
   *                       example: admin@example.com
   *       403:
   *         description: Forbidden - Admin access required
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: "Forbidden: Admin access required"
   *       500:
   *         description: Server error fetching admin data
   */
  router.get("/dashboard", requireAdmin, async (req, res) => {
    try {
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

      res.status(500).json({
        message: "Server error fetching admin data",
      });
    }
  });

  return router;
}

module.exports = adminRouter;
