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

  // --------------------------------------------------
  // BUSINESS RULES
  // --------------------------------------------------

  /**
   * @swagger
   * /api/admin/business-rules:
   *   get:
   *     summary: Get business rules
   *     description: Retrieves the cinema's current business rules. Admin access required.
   *     tags:
   *       - Admin
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: Business rules retrieved successfully
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 rules:
   *                   type: object
   *                   properties:
   *                     maxSeatsPerBooking:
   *                       type: integer
   *                       example: 6
   *                     seatHoldDuration:
   *                       type: integer
   *                       example: 3
   *                     checkoutHoldDuration:
   *                       type: integer
   *                       example: 10
   *                     childDiscount:
   *                       type: number
   *                       example: 20
   *                     standardTicketPrice:
   *                       type: number
   *                       example: 12
   *                     maxUnpaidReservations:
   *                       type: integer
   *                       example: 6
   *                     schedulingWindowDays:
   *                       type: integer
   *                       example: 14
   *                     screeningBufferMinutes:
   *                       type: integer
   *                       example: 15
   *                     reservationClosureHours:
   *                       type: integer
   *                       minimum: 0
   *                       example: 4
   *                     orphanSeatBypassPercentage:
   *                       type: number
   *                       minimum: 0
   *                       maximum: 100
   *                       example: 85
   *                     businessTimeZone:
   *                       type: string
   *                       example: Europe/Helsinki
   *       403:
   *         description: Admin access required
   *       404:
   *         description: Business rules not found
   *       500:
   *         description: Server error
   */
  router.get("/business-rules", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT * FROM public.business_rules WHERE id = 1`,
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          message: "Business rules not found",
        });
      }

      const rules = result.rows[0];

      res.json({
        success: true,
        rules: {
          maxSeatsPerBooking: rules.max_seats_per_booking,
          seatHoldDuration: rules.seat_hold_duration,
          checkoutHoldDuration: rules.checkout_hold_duration,
          childDiscount: Number(rules.child_discount),
          standardTicketPrice: Number(rules.standard_ticket_price),
          maxUnpaidReservations: rules.max_unpaid_reservations,
          schedulingWindowDays: rules.scheduling_window_days,
          screeningBufferMinutes: rules.screening_buffer_minutes,
          reservationClosureHours: rules.reservation_closure_hours,
          orphanSeatBypassPercentage: Number(
            rules.orphan_seat_bypass_percentage,
          ),
          businessTimeZone: rules.business_time_zone,
        },
      });
    } catch (err) {
      console.error("Get business rules error:", err);

      res.status(500).json({
        message: "Server error fetching business rules",
      });
    }
  });

  /**
   * @swagger
   * /api/admin/business-rules:
   *   put:
   *     summary: Update business rules
   *     description: Updates the cinema's business rules. Admin access required.
   *     tags:
   *       - Admin
   *     security:
   *       - cookieAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - maxSeatsPerBooking
   *               - seatHoldDuration
   *               - checkoutHoldDuration
   *               - childDiscount
   *               - standardTicketPrice
   *               - maxUnpaidReservations
   *               - schedulingWindowDays
   *               - screeningBufferMinutes
   *               - reservationClosureHours
   *               - orphanSeatBypassPercentage
   *               - businessTimeZone
   *             properties:
   *               maxSeatsPerBooking:
   *                 type: integer
   *                 minimum: 1
   *                 example: 6
   *               seatHoldDuration:
   *                 type: integer
   *                 minimum: 1
   *                 example: 3
   *               checkoutHoldDuration:
   *                 type: integer
   *                 minimum: 1
   *                 example: 10
   *               childDiscount:
   *                 type: number
   *                 minimum: 0
   *                 maximum: 100
   *                 example: 20
   *               standardTicketPrice:
   *                 type: number
   *                 minimum: 0
   *                 example: 12
   *               maxUnpaidReservations:
   *                 type: integer
   *                 minimum: 0
   *                 example: 6
   *               schedulingWindowDays:
   *                 type: integer
   *                 minimum: 1
   *                 example: 14
   *               screeningBufferMinutes:
   *                 type: integer
   *                 minimum: 0
   *                 example: 15
   *               reservationClosureHours:
   *                 type: integer
   *                 minimum: 0
   *                 example: 4
   *               orphanSeatBypassPercentage:
   *                 type: number
   *                 minimum: 0
   *                 maximum: 100
   *                 example: 85
   *               businessTimeZone:
   *                 type: string
   *                 example: Europe/Helsinki
   *     responses:
   *       200:
   *         description: Business rules updated successfully
   *       400:
   *         description: Invalid business rules
   *       403:
   *         description: Admin access required
   *       404:
   *         description: Business rules not found
   *       500:
   *         description: Server error
   */
  router.put("/business-rules", requireAdmin, async (req, res) => {
    try {
      const {
        maxSeatsPerBooking,
        seatHoldDuration,
        checkoutHoldDuration,
        childDiscount,
        standardTicketPrice,
        maxUnpaidReservations,
        schedulingWindowDays,
        screeningBufferMinutes,
        reservationClosureHours,
        orphanSeatBypassPercentage,
        businessTimeZone,
      } = req.body;

      const integerFields = [
        maxSeatsPerBooking,
        seatHoldDuration,
        checkoutHoldDuration,
        maxUnpaidReservations,
        schedulingWindowDays,
        screeningBufferMinutes,
        reservationClosureHours,
      ];

      if (
        integerFields.some((value) => !Number.isInteger(value)) ||
        maxSeatsPerBooking < 1 ||
        seatHoldDuration < 1 ||
        checkoutHoldDuration < 1 ||
        maxUnpaidReservations < 0 ||
        schedulingWindowDays < 1 ||
        screeningBufferMinutes < 0 ||
        reservationClosureHours < 0 ||
        typeof childDiscount !== "number" ||
        !Number.isFinite(childDiscount) ||
        childDiscount < 0 ||
        childDiscount > 100 ||
        typeof standardTicketPrice !== "number" ||
        !Number.isFinite(standardTicketPrice) ||
        standardTicketPrice < 0 ||
        typeof orphanSeatBypassPercentage !== "number" ||
        !Number.isFinite(orphanSeatBypassPercentage) ||
        orphanSeatBypassPercentage < 0 ||
        orphanSeatBypassPercentage > 100 ||
        typeof businessTimeZone !== "string" ||
        !businessTimeZone.trim()
      ) {
        return res.status(400).json({
          message: "Invalid business rules. Please check the submitted values.",
        });
      }

      // Validate the timezone
      try {
        Intl.DateTimeFormat("en-US", {
          timeZone: businessTimeZone,
        });
      } catch {
        return res.status(400).json({
          message: "Invalid business time zone",
        });
      }

      const result = await pool.query(
        `UPDATE public.business_rules
         SET
           max_seats_per_booking = $1,
           seat_hold_duration = $2,
           checkout_hold_duration = $3,
           child_discount = $4,
           standard_ticket_price = $5,
           max_unpaid_reservations = $6,
           scheduling_window_days = $7,
           screening_buffer_minutes = $8,
           reservation_closure_hours = $9,
           orphan_seat_bypass_percentage = $10,
           business_time_zone = $11,
           updated_at = NOW()
         WHERE id = 1
         RETURNING *`,
        [
          maxSeatsPerBooking,
          seatHoldDuration,
          checkoutHoldDuration,
          childDiscount,
          standardTicketPrice,
          maxUnpaidReservations,
          schedulingWindowDays,
          screeningBufferMinutes,
          reservationClosureHours,
          orphanSeatBypassPercentage,
          businessTimeZone.trim(),
        ],
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          message: "Business rules not found",
        });
      }

      const rules = result.rows[0];

      res.json({
        success: true,
        message: "Business rules updated successfully",
        rules: {
          maxSeatsPerBooking: rules.max_seats_per_booking,
          seatHoldDuration: rules.seat_hold_duration,
          checkoutHoldDuration: rules.checkout_hold_duration,
          childDiscount: Number(rules.child_discount),
          standardTicketPrice: Number(rules.standard_ticket_price),
          maxUnpaidReservations: rules.max_unpaid_reservations,
          schedulingWindowDays: rules.scheduling_window_days,
          screeningBufferMinutes: rules.screening_buffer_minutes,
          reservationClosureHours: rules.reservation_closure_hours,
          orphanSeatBypassPercentage: Number(
            rules.orphan_seat_bypass_percentage,
          ),
          businessTimeZone: rules.business_time_zone,
        },
      });
    } catch (err) {
      console.error("Update business rules error:", err);

      res.status(500).json({
        message: "Server error updating business rules",
      });
    }
  });

  return router;
}

module.exports = adminRouter;
