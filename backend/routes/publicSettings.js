const express = require("express");

// --------------------------------------------------
// PUBLIC CINEMA SETTINGS
// --------------------------------------------------

module.exports = (pool) => {
  const router = express.Router();

  /**
   * @swagger
   * tags:
   *   - name: Public Settings
   *     description: Public cinema configuration
   */

  /**
   * @swagger
   * /api/public-settings:
   *   get:
   *     operationId: getPublicCinemaSettings
   *     summary: Get public cinema settings
   *     description: Returns public settings used by the cinema website.
   *     tags:
   *       - Public Settings
   *     responses:
   *       200:
   *         description: Settings retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 christmasMode:
   *                   type: boolean
   *                   example: true
   *       404:
   *         description: Business settings not found.
   *       500:
   *         description: Failed to retrieve public settings.
   */

  router.get("/", async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT christmas_mode
         FROM public.business_rules
         WHERE id = 1`,
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Business settings not found.",
        });
      }

      return res.json({
        success: true,
        christmasMode: result.rows[0].christmas_mode,
      });
    } catch (error) {
      console.error("Public settings error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to retrieve public settings.",
      });
    }
  });

  return router;
};
