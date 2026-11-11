const express = require("express");

module.exports = function (pool) {
  const router = express.Router();

  // GET /api/auditoriums - Fetch all theaters/auditoriums for the header dropdown

  /**
   * @openapi
   * /api/auditoriums:
   *   get:
   *     summary: Get all auditoriums
   *     description: Retrieves a list of all theaters and auditoriums ordered alphabetically by name for selectors and navigation dropdowns.
   *     tags:
   *       - Auditoriums
   *     responses:
   *       200:
   *         description: List of auditoriums retrieved successfully.
   *       500:
   *         description: Server error while fetching auditoriums.
   */
  router.get("/", async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT id, name, capacity FROM auditoriums ORDER BY name ASC",
      );
      res.json(result.rows);
    } catch (err) {
      console.error("Error fetching auditoriums:", err);
      res.status(500).json({ error: "Failed to fetch auditoriums" });
    }
  });

  return router;
};
