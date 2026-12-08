const request = require("supertest");
const express = require("express");

const mockGetDetailedBookingsByShowtimeId = jest.fn();
const mockCreateBooking = jest.fn();
const mockValidateSeatsForShowtime = jest.fn();
const mockCreateReservation = jest.fn();
const mockGetShowtimeDateTime = jest.fn();
const mockGetShowtimeCapacity = jest.fn();
const mockDeleteReservationsByGroup = jest.fn();
const mockGetUnpaidReservationCount = jest.fn();

const mockValidateReservationTiming = jest.fn();
const mockHasOrphanSeatViolation = jest.fn();
const mockGetSeatHoldExpiration = jest.fn();
const mockGetCheckoutHoldExpiration = jest.fn();
const mockGetMaxSeatsPerBooking = jest.fn();
const mockGetSeatHoldDuration = jest.fn();
const mockGetCheckoutHoldDuration = jest.fn();

const mockStripeRetrieve = jest.fn();

jest.mock("../../models/bookingModel", () => ({
  getDetailedBookingsByShowtimeId: mockGetDetailedBookingsByShowtimeId,
  createBooking: mockCreateBooking,
  validateSeatsForShowtime: mockValidateSeatsForShowtime,
  createReservation: mockCreateReservation,
  getShowtimeDateTime: mockGetShowtimeDateTime,
  getShowtimeCapacity: mockGetShowtimeCapacity,
  deleteReservationsByGroup: mockDeleteReservationsByGroup,
  getUnpaidReservationCount: mockGetUnpaidReservationCount,
}));

jest.mock("../../services/BookingRules", () => ({
  validateReservationTiming: mockValidateReservationTiming,
  hasOrphanSeatViolation: mockHasOrphanSeatViolation,
  SEAT_HOLD_DURATION_MINUTES: 3,
  getSeatHoldExpiration: mockGetSeatHoldExpiration,
  CHECKOUT_HOLD_EXTENSION_MINUTES: 10,
  getCheckoutHoldExpiration: mockGetCheckoutHoldExpiration,
  getMaxSeatsPerBooking: mockGetMaxSeatsPerBooking,
  getSeatHoldDuration: mockGetSeatHoldDuration,
  getCheckoutHoldDuration: mockGetCheckoutHoldDuration,
}));

jest.mock("stripe", () =>
  jest.fn(() => ({
    checkout: {
      sessions: {
        retrieve: mockStripeRetrieve,
      },
    },
  })),
);

const createBookingsRouter = require("../../routes/bookings");

describe("Bookings API", () => {
  let app;
  let pool;
  let client;
  let session;

  beforeEach(() => {
    jest.clearAllMocks();

    mockGetSeatHoldDuration.mockResolvedValue(3);
    mockGetCheckoutHoldDuration.mockResolvedValue(10);

    mockGetSeatHoldExpiration.mockReturnValue(
      new Date("2026-12-03T12:03:00.000Z"),
    );

    mockGetCheckoutHoldExpiration.mockReturnValue(
      new Date("2026-12-03T12:13:00.000Z"),
    );

    session = {
      userId: 1,
      email: "customer@example.com",
      role: "registered_user",
    };

    client = {
      query: jest.fn(),
      release: jest.fn(),
    };

    pool = {
      query: jest.fn(),
      connect: jest.fn().mockResolvedValue(client),
    };

    app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      req.session = session;
      next();
    });

    app.use("/api/bookings", createBookingsRouter(pool));

    mockGetMaxSeatsPerBooking.mockResolvedValue(6);
    mockGetShowtimeCapacity.mockResolvedValue(100);
    mockHasOrphanSeatViolation.mockReturnValue(false);
    mockValidateReservationTiming.mockReturnValue(undefined);

    mockGetShowtimeDateTime.mockResolvedValue(
      new Date("2027-01-01T18:00:00.000Z"),
    );

    mockGetUnpaidReservationCount.mockResolvedValue(0);
  });

  // --------------------------------------------------
  // GET /showtime/:showtimeId
  // --------------------------------------------------

  describe("GET /api/bookings/showtime/:showtimeId", () => {
    it("should return detailed bookings for a showtime", async () => {
      const bookings = [
        { seat_number: 12, status: "confirmed" },
        { seat_number: 13, status: "reserved" },
      ];

      mockGetDetailedBookingsByShowtimeId.mockResolvedValue(bookings);

      const response = await request(app).get("/api/bookings/showtime/5");

      expect(response.statusCode).toBe(200);
      expect(response.body.bookings).toEqual(bookings);
      expect(response.body.seatHoldDuration).toBe(3);

      expect(mockGetDetailedBookingsByShowtimeId).toHaveBeenCalledWith(
        pool,
        "5",
        1,
        null,
      );
    });

    it("should create a guest session when a guest checks bookings", async () => {
      session = {
        role: "guest",
      };

      mockGetDetailedBookingsByShowtimeId.mockResolvedValue([]);

      const response = await request(app).get("/api/bookings/showtime/5");

      expect(response.statusCode).toBe(200);
      expect(session.guestSessionId).toBeDefined();

      expect(mockGetDetailedBookingsByShowtimeId).toHaveBeenCalledWith(
        pool,
        "5",
        null,
        session.guestSessionId,
      );
    });

    it("should return 500 when retrieving bookings fails", async () => {
      mockGetDetailedBookingsByShowtimeId.mockRejectedValue(
        new Error("Database error"),
      );

      const response = await request(app).get("/api/bookings/showtime/5");

      expect(response.statusCode).toBe(500);
      expect(response.body.error).toMatch(/failed to fetch bookings/i);
    });
  });

  // --------------------------------------------------
  // POST /hold
  // --------------------------------------------------

  describe("POST /api/bookings/hold", () => {
    it("should reject a missing showtime ID", async () => {
      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ seatNumbers: [12] });

      expect(response.statusCode).toBe(400);
      expect(response.body.message).toMatch(/valid seat numbers/i);
    });

    it("should reject an empty seat selection", async () => {
      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [] });

      expect(response.statusCode).toBe(400);
    });

    it("should reject seat 11 because it is reserved for staff", async () => {
      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [11] });

      expect(response.statusCode).toBe(400);
      expect(response.body.message).toMatch(/seat 11 is reserved/i);
    });

    it("should reject duplicate seats", async () => {
      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [12, 12] });

      expect(response.statusCode).toBe(400);
    });

    it("should reject invalid seat numbers", async () => {
      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [0, -1] });

      expect(response.statusCode).toBe(400);
    });

    it("should reject more seats than the configured customer limit", async () => {
      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [1, 2, 3, 4, 5, 6, 7] });

      expect(response.statusCode).toBe(400);
      expect(response.body.message).toMatch(/maximum of 6 seats/i);
    });

    it("should return 404 when the showtime does not exist", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // Showtime
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [12] });

      expect(response.statusCode).toBe(404);
      expect(response.body.message).toMatch(/showtime not found/i);
      expect(client.release).toHaveBeenCalled();
    });

    it("should return 409 when a seat is already occupied", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 5 }] }) // Showtime
        .mockResolvedValueOnce({ rows: [] }) // Delete expired
        .mockResolvedValueOnce({ rows: [] }) // Existing holds
        .mockResolvedValueOnce({ rows: [{ seat_number: 12 }] }) // Occupied
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [12] });

      expect(response.statusCode).toBe(409);
      expect(response.body.unavailableSeats).toEqual([12]);
    });

    it("should return 500 when the database connection fails", async () => {
      pool.connect.mockRejectedValue(new Error("Database unavailable"));

      const response = await request(app)
        .post("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [12] });

      expect(response.statusCode).toBe(500);
      expect(response.body.message).toMatch(/failed to hold seats/i);
    });
  });

  // --------------------------------------------------
  // DELETE /hold
  // --------------------------------------------------

  describe("DELETE /api/bookings/hold", () => {
    it("should reject invalid seat data", async () => {
      const response = await request(app)
        .delete("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [12, 12] });

      expect(response.statusCode).toBe(400);
    });

    it("should release temporary holds successfully", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{ seat_number: 12 }, { seat_number: 13 }],
        }) // DELETE
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const response = await request(app)
        .delete("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [12, 13] });

      expect(response.statusCode).toBe(200);
      expect(response.body.releasedSeats).toEqual([12, 13]);
      expect(response.body.releasedCount).toBe(2);
      expect(client.release).toHaveBeenCalled();
    });

    it("should return 500 when releasing holds fails", async () => {
      pool.connect.mockRejectedValue(new Error("Database unavailable"));

      const response = await request(app)
        .delete("/api/bookings/hold")
        .send({ showtimeId: 5, seatNumbers: [12] });

      expect(response.statusCode).toBe(500);
      expect(response.body.message).toMatch(/failed to release/i);
    });
  });

  // --------------------------------------------------
  // POST /reservations
  // --------------------------------------------------

  describe("POST /api/bookings/reservations", () => {
    it("should return 401 when the customer is not logged in", async () => {
      session = {};

      const response = await request(app)
        .post("/api/bookings/reservations")
        .send({ showtimeId: 5, seatNumbers: [12] });

      expect(response.statusCode).toBe(401);
      expect(response.body.error).toMatch(/log in/i);
    });

    it("should reject invalid seat selections", async () => {
      const response = await request(app)
        .post("/api/bookings/reservations")
        .send({ showtimeId: 5, seatNumbers: [12, 12] });

      expect(response.statusCode).toBe(400);
    });

    it("should return 409 when a seat is already unavailable", async () => {
      mockValidateSeatsForShowtime.mockRejectedValue(
        Object.assign(new Error("Seat unavailable"), { code: "23505" }),
      );

      const response = await request(app)
        .post("/api/bookings/reservations")
        .send({ showtimeId: 5, seatNumbers: [12] });

      expect(response.statusCode).toBe(409);
      expect(response.body.error).toMatch(/seats have just been reserved/i);
    });

    it("should return 400 when reservation timing validation fails", async () => {
      mockValidateReservationTiming.mockImplementation(() => {
        throw Object.assign(new Error("Reservation cutoff has passed"), {
          statusCode: 400,
        });
      });

      const response = await request(app)
        .post("/api/bookings/reservations")
        .send({ showtimeId: 5, seatNumbers: [12] });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/reservation cutoff/i);
    });
  });

  // --------------------------------------------------
  // POST /confirm
  // --------------------------------------------------

  describe("POST /api/bookings/confirm", () => {
    it("should reject a missing Stripe session ID", async () => {
      const response = await request(app)
        .post("/api/bookings/confirm")
        .send({});

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/session id is required/i);
      expect(mockStripeRetrieve).not.toHaveBeenCalled();
    });

    it("should reject a payment that has not been completed", async () => {
      mockStripeRetrieve.mockResolvedValue({
        mode: "payment",
        payment_status: "unpaid",
      });

      const response = await request(app)
        .post("/api/bookings/confirm")
        .send({ sessionId: "cs_test_123" });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/payment has not been completed/i);
    });

    it("should reject missing reservation metadata", async () => {
      mockStripeRetrieve.mockResolvedValue({
        mode: "payment",
        payment_status: "paid",
        metadata: {},
      });

      const response = await request(app)
        .post("/api/bookings/confirm")
        .send({ sessionId: "cs_test_123" });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/missing showtime/i);
    });

    it("should return 404 when the reservation group does not exist", async () => {
      mockStripeRetrieve.mockResolvedValue({
        mode: "payment",
        payment_status: "paid",
        payment_intent: "pi_test_123",
        metadata: {
          showtimeId: "5",
          reservationGroupId: "group-123",
          seatNumbers: "[12]",
        },
      });

      pool.query.mockResolvedValue({ rows: [] });

      const response = await request(app)
        .post("/api/bookings/confirm")
        .send({ sessionId: "cs_test_123" });

      expect(response.statusCode).toBe(404);
      expect(response.body.bookingStatus).toBe("not_found");
    });

    it("should return 202 when payment is complete but webhook confirmation is pending", async () => {
      mockStripeRetrieve.mockResolvedValue({
        mode: "payment",
        payment_status: "paid",
        payment_intent: "pi_test_123",
        metadata: {
          showtimeId: "5",
          reservationGroupId: "group-123",
          seatNumbers: "[12]",
        },
      });

      pool.query.mockResolvedValue({
        rows: [
          {
            id: 1,
            reservation_group_id: "group-123",
            showtime_id: 5,
            seat_number: 12,
            status: "reserved",
            payment_id: null,
          },
        ],
      });

      const response = await request(app)
        .post("/api/bookings/confirm")
        .send({ sessionId: "cs_test_123" });

      expect(response.statusCode).toBe(202);
      expect(response.body.bookingStatus).toBe("pending");
      expect(response.body.paymentStatus).toBe("paid");
    });

    it("should return 409 when Stripe metadata does not match the saved seats", async () => {
      mockStripeRetrieve.mockResolvedValue({
        mode: "payment",
        payment_status: "paid",
        payment_intent: "pi_test_123",
        metadata: {
          showtimeId: "5",
          reservationGroupId: "group-123",
          seatNumbers: "[12]",
        },
      });

      pool.query.mockResolvedValue({
        rows: [
          {
            id: 1,
            reservation_group_id: "group-123",
            showtime_id: 5,
            seat_number: 13,
            status: "reserved",
            payment_id: null,
          },
        ],
      });

      const response = await request(app)
        .post("/api/bookings/confirm")
        .send({ sessionId: "cs_test_123" });

      expect(response.statusCode).toBe(409);
      expect(response.body.bookingStatus).toBe("mismatch");
    });

    it("should return confirmed bookings when payment and database records match", async () => {
      mockStripeRetrieve.mockResolvedValue({
        mode: "payment",
        payment_status: "paid",
        payment_intent: "pi_test_123",
        metadata: {
          showtimeId: "5",
          reservationGroupId: "group-123",
          seatNumbers: "[12]",
        },
      });

      pool.query.mockResolvedValue({
        rows: [
          {
            id: 1,
            reservation_group_id: "group-123",
            showtime_id: 5,
            seat_number: 12,
            status: "confirmed",
            payment_id: 10,
            expires_at: null,
            stripe_payment_intent_id: "pi_test_123",
          },
        ],
      });

      const response = await request(app)
        .post("/api/bookings/confirm")
        .send({ sessionId: "cs_test_123" });

      expect(response.statusCode).toBe(200);
      expect(response.body.bookingStatus).toBe("confirmed");
      expect(response.body.bookings).toHaveLength(1);
    });
  });

  // --------------------------------------------------
  // POST / cashier booking
  // --------------------------------------------------

  describe("POST /api/bookings/", () => {
    it("should reject a registered user who is not a cashier or admin", async () => {
      const response = await request(app)
        .post("/api/bookings/")
        .send({
          showtimeId: 5,
          seatNumbers: [12],
          paymentMethod: "cash",
        });

      expect(response.statusCode).toBe(403);
      expect(response.body.error).toMatch(/cashiers and admins/i);
    });

    it("should reject an invalid payment method", async () => {
      session.role = "cashier";

      const response = await request(app)
        .post("/api/bookings/")
        .send({
          showtimeId: 5,
          seatNumbers: [12],
          paymentMethod: "bitcoin",
        });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/payment method/i);
    });

    it("should reject an invalid customer email", async () => {
      session.role = "cashier";

      const response = await request(app)
        .post("/api/bookings/")
        .send({
          showtimeId: 5,
          seatNumbers: [12],
          paymentMethod: "cash",
          customeremail: "not-an-email",
        });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/valid customer email/i);
    });

    it("should reject duplicate seats", async () => {
      session.role = "cashier";

      const response = await request(app)
        .post("/api/bookings/")
        .send({
          showtimeId: 5,
          seatNumbers: [12, 12],
          paymentMethod: "cash",
        });

      expect(response.statusCode).toBe(400);
    });
  });

  // --------------------------------------------------
  // DELETE /:reservationGroupId/cancel
  // --------------------------------------------------

  describe("DELETE /api/bookings/:reservationGroupId/cancel", () => {
    it("should reject users who are not cashiers or admins", async () => {
      const response = await request(app)
        .delete("/api/bookings/group-123/cancel")
        .send({ reason: "CUSTOMER_REQUEST", cancelAll: true });

      expect(response.statusCode).toBe(403);
    });

    it("should reject an invalid cancellation reason", async () => {
      session.role = "cashier";

      const response = await request(app)
        .delete("/api/bookings/group-123/cancel")
        .send({ reason: "INVALID_REASON", cancelAll: true });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/valid cancellation reason/i);
    });

    it("should reject missing seat numbers when cancelling selected seats", async () => {
      session.role = "cashier";

      const response = await request(app)
        .delete("/api/bookings/group-123/cancel")
        .send({
          reason: "CUSTOMER_REQUEST",
          cancelAll: false,
        });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/valid seat numbers/i);
    });

    it("should return 404 when the reservation group does not exist", async () => {
      session.role = "cashier";

      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // Group lookup
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      const response = await request(app)
        .delete("/api/bookings/group-123/cancel")
        .send({
          reason: "CUSTOMER_REQUEST",
          cancelAll: true,
        });

      expect(response.statusCode).toBe(404);
      expect(response.body.error).toMatch(/reservation not found/i);
      expect(client.release).toHaveBeenCalled();
    });
  });

  // --------------------------------------------------
  // POST /:reservationGroupId/cashier-payment
  // --------------------------------------------------

  describe("POST /api/bookings/:reservationGroupId/cashier-payment", () => {
    it("should reject users who are not cashiers or admins", async () => {
      const response = await request(app)
        .post("/api/bookings/group-123/cashier-payment")
        .send({
          showtimeId: 5,
          seatNumbers: [12],
          paymentMethod: "cash",
        });

      expect(response.statusCode).toBe(403);
    });

    it("should reject invalid seat selections", async () => {
      session.role = "cashier";

      const response = await request(app)
        .post("/api/bookings/group-123/cashier-payment")
        .send({
          showtimeId: 5,
          seatNumbers: [11],
          paymentMethod: "cash",
        });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/staff seat/i);
    });

    it("should reject duplicate seats", async () => {
      session.role = "cashier";

      const response = await request(app)
        .post("/api/bookings/group-123/cashier-payment")
        .send({
          showtimeId: 5,
          seatNumbers: [12, 12],
          paymentMethod: "cash",
        });

      expect(response.statusCode).toBe(400);
    });

    it("should reject an invalid payment method", async () => {
      session.role = "cashier";

      const response = await request(app)
        .post("/api/bookings/group-123/cashier-payment")
        .send({
          showtimeId: 5,
          seatNumbers: [12],
          paymentMethod: "bitcoin",
        });

      expect(response.statusCode).toBe(400);
      expect(response.body.error).toMatch(/payment method/i);
    });
  });
});
