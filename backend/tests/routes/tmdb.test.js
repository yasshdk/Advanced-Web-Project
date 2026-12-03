const request = require("supertest");
const express = require("express");

jest.mock("../../models/movieModel", () => ({
  importApprovedMovie: jest.fn(),
  getApprovedMoviesByCategory: jest.fn(),
  getApprovedMovieByTmdbId: jest.fn(),
  getAllImportedMovies: jest.fn(),
  updateMovieStatus: jest.fn(),
}));

const movieModel = require("../../models/movieModel");
const createTmdbRouter = require("../../routes/tmdb");

describe("TMDB Movie Routes", () => {
  let app;
  let mockPool;
  let originalFetch;

  beforeAll(() => {
    if (!process.env.TMDB_KEY) {
      throw new Error("TMDB_KEY environment variable is missing.");
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();

    originalFetch = global.fetch;
    global.fetch = jest.fn();

    mockPool = { query: jest.fn() };

    app = express();
    app.use(express.json());

    // Mock authenticated admin session
    app.use((req, res, next) => {
      req.session = {
        userId: 1,
        role: "admin",
      };
      next();
    });

    app.use("/api/movies", createTmdbRouter(mockPool));
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe("GET /api/movies/now-playing", () => {
    it("should return approved on-screen movies from the database", async () => {
      const movies = [{ tmdb_id: 101, title: "Approved Movie" }];

      movieModel.getApprovedMoviesByCategory.mockResolvedValue(movies);

      const res = await request(app).get("/api/movies/now-playing");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual([
        {
          ...movies[0],
          finnish_certification: null,
        },
      ]);

      expect(movieModel.getApprovedMoviesByCategory).toHaveBeenCalledWith(
        mockPool,
        "on-screen",
      );

      expect(global.fetch).toHaveBeenCalledWith(
        "https://api.themoviedb.org/3/movie/101/release_dates",
        expect.objectContaining({
          headers: expect.objectContaining({
            accept: "application/json",
          }),
        }),
      );
    });

    it("should return 500 if the database query fails", async () => {
      movieModel.getApprovedMoviesByCategory.mockRejectedValue(
        new Error("Database unavailable"),
      );

      const res = await request(app).get("/api/movies/now-playing");

      expect(res.statusCode).toBe(500);
      expect(res.body).toHaveProperty("error", "Failed to fetch movies.");
    });
  });

  describe("GET /api/movies/upcoming", () => {
    it("should return approved upcoming movies from the database", async () => {
      const movies = [{ tmdb_id: 202, title: "Approved Upcoming Movie" }];

      movieModel.getApprovedMoviesByCategory.mockResolvedValue(movies);

      const res = await request(app).get("/api/movies/upcoming");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual([
        {
          ...movies[0],
          finnish_certification: null,
        },
      ]);

      expect(movieModel.getApprovedMoviesByCategory).toHaveBeenCalledWith(
        mockPool,
        "upcoming",
      );
    });
  });

  describe("GET /api/movies/admin/candidates/now-playing", () => {
    it("should fetch candidate movies from TMDB for an admin", async () => {
      const candidates = [{ id: 101, title: "TMDB Candidate" }];

      global.fetch.mockResolvedValue({
        ok: true,
        json: async () => ({ results: candidates }),
      });

      const res = await request(app).get(
        "/api/movies/admin/candidates/now-playing",
      );

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual([
        {
          ...candidates[0],
          finnish_certification: null,
          kavi_data: null,
        },
      ]);
      expect(global.fetch).toHaveBeenCalled();
    });
  });

  describe("POST /api/movies/admin/import", () => {
    it("should import a movie only when the admin explicitly requests it", async () => {
      const tmdbMovie = {
        id: 101,
        title: "Selected Movie",
        release_date: "2026-01-01",
        runtime: 120,
      };

      const importedMovie = {
        movie: { tmdb_id: 101, title: "Selected Movie" },
        pricing: { finalPrice: 12.5 },
      };

      global.fetch.mockResolvedValue({
        ok: true,
        json: async () => tmdbMovie,
      });

      movieModel.importApprovedMovie.mockResolvedValue(importedMovie);

      const res = await request(app).post("/api/movies/admin/import").send({
        tmdbId: 101,
        category: "on-screen",
        originalPrice: 12.5,
        increaseEnabled: false,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);

      expect(movieModel.importApprovedMovie).toHaveBeenCalledWith(
        mockPool,
        tmdbMovie,
        "on-screen",
        12.5,
        false,
      );
    });
  });

  describe("GET /api/movies/movie/:id", () => {
    it("should reject a movie that has not been approved", async () => {
      movieModel.getApprovedMovieByTmdbId.mockResolvedValue(null);

      const res = await request(app).get("/api/movies/movie/101");

      expect(res.statusCode).toBe(404);
      expect(res.body.message).toBe(
        "This movie has not been approved by the cinema.",
      );
    });
  });
});
