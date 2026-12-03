const request = require("supertest");
const express = require("express");

const createAuditoriumsRouter = require("../../routes/auditoriums");

describe("Auditoriums API", () => {
  let app;
  let pool;

  beforeEach(() => {
    pool = {
      query: jest.fn(),
    };

    app = express();
    app.use(express.json());
    app.use("/api/auditoriums", createAuditoriumsRouter(pool));
  });

  describe("GET /api/auditoriums", () => {
    it("should return all auditoriums ordered by name", async () => {
      const auditoriums = [
        { id: "oulu-pohjola", name: "Oulu Pohjola", capacity: 100 },
        { id: "tampere-koski", name: "Tampere Koski", capacity: 120 },
      ];

      pool.query.mockResolvedValue({
        rows: auditoriums,
      });

      const response = await request(app).get("/api/auditoriums");

      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual(auditoriums);

      expect(pool.query).toHaveBeenCalledWith(
        "SELECT id, name, capacity FROM auditoriums ORDER BY name ASC",
      );
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    it("should return an empty array when no auditoriums exist", async () => {
      pool.query.mockResolvedValue({
        rows: [],
      });

      const response = await request(app).get("/api/auditoriums");

      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual([]);
    });

    it("should return 500 when the database query fails", async () => {
      pool.query.mockRejectedValue(new Error("Database connection failed"));

      const response = await request(app).get("/api/auditoriums");

      expect(response.statusCode).toBe(500);
      expect(response.body).toEqual({
        error: "Failed to fetch auditoriums",
      });
    });
  });
});
