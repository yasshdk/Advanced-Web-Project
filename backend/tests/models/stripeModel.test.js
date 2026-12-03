const {
  createPaymentRecord,
  updatePaymentStatus,
} = require("../../models/stripeModel");

describe("Stripe Payment Model", () => {
  let pool;

  beforeEach(() => {
    pool = {
      query: jest.fn(),
    };
  });

  describe("createPaymentRecord", () => {
    it("should create a payment record and return its ID", async () => {
      const payment = { id: 1 };

      pool.query.mockResolvedValueOnce({
        rows: [payment],
      });

      const result = await createPaymentRecord(pool, {
        stripePaymentIntentId: "pi_test_123",
        customerEmail: "customer@example.com",
        amount: 2500,
        currency: "eur",
        status: "succeeded",
      });

      expect(result).toEqual(payment);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO public.payments"),
        ["pi_test_123", "customer@example.com", 2500, "eur", "succeeded"],
      );
    });

    it("should use EUR and succeeded as default values", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 2 }],
      });

      await createPaymentRecord(pool, {
        stripePaymentIntentId: "pi_test_456",
        customerEmail: "customer@example.com",
        amount: 1500,
      });

      expect(pool.query.mock.calls[0][1]).toEqual([
        "pi_test_456",
        "customer@example.com",
        1500,
        "eur",
        "succeeded",
      ]);
    });

    it("should use the provided currency and status", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 3 }],
      });

      await createPaymentRecord(pool, {
        stripePaymentIntentId: "pi_test_789",
        customerEmail: "customer@example.com",
        amount: 3000,
        currency: "usd",
        status: "pending",
      });

      expect(pool.query.mock.calls[0][1][3]).toBe("usd");
      expect(pool.query.mock.calls[0][1][4]).toBe("pending");
    });

    it("should update the existing payment status on conflict", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 4 }],
      });

      await createPaymentRecord(pool, {
        stripePaymentIntentId: "pi_existing",
        customerEmail: "customer@example.com",
        amount: 2000,
        status: "refunded",
      });

      expect(pool.query.mock.calls[0][0]).toContain(
        "ON CONFLICT (stripe_payment_intent_id)",
      );
      expect(pool.query.mock.calls[0][0]).toContain(
        "DO UPDATE SET status = EXCLUDED.status",
      );
    });

    it("should return undefined if the query returns no rows", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [],
      });

      const result = await createPaymentRecord(pool, {
        stripePaymentIntentId: "pi_empty",
        customerEmail: "customer@example.com",
        amount: 1000,
      });

      expect(result).toBeUndefined();
    });

    it("should propagate database errors", async () => {
      pool.query.mockRejectedValueOnce(new Error("Payment database error"));

      await expect(
        createPaymentRecord(pool, {
          stripePaymentIntentId: "pi_error",
          customerEmail: "customer@example.com",
          amount: 1000,
        }),
      ).rejects.toThrow("Payment database error");
    });
  });

  describe("updatePaymentStatus", () => {
    it("should update a payment status", async () => {
      pool.query.mockResolvedValueOnce({
        rowCount: 1,
      });

      await expect(
        updatePaymentStatus(pool, "pi_test_123", "refunded"),
      ).resolves.toBeUndefined();

      expect(pool.query).toHaveBeenCalledWith(
        "UPDATE public.payments SET status = $1 WHERE stripe_payment_intent_id = $2",
        ["refunded", "pi_test_123"],
      );
    });

    it("should allow updating the status to succeeded", async () => {
      pool.query.mockResolvedValueOnce({
        rowCount: 1,
      });

      await updatePaymentStatus(pool, "pi_test_456", "succeeded");

      expect(pool.query.mock.calls[0][1]).toEqual(["succeeded", "pi_test_456"]);
    });

    it("should not throw if no payment record matches", async () => {
      pool.query.mockResolvedValueOnce({
        rowCount: 0,
      });

      await expect(
        updatePaymentStatus(pool, "pi_missing", "refunded"),
      ).resolves.toBeUndefined();
    });

    it("should propagate database errors", async () => {
      pool.query.mockRejectedValueOnce(new Error("Payment update failed"));

      await expect(
        updatePaymentStatus(pool, "pi_error", "refunded"),
      ).rejects.toThrow("Payment update failed");
    });
  });
});
