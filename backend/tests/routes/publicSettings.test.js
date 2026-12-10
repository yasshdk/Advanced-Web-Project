const request = require("supertest");
const express = require("express");

const createPublicSettingsRouter = require("../../routes/publicSettings");

describe("Public Settings API", () => {
  let app;
  let pool;

  beforeEach(() => {
    pool = {
      query: jest.fn(),
    };

    app = express();
    app.use(express.json());
    app.use("/api/public-settings", createPublicSettingsRouter(pool));
  });

  describe("GET /api/public-settings", () => {
    it("should return public settings when business rules exist", async () => {
      pool.query.mockResolvedValue({
        rows: [{ christmas_mode: true }],
      });

      const response = await request(app).get("/api/public-settings");

      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual({
        success: true,
        christmasMode: true,
      });

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("SELECT christmas_mode"),
      );
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    it("should return 404 when business settings do not exist", async () => {
      pool.query.mockResolvedValue({
        rows: [],
      });

      const response = await request(app).get("/api/public-settings");

      expect(response.statusCode).toBe(404);
      expect(response.body).toEqual({
        success: false,
        message: "Business settings not found.",
      });

      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    it("should return 500 when the database query fails", async () => {
      pool.query.mockRejectedValue(new Error("Database connection failed"));

      const response = await request(app).get("/api/public-settings");

      expect(response.statusCode).toBe(500);
      expect(response.body).toEqual({
        success: false,
        message: "Failed to retrieve public settings.",
      });

      expect(pool.query).toHaveBeenCalledTimes(1);
    });
  });
});
