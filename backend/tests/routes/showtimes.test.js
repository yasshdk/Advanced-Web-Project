const request = require("supertest");
const express = require("express");

jest.mock("../../models/showtimeModel", () => ({
  getShowtimesByMovieId: jest.fn(),
  getEnabledMoviesForScheduling: jest.fn(),
  getAuditoriums: jest.fn(),
  getAdminShowtimesByDateRange: jest.fn(),
  createShowtime: jest.fn(),
  deleteShowtime: jest.fn(),
}));

jest.mock("../../services/ShowtimeRules", () => ({
  getSchedulingDateRange: jest.fn(),
  validateShowtimeInput: jest.fn(),
}));

jest.mock("../../services/PricingRules", () => ({
  calculateTicketPrice: jest.fn(),
}));

const showtimeModel = require("../../models/showtimeModel");
const showtimeRules = require("../../services/ShowtimeRules");
const pricingRules = require("../../services/PricingRules");
const createShowtimesRouter = require("../../routes/showtimes");

let app;
let pool;

const adminSession = {
  userId: 1,
  role: "admin",
};

const movie = {
  tmdb_id: 123,
  runtime_minutes: 120,
  original_price: 12,
  price_increase_enabled: false,
};

const sampleShowtime = {
  id: 10,
  movie_id: 123,
  auditorium_id: "oulu-pohjola",
  show_date: "2026-12-20",
  start_time: "18:00",
};

function setupApp(session = adminSession) {
  pool = {};

  app = express();
  app.use(express.json());

  app.use((req, res, next) => {
    req.session = session;
    next();
  });

  app.use("/api/showtimes", createShowtimesRouter(pool));
}

beforeEach(() => {
  jest.clearAllMocks();
  setupApp();

  showtimeModel.getShowtimesByMovieId.mockResolvedValue([sampleShowtime]);

  showtimeModel.getEnabledMoviesForScheduling.mockResolvedValue([movie]);

  showtimeModel.getAuditoriums.mockResolvedValue([
    { id: "oulu-pohjola", name: "Oulu Pohjola" },
  ]);

  showtimeModel.getAdminShowtimesByDateRange.mockResolvedValue([
    sampleShowtime,
  ]);

  showtimeRules.getSchedulingDateRange.mockReturnValue({
    firstDate: "2026-12-03",
    lastDate: "2026-12-18",
  });

  showtimeRules.validateShowtimeInput.mockResolvedValue({
    endsAt: "20:15",
  });

  pricingRules.calculateTicketPrice.mockReturnValue({
    finalPrice: 12,
  });

  showtimeModel.createShowtime.mockResolvedValue(sampleShowtime);

  showtimeModel.deleteShowtime.mockResolvedValue({
    deleted: true,
    notFound: false,
    hasBookings: false,
    hasPrivateRequest: false,
  });
});

describe("Showtimes API", () => {
  describe("GET /movie/:movieId", () => {
    it("should return showtimes for a valid movie", async () => {
      const res = await request(app).get("/api/showtimes/movie/123");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual([sampleShowtime]);

      expect(showtimeModel.getShowtimesByMovieId).toHaveBeenCalledWith(
        pool,
        "123",
        null,
      );
    });

    it("should filter showtimes by auditorium", async () => {
      const res = await request(app).get(
        "/api/showtimes/movie/123?auditorium=oulu-pohjola",
      );

      expect(res.statusCode).toBe(200);

      expect(showtimeModel.getShowtimesByMovieId).toHaveBeenCalledWith(
        pool,
        "123",
        "oulu-pohjola",
      );
    });

    it("should reject an invalid movie ID", async () => {
      const res = await request(app).get("/api/showtimes/movie/abc");

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe("Invalid movie ID.");

      expect(showtimeModel.getShowtimesByMovieId).not.toHaveBeenCalled();
    });

    it("should return 500 if fetching showtimes fails", async () => {
      showtimeModel.getShowtimesByMovieId.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app).get("/api/showtimes/movie/123");

      expect(res.statusCode).toBe(500);
      expect(res.body.error).toBe("Failed to fetch showtimes.");
    });
  });

  describe("Admin authentication", () => {
    it("should reject users who are not logged in", async () => {
      setupApp(null);

      const res = await request(app).get("/api/showtimes/admin/movies");

      expect(res.statusCode).toBe(401);
      expect(res.body.error).toBe("Please log in to continue.");
    });

    it("should reject users without admin permissions", async () => {
      setupApp({
        userId: 2,
        role: "cashier",
      });

      const res = await request(app).get("/api/showtimes/admin/movies");

      expect(res.statusCode).toBe(403);
      expect(res.body.error).toBe("Administrator access required.");
    });
  });

  describe("GET /admin/movies", () => {
    it("should return enabled movies", async () => {
      const res = await request(app).get("/api/showtimes/admin/movies");

      expect(res.statusCode).toBe(200);
      expect(res.body.movies).toEqual([movie]);

      expect(showtimeModel.getEnabledMoviesForScheduling).toHaveBeenCalledWith(
        pool,
      );
    });

    it("should return 500 if fetching movies fails", async () => {
      showtimeModel.getEnabledMoviesForScheduling.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app).get("/api/showtimes/admin/movies");

      expect(res.statusCode).toBe(500);
    });
  });

  describe("GET /admin/auditoriums", () => {
    it("should return available auditoriums", async () => {
      const res = await request(app).get("/api/showtimes/admin/auditoriums");

      expect(res.statusCode).toBe(200);
      expect(res.body.auditoriums).toHaveLength(1);
    });

    it("should return 500 if fetching auditoriums fails", async () => {
      showtimeModel.getAuditoriums.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app).get("/api/showtimes/admin/auditoriums");

      expect(res.statusCode).toBe(500);
    });
  });

  describe("GET /admin/calendar", () => {
    it("should return the scheduling calendar", async () => {
      const res = await request(app).get("/api/showtimes/admin/calendar");

      expect(res.statusCode).toBe(200);

      expect(res.body.dateRange).toEqual({
        firstDate: "2026-12-03",
        lastDate: "2026-12-18",
      });

      expect(res.body.showtimes).toEqual([sampleShowtime]);

      expect(showtimeModel.getAdminShowtimesByDateRange).toHaveBeenCalledWith(
        pool,
        "2026-12-03",
        "2026-12-18",
      );
    });

    it("should return 500 if calendar fetching fails", async () => {
      showtimeModel.getAdminShowtimesByDateRange.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app).get("/api/showtimes/admin/calendar");

      expect(res.statusCode).toBe(500);
    });
  });

  describe("DELETE /admin/:showtimeId", () => {
    it("should delete a showtime successfully", async () => {
      const res = await request(app).delete("/api/showtimes/admin/10");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);

      expect(showtimeModel.deleteShowtime).toHaveBeenCalledWith(pool, 10);
    });

    it("should reject an invalid showtime ID", async () => {
      const res = await request(app).delete("/api/showtimes/admin/abc");

      expect(res.statusCode).toBe(400);

      expect(showtimeModel.deleteShowtime).not.toHaveBeenCalled();
    });

    it("should return 404 when the showtime does not exist", async () => {
      showtimeModel.deleteShowtime.mockResolvedValue({
        notFound: true,
      });

      const res = await request(app).delete("/api/showtimes/admin/999");

      expect(res.statusCode).toBe(404);
    });

    it("should prevent deleting a showtime linked to a private request", async () => {
      showtimeModel.deleteShowtime.mockResolvedValue({
        hasPrivateRequest: true,
      });

      const res = await request(app).delete("/api/showtimes/admin/10");

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/private screening request/i);
    });

    it("should prevent deleting a showtime with bookings", async () => {
      showtimeModel.deleteShowtime.mockResolvedValue({
        hasBookings: true,
      });

      const res = await request(app).delete("/api/showtimes/admin/10");

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/existing bookings/i);
    });

    it("should return 500 if deletion fails", async () => {
      showtimeModel.deleteShowtime.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app).delete("/api/showtimes/admin/10");

      expect(res.statusCode).toBe(500);
    });
  });

  describe("POST /admin", () => {
    const validShowtime = {
      movieId: 123,
      auditoriumId: "oulu-pohjola",
      showDate: "2026-12-20",
      startTime: "18:00",
    };

    it("should create a public showtime successfully", async () => {
      const res = await request(app)
        .post("/api/showtimes/admin")
        .send(validShowtime);

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.showtime).toEqual(sampleShowtime);

      expect(showtimeModel.createShowtime).toHaveBeenCalledWith(
        pool,
        expect.objectContaining({
          movieId: 123,
          auditoriumId: "oulu-pohjola",
          screeningType: "public",
          privateScreeningRequestId: null,
        }),
      );
    });

    it("should create a private showtime with a request ID", async () => {
      const res = await request(app)
        .post("/api/showtimes/admin")
        .send({
          ...validShowtime,
          isPrivate: true,
          privateScreeningRequestId: 15,
        });

      expect(res.statusCode).toBe(201);

      expect(showtimeModel.createShowtime).toHaveBeenCalledWith(
        pool,
        expect.objectContaining({
          screeningType: "private",
          privateScreeningRequestId: 15,
        }),
      );
    });

    it("should reject an invalid private screening flag", async () => {
      const res = await request(app)
        .post("/api/showtimes/admin")
        .send({
          ...validShowtime,
          isPrivate: "yes",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/true or false/i);
    });

    it("should reject a private request ID for a public showtime", async () => {
      const res = await request(app)
        .post("/api/showtimes/admin")
        .send({
          ...validShowtime,
          privateScreeningRequestId: 15,
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/private screening request/i);
    });

    it("should reject an invalid private screening request ID", async () => {
      const res = await request(app)
        .post("/api/showtimes/admin")
        .send({
          ...validShowtime,
          isPrivate: true,
          privateScreeningRequestId: -1,
        });

      expect(res.statusCode).toBe(400);
    });

    it("should reject an invalid movie ID", async () => {
      const res = await request(app)
        .post("/api/showtimes/admin")
        .send({
          ...validShowtime,
          movieId: "abc",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/valid movie/i);
    });

    it("should reject a missing auditorium", async () => {
      const res = await request(app)
        .post("/api/showtimes/admin")
        .send({
          ...validShowtime,
          auditoriumId: "",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/select an auditorium/i);
    });

    it("should return 404 when the movie is not enabled", async () => {
      showtimeModel.getEnabledMoviesForScheduling.mockResolvedValue([]);

      const res = await request(app)
        .post("/api/showtimes/admin")
        .send(validShowtime);

      expect(res.statusCode).toBe(404);
      expect(showtimeModel.createShowtime).not.toHaveBeenCalled();
    });

    it("should return a scheduling validation error", async () => {
      showtimeRules.validateShowtimeInput.mockRejectedValue(
        Object.assign(new Error("Invalid screening date."), {
          status: 400,
        }),
      );

      const res = await request(app)
        .post("/api/showtimes/admin")
        .send(validShowtime);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe("Invalid screening date.");
    });

    it("should return 409 when the auditorium schedule overlaps", async () => {
      showtimeModel.createShowtime.mockRejectedValue(
        Object.assign(new Error("Overlap"), {
          code: "23P01",
        }),
      );

      const res = await request(app)
        .post("/api/showtimes/admin")
        .send(validShowtime);

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/already has a showtime/i);
    });

    it("should return 400 for an invalid auditorium foreign key", async () => {
      showtimeModel.createShowtime.mockRejectedValue(
        Object.assign(new Error("Invalid auditorium"), {
          code: "23503",
        }),
      );

      const res = await request(app)
        .post("/api/showtimes/admin")
        .send(validShowtime);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/auditorium is invalid/i);
    });

    it("should return 500 for an unexpected creation error", async () => {
      showtimeModel.createShowtime.mockRejectedValue(
        new Error("Unexpected error"),
      );

      const res = await request(app)
        .post("/api/showtimes/admin")
        .send(validShowtime);

      expect(res.statusCode).toBe(500);
    });
  });
});
