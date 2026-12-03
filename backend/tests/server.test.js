const request = require("supertest");

// Shared mock for PostgreSQL queries.
const mockQuery = jest.fn();

jest.mock("pg", () => ({
  Pool: jest.fn(() => ({
    query: mockQuery,
  })),
}));

const app = require("../server");

describe("Backend Server", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  describe("GET /", () => {
    it("should return Hello World and successful database status", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ now: new Date().toISOString() }],
      });

      const res = await request(app).get("/");

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty("message", "Hello World from Backend!");
      expect(res.body.database).toContain("Database connected successfully at");

      expect(mockQuery).toHaveBeenCalledWith("SELECT NOW()");
    });

    it("should return database error status when PostgreSQL fails", async () => {
      mockQuery.mockRejectedValueOnce(new Error("Database unavailable"));

      const res = await request(app).get("/");

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty("message", "Hello World from Backend!");
      expect(res.body.database).toContain("Database connection error:");

      expect(mockQuery).toHaveBeenCalledWith("SELECT NOW()");
    });
  });
});
