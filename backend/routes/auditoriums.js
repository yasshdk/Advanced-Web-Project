// routes/auditoriums.js
const express = require("express");

module.exports = function (pool) {
  const router = express.Router();

  // GET /api/auditoriums - Fetch all theaters/auditoriums for the header dropdown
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
