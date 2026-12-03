const request = require("supertest");
const express = require("express");

const mockGetAdminShowtimesByDateRange = jest.fn();

jest.mock("../../models/showtimeModel", () => ({
  getAdminShowtimesByDateRange: mockGetAdminShowtimesByDateRange,
}));

const createMasterScheduleRouter = require("../../routes/masterSchedule");

describe("Master Schedule API", () => {
  let app;
  let pool;
  let session;
  let consoleLogSpy;
  let consoleErrorSpy;

  beforeEach(() => {
    jest.clearAllMocks();

    session = {
      userId: 1,
      email: "admin@example.com",
      role: "admin",
    };

    pool = {
      query: jest.fn(),
    };

    app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      req.session = session;
      next();
    });

    app.use("/api/masterSchedule", createMasterScheduleRouter(pool));

    consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  describe("GET /api/masterSchedule/admin/master-schedule", () => {
    it("should return the master schedule for an admin", async () => {
      const publicShowtimes = [
        { id: 1, movie_title: "Test Movie", screening_type: "public" },
      ];

      const privateScreenings = [
        { id: 2, company_name: "Test Company", screening_type: "private" },
      ];

      mockGetAdminShowtimesByDateRange.mockResolvedValue(publicShowtimes);

      pool.query.mockResolvedValue({
        rows: privateScreenings,
      });

      const response = await request(app).get(
        "/api/masterSchedule/admin/master-schedule",
      );

      expect(response.statusCode).toBe(200);
      expect(response.body).toHaveProperty("dateRange");
      expect(response.body).toHaveProperty("publicShowtimes");
      expect(response.body).toHaveProperty("privateScreenings");

      expect(response.body.publicShowtimes).toEqual(publicShowtimes);
      expect(response.body.privateScreenings).toEqual(privateScreenings);

      expect(response.body.dateRange).toHaveProperty("firstDate");
      expect(response.body.dateRange).toHaveProperty("lastDate");

      expect(mockGetAdminShowtimesByDateRange).toHaveBeenCalledWith(
        pool,
        response.body.dateRange.firstDate,
        response.body.dateRange.lastDate,
      );

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("public.private_screening_requests"),
        [response.body.dateRange.firstDate, response.body.dateRange.lastDate],
      );
    });

    it("should return empty arrays when there are no scheduled screenings", async () => {
      mockGetAdminShowtimesByDateRange.mockResolvedValue([]);

      pool.query.mockResolvedValue({
        rows: [],
      });

      const response = await request(app).get(
        "/api/masterSchedule/admin/master-schedule",
      );

      expect(response.statusCode).toBe(200);
      expect(response.body.publicShowtimes).toEqual([]);
      expect(response.body.privateScreenings).toEqual([]);
    });

    it("should return 401 when the user is not logged in", async () => {
      session = {};

      const response = await request(app).get(
        "/api/masterSchedule/admin/master-schedule",
      );

      expect(response.statusCode).toBe(401);
      expect(response.body.error).toMatch(/log in/i);

      expect(mockGetAdminShowtimesByDateRange).not.toHaveBeenCalled();
      expect(pool.query).not.toHaveBeenCalled();
    });

    it("should return 401 when the session has no user ID", async () => {
      session = {
        email: "admin@example.com",
        role: "admin",
      };

      const response = await request(app).get(
        "/api/masterSchedule/admin/master-schedule",
      );

      expect(response.statusCode).toBe(401);
      expect(response.body.error).toMatch(/log in/i);
    });

    it("should return 403 when a non-admin tries to access the schedule", async () => {
      session.role = "registered_user";

      const response = await request(app).get(
        "/api/masterSchedule/admin/master-schedule",
      );

      expect(response.statusCode).toBe(403);
      expect(response.body.error).toMatch(/administrator access required/i);

      expect(mockGetAdminShowtimesByDateRange).not.toHaveBeenCalled();
      expect(pool.query).not.toHaveBeenCalled();
    });

    it("should return 403 for a cashier", async () => {
      session.role = "cashier";

      const response = await request(app).get(
        "/api/masterSchedule/admin/master-schedule",
      );

      expect(response.statusCode).toBe(403);
    });

    it("should return 500 when fetching public showtimes fails", async () => {
      mockGetAdminShowtimesByDateRange.mockRejectedValue(
        new Error("Public showtimes database error"),
      );

      const response = await request(app).get(
        "/api/masterSchedule/admin/master-schedule",
      );

      expect(response.statusCode).toBe(500);
      expect(response.body.error).toBe("Public showtimes database error");

      expect(pool.query).not.toHaveBeenCalled();
    });

    it("should return 500 when fetching private screenings fails", async () => {
      mockGetAdminShowtimesByDateRange.mockResolvedValue([]);

      pool.query.mockRejectedValue(
        new Error("Private screenings database error"),
      );

      const response = await request(app).get(
        "/api/masterSchedule/admin/master-schedule",
      );

      expect(response.statusCode).toBe(500);
      expect(response.body.error).toContain(
        "Database query failed for private screenings",
      );
      expect(response.body.error).toContain(
        "Private screenings database error",
      );
    });
  });
});
