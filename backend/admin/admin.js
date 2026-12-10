const express = require("express");
const { getEmailEvents } = require("../services/emailEvents");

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

  /**
   * @swagger
   * /api/admin/email-events:
   *   get:
   *     summary: Get email monitoring data
   *     description: >
   *       Retrieves email event records from Google Sheets,
   *       including summary statistics, paginated email history,
   *       and a list of unique email recipients.
   *       Admin access is required.
   *     tags:
   *       - Admin
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: query
   *         name: page
   *         required: false
   *         schema:
   *           type: integer
   *           minimum: 1
   *           default: 1
   *         description: Page number for email history.
   *       - in: query
   *         name: limit
   *         required: false
   *         schema:
   *           type: integer
   *           minimum: 1
   *           maximum: 100
   *           default: 10
   *         description: Number of email records per page.
   *     responses:
   *       200:
   *         description: Email monitoring data retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 events:
   *                   type: array
   *                   description: Paginated email event history.
   *                   items:
   *                     type: object
   *                     properties:
   *                       eventId:
   *                         type: string
   *                       timestamp:
   *                         type: string
   *                         format: date-time
   *                       environment:
   *                         type: string
   *                       provider:
   *                         type: string
   *                       event:
   *                         type: string
   *                       recipient:
   *                         type: string
   *                       subject:
   *                         type: string
   *                       messageId:
   *                         type: string
   *                       status:
   *                         type: string
   *                       bookingId:
   *                         type: string
   *                       details:
   *                         type: string
   *                 mailingList:
   *                   type: array
   *                   description: >
   *                     Unique email recipients extracted from all
   *                     email event records in Google Sheets.
   *                     This list represents email contacts, not
   *                     verified marketing consent.
   *                   items:
   *                     type: object
   *                     properties:
   *                       email:
   *                         type: string
   *                         example: anna@example.com
   *                       lastEmailDate:
   *                         type: string
   *                         format: date-time
   *                       emailCount:
   *                         type: integer
   *                         example: 3
   *                 pagination:
   *                   type: object
   *                   properties:
   *                     page:
   *                       type: integer
   *                       example: 1
   *                     limit:
   *                       type: integer
   *                       example: 10
   *                     total:
   *                       type: integer
   *                       example: 45
   *                     totalPages:
   *                       type: integer
   *                       example: 5
   *                 stats:
   *                   type: object
   *                   properties:
   *                     total:
   *                       type: integer
   *                       example: 45
   *                     accepted:
   *                       type: integer
   *                       example: 42
   *                     failed:
   *                       type: integer
   *                       example: 3
   *                     successRate:
   *                       type: number
   *                       example: 93
   *                     byEvent:
   *                       type: array
   *                       items:
   *                         type: object
   *                         properties:
   *                           name:
   *                             type: string
   *                           value:
   *                             type: integer
   *                     byProvider:
   *                       type: array
   *                       items:
   *                         type: object
   *                         properties:
   *                           name:
   *                             type: string
   *                           value:
   *                             type: integer
   *       403:
   *         description: Admin access required.
   *       500:
   *         description: Failed to fetch email monitoring data.
   */

  router.get("/email-events", requireAdmin, async (req, res) => {
    try {
      const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);

      const limit = Math.min(
        100,
        Math.max(1, Number.parseInt(req.query.limit, 10) || 10),
      );

      const data = await getEmailEvents(page, limit);

      res.json({
        success: true,
        ...data,
      });
    } catch (error) {
      console.error("Email monitoring route error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch email monitoring data",
      });
    }
  });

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
   *     description: >
   *       Retrieves the cinema's current business rules,
   *       including booking limits, pricing, reservation settings,
   *       scheduling settings, loyalty settings, business timezone,
   *       and seasonal visual effects.
   *       Admin access is required.
   *     tags:
   *       - Admin
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: Business rules retrieved successfully.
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
   *                       minimum: 1
   *                       example: 6
   *                     seatHoldDuration:
   *                       type: integer
   *                       minimum: 1
   *                       example: 3
   *                     checkoutHoldDuration:
   *                       type: integer
   *                       minimum: 1
   *                       example: 10
   *                     childDiscount:
   *                       type: number
   *                       minimum: 0
   *                       maximum: 100
   *                       example: 20
   *                     standardTicketPrice:
   *                       type: number
   *                       minimum: 0
   *                       example: 12
   *                     maxUnpaidReservations:
   *                       type: integer
   *                       minimum: 0
   *                       example: 6
   *                     schedulingWindowDays:
   *                       type: integer
   *                       minimum: 1
   *                       example: 14
   *                     screeningBufferMinutes:
   *                       type: integer
   *                       minimum: 0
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
   *                     loyaltyReward:
   *                       type: integer
   *                       minimum: 1
   *                       example: 10
   *                     loyaltyDiscountPercentage:
   *                       type: number
   *                       minimum: 0
   *                       maximum: 100
   *                       example: 50
   *                     commercialBufferMinutes:
   *                       type: integer
   *                       minimum: 0
   *                       example: 12
   *                     premiereSurcharge:
   *                       type: number
   *                       minimum: 0
   *                       maximum: 100
   *                       example: 15
   *                     businessTimeZone:
   *                       type: string
   *                       example: Europe/Helsinki
   *                     christmasMode:
   *                       type: boolean
   *                       example: false
   *                       description: Enables or disables Christmas decorations.
   *       403:
   *         description: Admin access required.
   *       404:
   *         description: Business rules not found.
   *       500:
   *         description: Server error fetching business rules.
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
          loyaltyReward: rules.loyalty_reward_count,
          loyaltyDiscountPercentage: Number(rules.loyalty_discount_percentage),
          commercialBufferMinutes: rules.commercial_buffer_minutes,
          premiereSurcharge: Number(rules.premiere_surcharge),
          businessTimeZone: rules.business_time_zone,
          christmasMode: rules.christmas_mode,
        },
      });
    } catch (err) {
      console.error("Get business rules error:", err);

      res.status(500).json({
        message: "Server error fetching business rules",
      });
    }
  });

  // --------------------------------------------------
  // REVENUE DASHBOARD
  // --------------------------------------------------

  // --------------------------------------------------
  // REVENUE DASHBOARD
  // --------------------------------------------------

  /**
   * @swagger
   * /api/admin/revenue:
   *   get:
   *     summary: Get revenue dashboard data
   *     description: >
   *       Returns revenue summaries for today, this week, this month,
   *       and this year, along with monthly and daily revenue trends.
   *       Only successful EUR payments are included.
   *       All date calculations use the Europe/Helsinki timezone.
   *     tags:
   *       - Admin
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: Revenue data retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 currency:
   *                   type: string
   *                   example: EUR
   *                 timeZone:
   *                   type: string
   *                   example: Europe/Helsinki
   *                 summary:
   *                   type: object
   *                   properties:
   *                     today:
   *                       type: number
   *                       example: 125.50
   *                     thisWeek:
   *                       type: number
   *                       example: 850.00
   *                     thisMonth:
   *                       type: number
   *                       example: 3250.75
   *                     thisYear:
   *                       type: number
   *                       example: 18500.00
   *                 monthlyTrend:
   *                   type: array
   *                   items:
   *                     type: object
   *                     properties:
   *                       label:
   *                         type: string
   *                         example: "2026-12"
   *                       revenue:
   *                         type: number
   *                         example: 3250.75
   *                 dailyTrend:
   *                   type: array
   *                   items:
   *                     type: object
   *                     properties:
   *                       label:
   *                         type: string
   *                         example: "2026-12-02"
   *                       revenue:
   *                         type: number
   *                         example: 125.50
   *       403:
   *         description: Admin access required.
   *       500:
   *         description: Failed to fetch revenue data.
   */

  router.get("/revenue", requireAdmin, async (req, res) => {
    try {
      const timeZone = "Europe/Helsinki";

      // --------------------------------------------------
      // SUCCESSFUL PAYMENTS
      // --------------------------------------------------

      // IMPORTANT:
      // This assumes payments.created_at stores UTC timestamps
      // without timezone information.

      // --------------------------------------------------
      // REVENUE SUMMARY
      // --------------------------------------------------

      const summaryResult = await pool.query(
        `
        WITH local_now AS (
          SELECT
            NOW() AT TIME ZONE $1 AS local_now_ts
        ),
        payments_local AS (
          SELECT
            amount,
            created_at AT TIME ZONE 'UTC'
              AT TIME ZONE $1 AS local_created_at
          FROM public.payments
          WHERE LOWER(status) = 'succeeded'
            AND LOWER(currency) = 'eur'
        )
        SELECT
          COALESCE(
            SUM(amount) FILTER (
              WHERE local_created_at >=
                date_trunc('day', local_now_ts)
            ), 0
          ) AS today,

          COALESCE(
            SUM(amount) FILTER (
              WHERE local_created_at >=
                date_trunc('week', local_now_ts)
            ), 0
          ) AS this_week,

          COALESCE(
            SUM(amount) FILTER (
              WHERE local_created_at >=
                date_trunc('month', local_now_ts)
            ), 0
          ) AS this_month,

          COALESCE(
            SUM(amount) FILTER (
              WHERE local_created_at >=
                date_trunc('year', local_now_ts)
            ), 0
          ) AS this_year

        FROM payments_local
        CROSS JOIN local_now
        `,
        [timeZone],
      );

      // --------------------------------------------------
      // MONTHLY REVENUE - LAST 12 MONTHS
      // --------------------------------------------------

      const monthlyResult = await pool.query(
        `
        WITH local_now AS (
          SELECT
            NOW() AT TIME ZONE $1 AS local_now_ts
        ),
        payments_local AS (
          SELECT
            amount,
            created_at AT TIME ZONE 'UTC'
              AT TIME ZONE $1 AS local_created_at
          FROM public.payments
          WHERE LOWER(status) = 'succeeded'
            AND LOWER(currency) = 'eur'
        ),
        months AS (
          SELECT generate_series(
            date_trunc('month', local_now_ts)
              - INTERVAL '11 months',

            date_trunc('month', local_now_ts),

            INTERVAL '1 month'
          ) AS month_start
          FROM local_now
        )
        SELECT
          TO_CHAR(months.month_start, 'YYYY-MM') AS label,

          COALESCE(
            SUM(payments_local.amount), 0
          ) AS revenue

        FROM months

        LEFT JOIN payments_local
          ON payments_local.local_created_at >=
            months.month_start

          AND payments_local.local_created_at <
            months.month_start + INTERVAL '1 month'

        GROUP BY months.month_start
        ORDER BY months.month_start
        `,
        [timeZone],
      );

      // --------------------------------------------------
      // DAILY REVENUE - CURRENT MONTH
      // --------------------------------------------------

      const dailyResult = await pool.query(
        `
        WITH local_now AS (
          SELECT
            NOW() AT TIME ZONE $1 AS local_now_ts
        ),
        payments_local AS (
          SELECT
            amount,
            created_at AT TIME ZONE 'UTC'
              AT TIME ZONE $1 AS local_created_at
          FROM public.payments
          WHERE LOWER(status) = 'succeeded'
            AND LOWER(currency) = 'eur'
        ),
        days AS (
          SELECT generate_series(
            date_trunc('month', local_now_ts),

            date_trunc('month', local_now_ts)
              + INTERVAL '1 month'
              - INTERVAL '1 day',

            INTERVAL '1 day'
          ) AS day_start
          FROM local_now
        )
        SELECT
          TO_CHAR(days.day_start, 'YYYY-MM-DD') AS label,

          COALESCE(
            SUM(payments_local.amount), 0
          ) AS revenue

        FROM days

        LEFT JOIN payments_local
          ON payments_local.local_created_at >=
            days.day_start

          AND payments_local.local_created_at <
            days.day_start + INTERVAL '1 day'

        GROUP BY days.day_start
        ORDER BY days.day_start
        `,
        [timeZone],
      );

      // --------------------------------------------------
      // RESPONSE
      // --------------------------------------------------

      res.json({
        success: true,
        currency: "EUR",
        timeZone,

        summary: {
          today: Number(summaryResult.rows[0].today),
          thisWeek: Number(summaryResult.rows[0].this_week),
          thisMonth: Number(summaryResult.rows[0].this_month),
          thisYear: Number(summaryResult.rows[0].this_year),
        },

        monthlyTrend: monthlyResult.rows.map((row) => ({
          label: row.label,
          revenue: Number(row.revenue),
        })),

        dailyTrend: dailyResult.rows.map((row) => ({
          label: row.label,
          revenue: Number(row.revenue),
        })),
      });
    } catch (error) {
      console.error("Revenue dashboard error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch revenue data",
      });
    }
  });

  /**
   * @swagger
   * /api/admin/business-rules:
   *   put:
   *     summary: Update business rules
   *     description: >
   *       Updates the cinema's business rules, including booking limits,
   *       pricing, reservation settings, scheduling settings, loyalty
   *       settings, business timezone, and seasonal visual effects.
   *       Admin access is required.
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
   *               - loyaltyReward
   *               - loyaltyDiscountPercentage
   *               - commercialBufferMinutes
   *               - premiereSurcharge
   *               - businessTimeZone
   *               - christmasMode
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
   *               loyaltyReward:
   *                 type: integer
   *                 minimum: 1
   *                 example: 10
   *               loyaltyDiscountPercentage:
   *                 type: number
   *                 minimum: 0
   *                 maximum: 100
   *                 example: 50
   *               commercialBufferMinutes:
   *                 type: integer
   *                 minimum: 0
   *                 example: 12
   *               premiereSurcharge:
   *                 type: number
   *                 minimum: 0
   *                 maximum: 100
   *                 example: 15
   *               businessTimeZone:
   *                 type: string
   *                 example: Europe/Helsinki
   *               christmasMode:
   *                 type: boolean
   *                 example: false
   *                 description: Enables or disables Christmas decorations.
   *     responses:
   *       200:
   *         description: Business rules updated successfully.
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
   *                   example: Business rules updated successfully
   *                 rules:
   *                   type: object
   *                   description: The updated business rules.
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
   *                       example: 4
   *                     orphanSeatBypassPercentage:
   *                       type: number
   *                       example: 85
   *                     loyaltyReward:
   *                       type: integer
   *                       example: 10
   *                     loyaltyDiscountPercentage:
   *                       type: number
   *                       example: 50
   *                     commercialBufferMinutes:
   *                       type: integer
   *                       example: 12
   *                     premiereSurcharge:
   *                       type: number
   *                       example: 15
   *                     businessTimeZone:
   *                       type: string
   *                       example: Europe/Helsinki
   *                     christmasMode:
   *                       type: boolean
   *                       example: false
   *       400:
   *         description: Invalid business rules.
   *       403:
   *         description: Admin access required.
   *       404:
   *         description: Business rules not found.
   *       500:
   *         description: Server error updating business rules.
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
        loyaltyReward,
        loyaltyDiscountPercentage,
        commercialBufferMinutes,
        premiereSurcharge,
        businessTimeZone,
        christmasMode,
      } = req.body;

      // Validate integer fields
      const integerFields = [
        maxSeatsPerBooking,
        seatHoldDuration,
        checkoutHoldDuration,
        maxUnpaidReservations,
        schedulingWindowDays,
        screeningBufferMinutes,
        reservationClosureHours,
        loyaltyReward,
        commercialBufferMinutes,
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
        loyaltyReward < 1 ||
        typeof loyaltyDiscountPercentage !== "number" ||
        !Number.isFinite(loyaltyDiscountPercentage) ||
        loyaltyDiscountPercentage < 0 ||
        loyaltyDiscountPercentage > 100 ||
        commercialBufferMinutes < 0 ||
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
        typeof premiereSurcharge !== "number" ||
        !Number.isFinite(premiereSurcharge) ||
        premiereSurcharge < 0 ||
        premiereSurcharge > 100 ||
        typeof christmasMode !== "boolean" ||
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

      // Update business rules in the database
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
           loyalty_reward_count = $11,
           loyalty_discount_percentage = $12,
           commercial_buffer_minutes = $13,
           premiere_surcharge = $14,
           business_time_zone = $15,
           christmas_mode = $16,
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
          loyaltyReward,
          loyaltyDiscountPercentage,
          commercialBufferMinutes,
          premiereSurcharge,
          businessTimeZone.trim(),
          christmasMode,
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
          loyaltyReward: rules.loyalty_reward_count,
          loyaltyDiscountPercentage: Number(rules.loyalty_discount_percentage),
          commercialBufferMinutes: rules.commercial_buffer_minutes,
          premiereSurcharge: Number(rules.premiere_surcharge),
          businessTimeZone: rules.business_time_zone,
          christmasMode: rules.christmas_mode,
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
