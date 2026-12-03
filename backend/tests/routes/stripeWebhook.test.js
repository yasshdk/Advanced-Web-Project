process.env.STRIPE_KEY = "sk_test_fake";

const request = require("supertest");
const express = require("express");

const mockStripe = {
  checkout: {
    sessions: {
      retrieve: jest.fn(),
    },
  },
  webhooks: {
    constructEvent: jest.fn(),
  },
};

jest.mock("stripe", () => jest.fn(() => mockStripe));

jest.mock("../../models/stripeModel", () => ({
  createPaymentRecord: jest.fn(),
}));

jest.mock("../../models/bookingModel", () => ({
  confirmReservationsByGroup: jest.fn(),
  deleteExpiredStripeReservations: jest.fn(),
  deleteFailedStripeReservations: jest.fn(),
}));

jest.mock("../../services/BookingRules", () => ({
  getLoyaltyRewardCount: jest.fn(),
}));

jest.mock("../../services/emailService", () => ({
  sendBookingConfirmationEmail: jest.fn(),
}));

jest.mock("../../services/paymentsEvents", () => ({
  logPaymentEvent: jest.fn(),
}));

const {
  deleteExpiredStripeReservations,
  deleteFailedStripeReservations,
} = require("../../models/bookingModel");

const { logPaymentEvent } = require("../../services/paymentsEvents");

const createStripeWebhookRouter = require("../../routes/stripeWebhook");

describe("Stripe webhook endpoint", () => {
  let app;

  const pool = {
    connect: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";

    app = express();

    // Stripe requires the original raw request body.
    app.use(express.raw({ type: "application/json" }));
    app.use("/", createStripeWebhookRouter(pool));

    mockStripe.webhooks.constructEvent.mockReturnValue({
      id: "evt_test",
      type: "some.unhandled.event",
      data: {
        object: {},
      },
    });
  });

  afterAll(() => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  test("returns 500 when webhook secret is missing", async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;

    const response = await request(app)
      .post("/")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "test_signature")
      .send(Buffer.from("test"));

    expect(response.status).toBe(500);
    expect(response.text).toBe("Webhook secret is not configured.");
  });

  test("returns 400 when Stripe signature is missing", async () => {
    const response = await request(app)
      .post("/")
      .set("Content-Type", "application/json")
      .send(Buffer.from("test"));

    expect(response.status).toBe(400);
    expect(response.text).toBe("Invalid webhook request body.");
  });

  test("returns 400 when Stripe signature verification fails", async () => {
    mockStripe.webhooks.constructEvent.mockImplementation(() => {
      throw new Error("Invalid signature");
    });

    const response = await request(app)
      .post("/")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "invalid_signature")
      .send(Buffer.from("test"));

    expect(response.status).toBe(400);
    expect(response.text).toContain("Webhook Error");
  });

  test("returns 200 for an unhandled Stripe event", async () => {
    const response = await request(app)
      .post("/")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "valid_signature")
      .send(Buffer.from("test"));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ received: true });
  });

  test("releases reservations when a Checkout Session expires", async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      id: "evt_expired",
      type: "checkout.session.expired",
      data: {
        object: {
          id: "cs_expired",
        },
      },
    });

    mockStripe.checkout.sessions.retrieve.mockResolvedValue({
      id: "cs_expired",
      status: "expired",
      payment_status: "unpaid",
      metadata: {
        reservationGroupId: "group_123",
      },
      customer_email: "customer@example.com",
      amount_total: 2400,
      currency: "eur",
      payment_intent: "pi_test",
    });

    deleteExpiredStripeReservations.mockResolvedValue([{ id: 1 }, { id: 2 }]);

    const response = await request(app)
      .post("/")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "valid_signature")
      .send(Buffer.from("test"));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ received: true });

    expect(deleteExpiredStripeReservations).toHaveBeenCalledWith(
      pool,
      "group_123",
      "cs_expired",
    );

    expect(logPaymentEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentStatus: "Expired",
        bookingId: "group_123",
      }),
    );
  });

  test("releases reservations when an asynchronous payment fails", async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      id: "evt_failed",
      type: "checkout.session.async_payment_failed",
      data: {
        object: {
          id: "cs_failed",
        },
      },
    });

    mockStripe.checkout.sessions.retrieve.mockResolvedValue({
      id: "cs_failed",
      status: "complete",
      payment_status: "unpaid",
      metadata: {
        reservationGroupId: "group_456",
      },
      customer_email: "customer@example.com",
      amount_total: 2400,
      currency: "eur",
      payment_intent: "pi_failed",
    });

    deleteFailedStripeReservations.mockResolvedValue([{ id: 3 }]);

    const response = await request(app)
      .post("/")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "valid_signature")
      .send(Buffer.from("test"));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ received: true });

    expect(deleteFailedStripeReservations).toHaveBeenCalledWith(
      pool,
      "group_456",
      "cs_failed",
    );

    expect(logPaymentEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentStatus: "Failed",
        bookingId: "group_456",
      }),
    );
  });
});
