const request = require("supertest");
const express = require("express");

const createCashierRouter = require("../../cashier/cashier");

describe("Cashier API", () => {
  let app;
  let session;

  beforeEach(() => {
    session = {
      userId: 2,
      email: "cashier@example.com",
      role: "cashier",
    };

    app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      req.session = session;
      next();
    });

    app.use("/api/cashier", createCashierRouter({}));
  });

  describe("GET /api/cashier/dashboard", () => {
    it("should return the cashier dashboard for a cashier", async () => {
      const res = await request(app).get("/api/cashier/dashboard");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/dashboard retrieved successfully/i);

      expect(res.body.user).toEqual({
        id: 2,
        email: "cashier@example.com",
        role: "cashier",
      });

      expect(res.body.stats).toEqual({
        todaySales: 0,
        ticketsSold: 0,
        upcomingShowtimes: 0,
        availableSeats: 0,
      });
    });

    it("should allow an administrator to access the cashier dashboard", async () => {
      session.role = "admin";

      const res = await request(app).get("/api/cashier/dashboard");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe("admin");
    });

    it("should return 401 when the user is not logged in", async () => {
      session = {};

      const res = await request(app).get("/api/cashier/dashboard");

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/authentication required/i);
    });

    it("should return 401 when the session has no user ID", async () => {
      session = {
        email: "cashier@example.com",
        role: "cashier",
      };

      const res = await request(app).get("/api/cashier/dashboard");

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("should return 403 when a registered user tries to access the dashboard", async () => {
      session.role = "registered_user";

      const res = await request(app).get("/api/cashier/dashboard");

      expect(res.statusCode).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/cashier or admin access required/i);
    });

    it("should protect unknown cashier routes", async () => {
      const res = await request(app).get("/api/cashier/unknown");

      expect(res.statusCode).toBe(404);
    });
  });
});
