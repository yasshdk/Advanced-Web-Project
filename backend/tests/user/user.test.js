const request = require("supertest");
const express = require("express");

const mockGetUserEmail = jest.fn();
const mockGetUserBookings = jest.fn();
const mockCancelReservationGroup = jest.fn();
const mockCancelUserBooking = jest.fn();
const mockStripeRetrieve = jest.fn();
const mockStripeCreate = jest.fn();

jest.mock("stripe", () =>
  jest.fn(() => ({
    checkout: {
      sessions: {
        retrieve: mockStripeRetrieve,
        create: mockStripeCreate,
        expire: jest.fn(),
      },
    },
  })),
);

jest.mock("../../models/userModel", () => ({
  getUserEmail: mockGetUserEmail,
  getUserBookings: mockGetUserBookings,
  cancelReservationGroup: mockCancelReservationGroup,
  cancelUserBooking: mockCancelUserBooking,
}));

const createUserRouter = require("../../user/user");

describe("User API", () => {
  let app;
  let pool;
  let session;

  beforeEach(() => {
    jest.clearAllMocks();

    session = {
      userId: 3,
      email: "user@example.com",
      role: "registered_user",
    };

    pool = {
      query: jest.fn(),
      connect: jest.fn(),
    };

    app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      req.session = session;
      next();
    });

    app.use("/api/user", createUserRouter(pool));
  });

  describe("Authentication", () => {
    it("should reject requests without a logged-in user", async () => {
      session = {};

      const res = await request(app).get("/api/user/bookings");

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe("GET /bookings", () => {
    it("should return the user's bookings and loyalty information", async () => {
      mockGetUserEmail.mockResolvedValue({
        email: "user@example.com",
        loyalty_ticket_count: 5,
        loyalty_rewards_available: 1,
      });

      mockGetUserBookings.mockResolvedValue([
        { id: 1, seat_number: "10", status: "confirmed" },
      ]);

      const res = await request(app).get("/api/user/bookings");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.loyalty).toEqual({
        ticketCount: 5,
        rewardsAvailable: 1,
      });

      expect(mockGetUserEmail).toHaveBeenCalledWith(pool, 3);
      expect(mockGetUserBookings).toHaveBeenCalledWith(
        pool,
        3,
        "user@example.com",
      );
    });

    it("should return 500 when fetching bookings fails", async () => {
      mockGetUserEmail.mockRejectedValue(new Error("Database error"));

      const res = await request(app).get("/api/user/bookings");

      expect(res.statusCode).toBe(500);
      expect(res.body.success).toBe(false);
    });
  });

  describe("DELETE /reservations/:groupId", () => {
    it("should cancel a reservation group", async () => {
      mockCancelReservationGroup.mockResolvedValue(2);

      const res = await request(app).delete("/api/user/reservations/group-123");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.deletedSeats).toBe(2);
      expect(mockCancelReservationGroup).toHaveBeenCalledWith(
        pool,
        "group-123",
        3,
      );
    });

    it("should return 404 when the reservation group cannot be cancelled", async () => {
      mockCancelReservationGroup.mockResolvedValue(0);

      const res = await request(app).delete("/api/user/reservations/group-123");

      expect(res.statusCode).toBe(404);
    });

    it("should return 500 when cancellation fails", async () => {
      mockCancelReservationGroup.mockRejectedValue(new Error("Database error"));

      const res = await request(app).delete("/api/user/reservations/group-123");

      expect(res.statusCode).toBe(500);
    });
  });

  describe("DELETE /bookings/:bookingId", () => {
    it("should cancel an individual booking", async () => {
      mockCancelUserBooking.mockResolvedValue(true);

      const res = await request(app).delete("/api/user/bookings/10");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(mockCancelUserBooking).toHaveBeenCalledWith(pool, "10", 3);
    });

    it("should return 404 when the booking cannot be cancelled", async () => {
      mockCancelUserBooking.mockResolvedValue(false);

      const res = await request(app).delete("/api/user/bookings/10");

      expect(res.statusCode).toBe(404);
    });

    it("should return 500 when cancellation fails", async () => {
      mockCancelUserBooking.mockRejectedValue(new Error("Database error"));

      const res = await request(app).delete("/api/user/bookings/10");

      expect(res.statusCode).toBe(500);
    });
  });

  describe("POST /notifications", () => {
    it("should subscribe the user to movie notifications", async () => {
      const notification = { id: 1, user_id: 3, movie_id: 101 };

      pool.query.mockResolvedValue({
        rows: [notification],
      });

      const res = await request(app)
        .post("/api/user/notifications")
        .send({ movieId: 101 });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.notification).toEqual(notification);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO public.notifications"),
        [3, 101],
      );
    });

    it("should reject an invalid movie ID", async () => {
      const res = await request(app)
        .post("/api/user/notifications")
        .send({ movieId: "invalid" });

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });

    it("should return 404 when the movie does not exist", async () => {
      pool.query.mockRejectedValue({ code: "23503" });

      const res = await request(app)
        .post("/api/user/notifications")
        .send({ movieId: 101 });

      expect(res.statusCode).toBe(404);
    });

    it("should return 500 when subscribing fails", async () => {
      pool.query.mockRejectedValue(new Error("Database error"));

      const res = await request(app)
        .post("/api/user/notifications")
        .send({ movieId: 101 });

      expect(res.statusCode).toBe(500);
    });
  });

  describe("GET /notifications/movie/:movieId", () => {
    it("should return subscription information when subscribed", async () => {
      const notification = {
        id: 1,
        movie_id: 101,
        status: "pending",
      };

      pool.query.mockResolvedValue({ rows: [notification] });

      const res = await request(app).get("/api/user/notifications/movie/101");

      expect(res.statusCode).toBe(200);
      expect(res.body.subscribed).toBe(true);
      expect(res.body.notification).toEqual(notification);
    });

    it("should return subscribed false when no subscription exists", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      const res = await request(app).get("/api/user/notifications/movie/101");

      expect(res.statusCode).toBe(200);
      expect(res.body.subscribed).toBe(false);
      expect(res.body.notification).toBeNull();
    });

    it("should return subscribed false for a cancelled subscription", async () => {
      pool.query.mockResolvedValue({
        rows: [{ id: 1, movie_id: 101, status: "cancelled" }],
      });

      const res = await request(app).get("/api/user/notifications/movie/101");

      expect(res.statusCode).toBe(200);
      expect(res.body.subscribed).toBe(false);
    });

    it("should reject an invalid movie ID", async () => {
      const res = await request(app).get(
        "/api/user/notifications/movie/invalid",
      );

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });

    it("should return 500 when checking notifications fails", async () => {
      pool.query.mockRejectedValue(new Error("Database error"));

      const res = await request(app).get("/api/user/notifications/movie/101");

      expect(res.statusCode).toBe(500);
    });
  });

  describe("POST /reservations/:groupId/stripe-checkout", () => {
    it("should return 404 when the reservation group does not exist", async () => {
      const client = {
        query: jest.fn().mockResolvedValue({ rows: [] }),
        release: jest.fn(),
      };

      pool.connect.mockResolvedValue(client);

      const res = await request(app).post(
        "/api/user/reservations/group-123/stripe-checkout",
      );

      expect(res.statusCode).toBe(404);
      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
      expect(client.release).toHaveBeenCalled();
    });

    it("should return 409 when the reservation is not eligible for payment", async () => {
      const client = {
        query: jest
          .fn()
          .mockResolvedValueOnce({})
          .mockResolvedValueOnce({
            rows: [
              {
                status: "confirmed",
                payment_id: 10,
                showtime_id: 1,
                total_price: 20,
                customer_email: "user@example.com",
              },
            ],
          })
          .mockResolvedValueOnce({}),
        release: jest.fn(),
      };

      pool.connect.mockResolvedValue(client);

      const res = await request(app).post(
        "/api/user/reservations/group-123/stripe-checkout",
      );

      expect(res.statusCode).toBe(409);
      expect(client.release).toHaveBeenCalled();
    });
  });
});
