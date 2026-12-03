const request = require("supertest");
const express = require("express");

const mockQuery = jest.fn();

const createMockAgeVerificationRouter = require("../../routes/mock");

describe("Mock Age Verification API", () => {
  let app;
  let pool;
  let session;

  beforeEach(() => {
    jest.clearAllMocks();

    pool = {
      query: mockQuery,
    };

    session = {};

    app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      req.session = session;
      next();
    });

    app.use("/api/mock", createMockAgeVerificationRouter(pool));
  });

  it("should verify a customer who meets the age requirement", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          finnish_certification: 16,
          requires_age_verification: true,
        },
      ],
    });

    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 550,
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.verified).toBe(true);
    expect(res.body.requiredAge).toBe(16);
    expect(res.body.message).toMatch(/successful/i);

    expect(session.ageVerifications[550].verified).toBe(true);
    expect(session.ageVerifications[550].requiredAge).toBe(16);
    expect(session.ageVerifications[550].verifiedAt).toEqual(
      expect.any(Number),
    );

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("FROM movies"),
      [550],
    );
  });

  it("should verify a customer for an 18+ movie", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          finnish_certification: 18,
          requires_age_verification: true,
        },
      ],
    });

    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 123,
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.requiredAge).toBe(18);
    expect(session.ageVerifications[123].verified).toBe(true);
  });

  it("should reject a customer who does not meet the age requirement", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          finnish_certification: 16,
          requires_age_verification: true,
        },
      ],
    });

    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 550,
      meetsAgeRequirement: false,
    });

    expect(res.statusCode).toBe(403);
    expect(res.body.verified).toBe(false);
    expect(res.body.requiredAge).toBe(16);
    expect(res.body.message).toMatch(/16/i);

    expect(session.ageVerifications[550].verified).toBe(false);
    expect(session.ageVerifications[550].verifiedAt).toBeNull();
  });

  it("should accept a movie that does not require age verification", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          finnish_certification: null,
          requires_age_verification: false,
        },
      ],
    });

    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 550,
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.verified).toBe(true);
    expect(res.body.requiredAge).toBeNull();
    expect(res.body.message).toMatch(/not required/i);

    expect(session.ageVerifications).toBeUndefined();
  });

  it("should reject a missing movie ID", async () => {
    const res = await request(app).post("/api/mock/age-verification").send({
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.verified).toBe(false);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("should reject an invalid movie ID", async () => {
    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: "invalid",
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("should reject a zero movie ID", async () => {
    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 0,
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(400);
  });

  it("should reject a non-integer movie ID", async () => {
    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 550.5,
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(400);
  });

  it("should reject a missing age declaration", async () => {
    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 550,
    });

    expect(res.statusCode).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("should reject a non-boolean age declaration", async () => {
    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 550,
      meetsAgeRequirement: "yes",
    });

    expect(res.statusCode).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("should return 404 when the movie does not exist", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [],
    });

    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 999,
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(404);
    expect(res.body.verified).toBe(false);
    expect(res.body.message).toMatch(/movie not found/i);
  });

  it("should reject an unsupported age classification", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          finnish_certification: 12,
          requires_age_verification: true,
        },
      ],
    });

    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 550,
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.verified).toBe(false);
    expect(res.body.message).toMatch(/invalid movie age classification/i);
  });

  it("should return 500 if the database query fails", async () => {
    mockQuery.mockRejectedValueOnce(new Error("Database unavailable"));

    const res = await request(app).post("/api/mock/age-verification").send({
      movieId: 550,
      meetsAgeRequirement: true,
    });

    expect(res.statusCode).toBe(500);
    expect(res.body.verified).toBe(false);
    expect(res.body.message).toMatch(/verification failed/i);
  });
});
