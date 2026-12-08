const request = require("supertest");

const mockStripeCreate = jest.fn();
const mockStripeExpire = jest.fn();
const mockStripeRetrieve = jest.fn();

const mockValidateSeats = jest.fn();
const mockGetBaseTicketPrice = jest.fn();
const mockCalculateTicketPrice = jest.fn();
const mockCalculateTicketPricing = jest.fn();
const mockGetCheckoutHoldExpiration = jest.fn();
const mockGetLoyaltyDiscountPercentage = jest.fn();
const mockCalculateLoyaltyDiscount = jest.fn();
const mockGetCheckoutHoldDuration = jest.fn();

jest.mock("stripe", () =>
  jest.fn(() => ({
    checkout: {
      sessions: {
        create: mockStripeCreate,
        expire: mockStripeExpire,
        retrieve: mockStripeRetrieve,
      },
    },
  })),
);

jest.mock("../../services/PricingRules", () => ({
  calculateTicketPrice: mockCalculateTicketPrice,
  getBaseTicketPrice: mockGetBaseTicketPrice,
}));

jest.mock("../../services/BookingRules", () => ({
  calculateTicketPricing: mockCalculateTicketPricing,
  calculateLoyaltyDiscount: mockCalculateLoyaltyDiscount,
  getCheckoutHoldExpiration: mockGetCheckoutHoldExpiration,
  getLoyaltyDiscountPercentage: mockGetLoyaltyDiscountPercentage,
  getCheckoutHoldDuration: mockGetCheckoutHoldDuration,
}));

jest.mock("../../models/bookingModel", () => ({
  validateSeatsForShowtime: mockValidateSeats,
}));

const createStripeRouter = require("../../routes/stripe");

const express = require("express");

let app;
let pool;
let client;

const mockPricing = {
  adultCount: 2,
  childCount: 0,
  totalPrice: 24,
};

function setupApp(session = {}) {
  client = {
    query: jest.fn(),
    release: jest.fn(),
  };

  pool = {
    connect: jest.fn().mockResolvedValue(client),
    query: jest.fn().mockResolvedValue({ rowCount: 2, rows: [] }),
  };

  app = express();

  app.use(express.json());

  app.use((req, res, next) => {
    req.session = { ...session };
    next();
  });

  app.use("/api/stripe", createStripeRouter(pool));
}

function successfulDatabaseQueries() {
  client.query
    .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // BEGIN
    .mockResolvedValueOnce({
      rows: [
        {
          screening_type: "public",
          price_increase_enabled: false,
        },
      ],
      rowCount: 1,
    }) // Showtime
    .mockResolvedValueOnce({ rowCount: 0 }) // Delete expired holds
    .mockResolvedValueOnce({ rowCount: 2 }) // Find existing holds
    .mockResolvedValueOnce({ rowCount: 2 }) // Update reservations
    .mockResolvedValueOnce({ rowCount: 0 }); // COMMIT
}

function successfulRegisteredDatabaseQueries() {
  client.query
    .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // BEGIN
    .mockResolvedValueOnce({
      rows: [
        {
          screening_type: "public",
          price_increase_enabled: false,
        },
      ],
      rowCount: 1,
    }) // Showtime
    .mockResolvedValueOnce({ rowCount: 0 }) // Delete expired holds
    .mockResolvedValueOnce({ rowCount: 2 }) // Find existing holds
    .mockResolvedValueOnce({ rowCount: 2 }) // Update reservations
    .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // No loyalty reward
    .mockResolvedValueOnce({ rowCount: 0 }); // COMMIT
}
beforeEach(() => {
  jest.clearAllMocks();

  process.env.STRIPE_KEY = "sk_test_example";
  process.env.CLIENT_URL = "http://localhost:3000";

  setupApp();

  mockValidateSeats.mockResolvedValue(undefined);

  mockGetBaseTicketPrice.mockResolvedValue(12);

  mockCalculateTicketPrice.mockReturnValue({
    finalPrice: 12,
  });

  mockCalculateTicketPricing.mockReturnValue(mockPricing);

  mockGetCheckoutHoldExpiration.mockReturnValue(
    new Date(Date.now() + 10 * 60 * 1000),
  );
  mockGetCheckoutHoldDuration.mockResolvedValue(10);

  mockGetLoyaltyDiscountPercentage.mockResolvedValue(50);

  mockCalculateLoyaltyDiscount.mockReturnValue({
    discountAmount: 6,
    rewardUsed: true,
  });

  mockStripeCreate.mockResolvedValue({
    id: "cs_test_123",
    url: "https://checkout.stripe.com/test",
  });
});

describe("Stripe Checkout Route", () => {
  describe("Request validation", () => {
    it("should reject a missing showtime ID", async () => {
      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          seatNumbers: [1, 2],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/valid showtime/i);
    });

    it("should reject an empty seat selection", async () => {
      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/valid showtime/i);
    });

    it("should reject invalid seat numbers", async () => {
      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [0, -1],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/valid showtime/i);
    });

    it("should reject duplicate seats", async () => {
      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 1],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/duplicate seats/i);
    });

    it("should reject an invalid child ticket count", async () => {
      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 2],
          childCount: 3,
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/child tickets/i);
    });

    it("should reject a missing customer email", async () => {
      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 2],
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/email is required/i);
    });

    it("should reject seats when validation fails", async () => {
      mockValidateSeats.mockRejectedValue(
        Object.assign(new Error("Seats are unavailable."), {
          statusCode: 409,
        }),
      );

      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 2],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/unavailable/i);
    });
  });

  describe("Successful checkout", () => {
    it("should create a Stripe Checkout Session for a guest", async () => {
      successfulDatabaseQueries();

      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 2],
          childCount: 0,
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(200);

      expect(res.body).toEqual({
        id: "cs_test_123",
        url: "https://checkout.stripe.com/test",
      });

      expect(mockValidateSeats).toHaveBeenCalled();

      expect(mockStripeCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: "payment",
          customer_email: "customer@example.com",
          metadata: expect.objectContaining({
            showtimeId: "1",
            seatNumbers: "[1,2]",
            adultCount: "2",
            childCount: "0",
            reservationGroupId: expect.any(String),
          }),
        }),
      );

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("stripe_checkout_session_id"),
        ["cs_test_123", expect.any(String)],
      );

      expect(client.release).toHaveBeenCalled();
    });

    it("should use the logged-in customer's email and user ID", async () => {
      setupApp({
        email: "registered@example.com",
        userId: 42,
      });

      successfulRegisteredDatabaseQueries();

      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 2],
        });

      expect(res.statusCode).toBe(200);

      expect(mockValidateSeats).toHaveBeenCalledWith(
        pool,
        1,
        [1, 2],
        "registered@example.com",
        42,
        0,
        null,
      );
    });
  });

  describe("Database failures", () => {
    it("should return 404 when the showtime does not exist", async () => {
      client.query
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 999,
          seatNumbers: [1, 2],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(404);
      expect(res.body.error).toMatch(/showtime not found/i);
      expect(client.release).toHaveBeenCalled();
    });

    it("should return 409 when existing seat holds have expired", async () => {
      client.query
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ screening_type: "public", price_increase_enabled: false }],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [] });

      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 2],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/reservations have expired/i);
      expect(client.release).toHaveBeenCalled();
    });
  });

  describe("Stripe failures and cleanup", () => {
    it("should clean up reservations when Stripe session creation fails", async () => {
      successfulDatabaseQueries();

      mockStripeCreate.mockRejectedValue(
        new Error("Stripe service unavailable"),
      );

      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 2],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(500);
      expect(res.body.error).toMatch(/stripe service unavailable/i);

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("WITH deleted AS"),
        [expect.any(String), null],
      );
    });

    it("should not delete reservations when a Stripe session cannot be confirmed expired", async () => {
      successfulDatabaseQueries();

      mockStripeCreate.mockResolvedValue({
        id: "cs_test_456",
        url: "https://checkout.stripe.com/test",
      });

      pool.query.mockRejectedValueOnce(
        new Error("Could not save Checkout Session ID"),
      );

      mockStripeExpire.mockRejectedValue(
        new Error("Session cannot be expired"),
      );

      mockStripeRetrieve.mockResolvedValue({
        id: "cs_test_456",
        status: "open",
        payment_status: "unpaid",
      });

      const res = await request(app)
        .post("/api/stripe/create-checkout-session")
        .send({
          showtimeId: 1,
          seatNumbers: [1, 2],
          email: "customer@example.com",
        });

      expect(res.statusCode).toBe(500);
      expect(mockStripeExpire).toHaveBeenCalledWith("cs_test_456");
      expect(mockStripeRetrieve).toHaveBeenCalledWith("cs_test_456");

      expect(pool.query).not.toHaveBeenCalledWith(
        expect.stringContaining("WITH deleted AS"),
        expect.anything(),
      );
    });
  });
});
