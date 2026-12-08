const request = require("supertest");
const express = require("express");

jest.mock("../../services/emailEvents", () => ({
  getEmailEvents: jest.fn(),
}));

const { getEmailEvents } = require("../../services/emailEvents");
const createAdminRouter = require("../../admin/admin");

describe("Admin API", () => {
  let app;
  let pool;
  let session;
  let mockQuery;

  const adminSession = {
    userId: 1,
    email: "admin@example.com",
    role: "admin",
  };

  const validRules = {
    maxSeatsPerBooking: 6,
    seatHoldDuration: 3,
    checkoutHoldDuration: 10,
    childDiscount: 50,
    standardTicketPrice: 12,
    maxUnpaidReservations: 6,
    schedulingWindowDays: 15,
    screeningBufferMinutes: 15,
    reservationClosureHours: 4,
    orphanSeatBypassPercentage: 85,
    loyaltyReward: 10,
    loyaltyDiscountPercentage: 50,
    commercialBufferMinutes: 5,
    premiereSurcharge: 0,
    businessTimeZone: "Europe/Helsinki",
    christmasMode: false,
  };

  const databaseRules = {
    max_seats_per_booking: 6,
    seat_hold_duration: 3,
    checkout_hold_duration: 10,
    child_discount: "50",
    standard_ticket_price: "12",
    max_unpaid_reservations: 6,
    scheduling_window_days: 15,
    screening_buffer_minutes: 15,
    reservation_closure_hours: 4,
    orphan_seat_bypass_percentage: "85",
    loyalty_reward_count: 10,
    loyalty_discount_percentage: "50",
    commercial_buffer_minutes: 5,
    premiere_surcharge: "0",
    business_time_zone: "Europe/Helsinki",
    christmas_mode: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockQuery = jest.fn();

    pool = {
      query: mockQuery,
    };

    session = { ...adminSession };

    app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      req.session = session;
      next();
    });

    app.use("/api/admin", createAdminRouter(pool));
  });

  // AUTHORIZATION

  describe("Admin authorization", () => {
    it("should reject users who are not logged in", async () => {
      session = {};

      const res = await request(app).get("/api/admin/dashboard");

      expect(res.statusCode).toBe(403);
      expect(res.body.message).toMatch(/admin access required/i);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it("should reject users who are not administrators", async () => {
      session.role = "registered_user";

      const res = await request(app).get("/api/admin/dashboard");

      expect(res.statusCode).toBe(403);
      expect(mockQuery).not.toHaveBeenCalled();
    });
  });

  // EMAIL MONITORING

  describe("GET /api/admin/email-events", () => {
    it("should return email monitoring data", async () => {
      const emailData = {
        events: [
          {
            eventId: "event-1",
            recipient: "test@example.com",
          },
        ],
        mailingList: [
          {
            email: "test@example.com",
            emailCount: 1,
          },
        ],
        pagination: {
          page: 1,
          limit: 10,
          total: 1,
          totalPages: 1,
        },
        stats: {
          total: 1,
          accepted: 1,
          failed: 0,
          successRate: 100,
          byEvent: [],
          byProvider: [],
        },
      };

      getEmailEvents.mockResolvedValue(emailData);

      const res = await request(app).get("/api/admin/email-events");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.events).toEqual(emailData.events);
      expect(res.body.mailingList).toEqual(emailData.mailingList);
      expect(res.body.stats).toEqual(emailData.stats);
      expect(getEmailEvents).toHaveBeenCalledWith(1, 10);
    });

    it("should accept custom pagination parameters", async () => {
      getEmailEvents.mockResolvedValue({
        events: [],
        mailingList: [],
        pagination: {},
        stats: {},
      });

      const res = await request(app).get(
        "/api/admin/email-events?page=3&limit=20",
      );

      expect(res.statusCode).toBe(200);
      expect(getEmailEvents).toHaveBeenCalledWith(3, 20);
    });

    it("should enforce the maximum limit of 100", async () => {
      getEmailEvents.mockResolvedValue({
        events: [],
        mailingList: [],
        pagination: {},
        stats: {},
      });

      await request(app).get("/api/admin/email-events?limit=500");

      expect(getEmailEvents).toHaveBeenCalledWith(1, 100);
    });

    it("should enforce a minimum page of 1 and default limit to 10", async () => {
      getEmailEvents.mockResolvedValue({
        events: [],
        mailingList: [],
        pagination: {},
        stats: {},
      });

      await request(app).get("/api/admin/email-events?page=0&limit=0");

      expect(getEmailEvents).toHaveBeenCalledWith(1, 10);
    });

    it("should return 500 if email monitoring fails", async () => {
      getEmailEvents.mockRejectedValue(new Error("Google Sheets unavailable"));

      const res = await request(app).get("/api/admin/email-events");

      expect(res.statusCode).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/failed to fetch email monitoring/i);
    });
  });

  // DASHBOARD

  describe("GET /api/admin/dashboard", () => {
    it("should return dashboard statistics", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ count: "25" }],
      });

      const res = await request(app).get("/api/admin/dashboard");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.stats.totalUsers).toBe("25");
      expect(res.body.stats.activeAdmin).toBe("admin@example.com");
      expect(mockQuery).toHaveBeenCalledWith("SELECT COUNT(*) FROM users");
    });

    it("should return 500 if the dashboard query fails", async () => {
      mockQuery.mockRejectedValueOnce(new Error("Database unavailable"));

      const res = await request(app).get("/api/admin/dashboard");

      expect(res.statusCode).toBe(500);
      expect(res.body.message).toMatch(/server error fetching admin data/i);
    });
  });

  // GET BUSINESS RULES

  describe("GET /api/admin/business-rules", () => {
    it("should return business rules", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [databaseRules],
      });

      const res = await request(app).get("/api/admin/business-rules");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.rules.maxSeatsPerBooking).toBe(6);
      expect(res.body.rules.childDiscount).toBe(50);
      expect(res.body.rules.standardTicketPrice).toBe(12);
      expect(res.body.rules.businessTimeZone).toBe("Europe/Helsinki");
    });

    it("should return 404 if business rules do not exist", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const res = await request(app).get("/api/admin/business-rules");

      expect(res.statusCode).toBe(404);
      expect(res.body.message).toMatch(/business rules not found/i);
    });

    it("should return 500 if fetching business rules fails", async () => {
      mockQuery.mockRejectedValueOnce(new Error("Database unavailable"));

      const res = await request(app).get("/api/admin/business-rules");

      expect(res.statusCode).toBe(500);
    });
  });

  // UPDATE BUSINESS RULES

  describe("PUT /api/admin/business-rules", () => {
    it("should update business rules successfully", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [databaseRules],
      });

      const res = await request(app)
        .put("/api/admin/business-rules")
        .send(validRules);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/updated successfully/i);
      expect(res.body.rules.maxSeatsPerBooking).toBe(6);
      expect(res.body.rules.businessTimeZone).toBe("Europe/Helsinki");

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE public.business_rules"),
        expect.any(Array),
      );
    });

    it("should reject invalid integer values", async () => {
      const res = await request(app)
        .put("/api/admin/business-rules")
        .send({
          ...validRules,
          maxSeatsPerBooking: 0,
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/invalid business rules/i);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it("should reject a negative ticket price", async () => {
      const res = await request(app)
        .put("/api/admin/business-rules")
        .send({
          ...validRules,
          standardTicketPrice: -5,
        });

      expect(res.statusCode).toBe(400);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it("should reject a discount above 100 percent", async () => {
      const res = await request(app)
        .put("/api/admin/business-rules")
        .send({
          ...validRules,
          childDiscount: 150,
        });

      expect(res.statusCode).toBe(400);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it("should reject an invalid timezone", async () => {
      const res = await request(app)
        .put("/api/admin/business-rules")
        .send({
          ...validRules,
          businessTimeZone: "Invalid/Timezone",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/invalid business time zone/i);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it("should reject a missing timezone", async () => {
      const res = await request(app)
        .put("/api/admin/business-rules")
        .send({
          ...validRules,
          businessTimeZone: "",
        });

      expect(res.statusCode).toBe(400);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it("should return 404 if business rules do not exist", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .put("/api/admin/business-rules")
        .send(validRules);

      expect(res.statusCode).toBe(404);
      expect(res.body.message).toMatch(/business rules not found/i);
    });

    it("should return 500 if updating business rules fails", async () => {
      mockQuery.mockRejectedValueOnce(new Error("Database unavailable"));

      const res = await request(app)
        .put("/api/admin/business-rules")
        .send(validRules);

      expect(res.statusCode).toBe(500);
      expect(res.body.message).toMatch(/server error updating business rules/i);
    });
  });

  // REVENUE DASHBOARD

  describe("GET /api/admin/revenue", () => {
    it("should return revenue summaries and trends", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              today: "100.50",
              this_week: "250.75",
              this_month: "500.25",
              this_year: "1500.00",
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            { label: "2026-11", revenue: "200.00" },
            { label: "2026-12", revenue: "500.25" },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            { label: "2026-12-01", revenue: "100.50" },
            { label: "2026-12-02", revenue: "50.00" },
          ],
        });

      const res = await request(app).get("/api/admin/revenue");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.currency).toBe("EUR");
      expect(res.body.timeZone).toBe("Europe/Helsinki");

      expect(res.body.summary).toEqual({
        today: 100.5,
        thisWeek: 250.75,
        thisMonth: 500.25,
        thisYear: 1500,
      });

      expect(res.body.monthlyTrend).toEqual([
        { label: "2026-11", revenue: 200 },
        { label: "2026-12", revenue: 500.25 },
      ]);

      expect(res.body.dailyTrend).toEqual([
        { label: "2026-12-01", revenue: 100.5 },
        { label: "2026-12-02", revenue: 50 },
      ]);

      expect(mockQuery).toHaveBeenCalledTimes(3);
    });

    it("should return 500 if the revenue query fails", async () => {
      mockQuery.mockRejectedValueOnce(new Error("Database unavailable"));

      const res = await request(app).get("/api/admin/revenue");

      expect(res.statusCode).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/failed to fetch revenue data/i);
    });

    it("should return 500 if the monthly revenue query fails", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              today: "0",
              this_week: "0",
              this_month: "0",
              this_year: "0",
            },
          ],
        })
        .mockRejectedValueOnce(new Error("Monthly query failed"));

      const res = await request(app).get("/api/admin/revenue");

      expect(res.statusCode).toBe(500);
    });

    it("should return 500 if the daily revenue query fails", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              today: "0",
              this_week: "0",
              this_month: "0",
              this_year: "0",
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockRejectedValueOnce(new Error("Daily query failed"));

      const res = await request(app).get("/api/admin/revenue");

      expect(res.statusCode).toBe(500);
    });
  });
});
