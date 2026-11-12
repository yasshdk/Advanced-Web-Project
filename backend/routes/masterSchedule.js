/**
 * @file routes/masterSchedule.js
 * @description Backend API route for the Admin Master Cinema Schedule.
 *
 * Mounted in the main server app as:
 * app.use("/api/masterSchedule", masterScheduleRoutes(pool));
 *
 * This results in the final accessible endpoint:
 * GET /api/masterSchedule/admin/master-schedule
 */

const express = require("express");
const { getAdminShowtimesByDateRange } = require("../models/showtimeModel");

module.exports = function (pool) {
  const router = express.Router();

  /**
   * Admin authentication middleware.
   * Verifies that an active admin session exists before allowing access.
   */
  function requireAdmin(req, res, next) {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        error: "Please log in to continue.",
      });
    }

    if (req.session.role !== "admin") {
      return res.status(403).json({
        error: "Administrator access required.",
      });
    }

    next();
  }

  // ---------------------------------------------------------------------------
  // ADMIN: Get unified master schedule (30-day window)
  // Route: GET /api/masterSchedule/admin/master-schedule
  // ---------------------------------------------------------------------------

  /**
   * @openapi
   * /api/masterSchedule/admin/master-schedule:
   *   get:
   *     summary: Get master cinema schedule timeline for the month (Admin)
   *     description: Retrieves a unified feed combining public showtimes and approved corporate private screening requests across a 30-day rolling window. Requires an active admin session.
   *     tags:
   *       - Master Schedule (Admin)
   *     responses:
   *       200:
   *         description: Master schedule data retrieved successfully for the monthly window.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 dateRange:
   *                   type: object
   *                   properties:
   *                     firstDate:
   *                       type: string
   *                       format: date
   *                       example: "2026-11-12"
   *                     lastDate:
   *                       type: string
   *                       format: date
   *                       example: "2026-12-12"
   *                 publicShowtimes:
   *                   type: array
   *                   items:
   *                     type: object
   *                 privateScreenings:
   *                   type: array
   *                   items:
   *                     type: object
   *       401:
   *         description: Unauthorized (User is not logged in).
   *       403:
   *         description: Forbidden (Administrator access required).
   *       500:
   *         description: Server error while fetching master schedule data.
   */
  router.get("/admin/master-schedule", requireAdmin, async (req, res) => {
    try {
      // Define a 30-day window starting from today (YYYY-MM-DD format)
      const today = new Date().toISOString().slice(0, 10);
      const oneMonthOut = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const dateRange = {
        firstDate: today,
        lastDate: oneMonthOut,
      };

      // 1. Fetch public showtimes for the full 30-day window
      const publicShowtimes = await getAdminShowtimesByDateRange(
        pool,
        dateRange.firstDate,
        dateRange.lastDate,
      );

      // 2. Fetch approved private screenings with a safe LEFT JOIN to get auditorium names
      let privateScreenings = [];
      try {
        const privateQuery = `
          SELECT 
            psr.id,
            psr.company_name,
            psr.contact_person,
            psr.email,
            psr.phone,
            psr.requested_movie_title,
            psr.auditorium_id,
            a.name AS auditorium_name,
            psr.preferred_date,
            psr.preferred_start_time,
            psr.guest_count,
            psr.status,
            psr.created_at
          FROM private_screening_requests psr
          LEFT JOIN auditoriums a ON psr.auditorium_id = a.id
          WHERE TRIM(LOWER(psr.status)) = 'approved'
            AND psr.preferred_date >= $1 
            AND psr.preferred_date <= $2
          ORDER BY psr.preferred_date ASC, psr.preferred_start_time ASC;
        `;

        const privateResult = await pool.query(privateQuery, [
          dateRange.firstDate,
          dateRange.lastDate,
        ]);
        privateScreenings = privateResult.rows;

        console.log(
          `[Master Schedule] Successfully fetched ${privateScreenings.length} approved private screenings for window ${dateRange.firstDate} to ${dateRange.lastDate}`,
        );
      } catch (dbErr) {
        console.error(
          "CRITICAL: Failed to query private_screening_requests table:",
          dbErr.message,
        );
        throw new Error(
          `Database query failed for private screenings: ${dbErr.message}`,
        );
      }

      return res.json({
        dateRange,
        publicShowtimes,
        privateScreenings,
      });
    } catch (error) {
      console.error("Error fetching master schedule:", error);
      return res.status(500).json({
        error: error.message || "Failed to fetch master schedule data.",
      });
    }
  });

  return router;
};
