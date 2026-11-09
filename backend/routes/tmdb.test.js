// Add these at the top of your test file or inside your describe blocks:
let originalWarn;
let originalError;

beforeAll(() => {
  // Save original console functions
  originalWarn = console.warn;
  originalError = console.error;

  // Silence them during tests
  console.warn = jest.fn();
  console.error = jest.fn();
});

afterAll(() => {
  // Restore original console functions after all tests finish
  console.warn = originalWarn;
  console.error = originalError;
});

const request = require("supertest");
const express = require("express");

// 1. Adjusted path: go up one level (..) to backend/, then into models/
jest.mock("../models/movieModel", () => ({
  saveMovieToDB: jest.fn().mockResolvedValue(true),
}));

// 2. Adjusted path: tmdb.js is in the same folder now (.)
const createTmdbRouter = require("./tmdb");

describe("TMDB Movie Routes", () => {
  let app;
  let mockPool;

  beforeEach(() => {
    jest.clearAllMocks();

    mockPool = {
      query: jest.fn(),
    };

    app = express();
    app.use(express.json());
    app.use("/api/movies", createTmdbRouter(mockPool));
  });

  describe("GET /api/movies/now-playing", () => {
    it("should fetch movies from TMDB successfully and return them", async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          results: [
            { id: 101, title: "Test Movie 1", release_date: "2026-01-01" },
          ],
        }),
      });

      const res = await request(app).get("/api/movies/now-playing");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual([
        { id: 101, title: "Test Movie 1", release_date: "2026-01-01" },
      ]);
    });

    it("should fallback to database query if TMDB fails", async () => {
      global.fetch = jest.fn().mockRejectedValue(new Error("TMDB Down"));

      mockPool.query.mockResolvedValueOnce({
        rows: [
          { tmdb_id: 101, title: "Cached Movie", release_date: "2025-12-01" },
        ],
      });

      const res = await request(app).get("/api/movies/now-playing");

      expect(res.statusCode).toBe(200);
      expect(res.body[0].title).toBe("Cached Movie");
      expect(mockPool.query).toHaveBeenCalledWith(
        "SELECT * FROM movies ORDER BY release_date DESC",
      );
    });

    it("should return 503 if both TMDB and database fallback fail", async () => {
      global.fetch = jest.fn().mockRejectedValue(new Error("TMDB Down"));
      mockPool.query.mockRejectedValue(new Error("DB Down"));

      const res = await request(app).get("/api/movies/now-playing");

      expect(res.statusCode).toBe(503);
      expect(res.body).toHaveProperty("error", "Critical System Outage");
    });
  });

  describe("GET /api/movies/upcoming", () => {
    it("should return upcoming movies from TMDB", async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          results: [{ id: 202, title: "Upcoming Movie" }],
        }),
      });

      const res = await request(app).get("/api/movies/upcoming");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual([{ id: 202, title: "Upcoming Movie" }]);
    });
  });
});
