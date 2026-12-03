const {
  getUserEmail,
  getUserBookings,
  cancelReservationGroup,
  cancelUserBooking,
} = require("../../models/userModel");
describe("User Model", () => {
  let pool;

  beforeEach(() => {
    pool = {
      query: jest.fn(),
    };
  });

  describe("getUserEmail", () => {
    it("should return the user's email and loyalty information", async () => {
      const user = {
        email: "user@example.com",
        loyalty_ticket_count: 5,
        loyalty_rewards_available: 1,
      };

      pool.query.mockResolvedValueOnce({
        rows: [user],
      });

      const result = await getUserEmail(pool, 1);

      expect(result).toEqual(user);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("FROM public.users"),
        [1],
      );
    });

    it("should return default values when the user does not exist", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [],
      });

      const result = await getUserEmail(pool, 999);

      expect(result).toEqual({
        email: "",
        loyalty_ticket_count: 0,
        loyalty_rewards_available: 0,
      });
    });

    it("should propagate database errors", async () => {
      pool.query.mockRejectedValueOnce(new Error("Database error"));

      await expect(getUserEmail(pool, 1)).rejects.toThrow("Database error");
    });
  });

  describe("getUserBookings", () => {
    it("should return bookings belonging to the user", async () => {
      const bookings = [
        {
          id: 1,
          user_id: 5,
          showtime_id: 10,
          seat_number: 12,
          status: "confirmed",
          movie_title: "Test Movie",
        },
      ];

      pool.query.mockResolvedValueOnce({
        rows: bookings,
      });

      const result = await getUserBookings(pool, 5, "user@example.com");

      expect(result).toEqual(bookings);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("FROM public.bookings b"),
        [5, "user@example.com"],
      );
    });

    it("should include bookings matching the supplied email", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 2, customer_email: "guest@example.com" }],
      });

      await getUserBookings(pool, 5, "guest@example.com");

      const query = pool.query.mock.calls[0][0];

      expect(query).toContain("LOWER(TRIM(b.customer_email))");
      expect(query).toContain("b.status IN ('reserved', 'confirmed')");
      expect(pool.query.mock.calls[0][1]).toEqual([5, "guest@example.com"]);
    });

    it("should return an empty array when the user has no bookings", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [],
      });

      await expect(
        getUserBookings(pool, 5, "user@example.com"),
      ).resolves.toEqual([]);
    });

    it("should propagate database errors", async () => {
      pool.query.mockRejectedValueOnce(
        new Error("Could not retrieve bookings"),
      );

      await expect(
        getUserBookings(pool, 5, "user@example.com"),
      ).rejects.toThrow("Could not retrieve bookings");
    });
  });

  describe("cancelReservationGroup", () => {
    it("should delete reserved bookings belonging to the user and group", async () => {
      const result = { rowCount: 2 };

      pool.query.mockResolvedValueOnce(result);

      await expect(
        cancelReservationGroup(pool, "group-123", 5),
      ).resolves.toEqual(result);

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM public.bookings"),
        ["group-123", 5],
      );

      const query = pool.query.mock.calls[0][0];

      expect(query).toContain("reservation_group_id = $1");
      expect(query).toContain("user_id = $2");
      expect(query).toContain("status = 'reserved'");
    });

    it("should return zero when no matching reservations exist", async () => {
      pool.query.mockResolvedValueOnce({
        rowCount: 0,
      });

      const result = await cancelReservationGroup(pool, "missing-group", 5);

      expect(result.rowCount).toBe(0);
    });

    it("should propagate database errors", async () => {
      pool.query.mockRejectedValueOnce(new Error("Cancellation failed"));

      await expect(
        cancelReservationGroup(pool, "group-123", 5),
      ).rejects.toThrow("Cancellation failed");
    });
  });

  describe("cancelUserBooking", () => {
    it("should delete a reserved booking belonging to the user", async () => {
      const result = { rowCount: 1 };

      pool.query.mockResolvedValueOnce(result);

      await expect(cancelUserBooking(pool, 10, 5)).resolves.toEqual(result);

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM public.bookings"),
        [10, 5],
      );

      const query = pool.query.mock.calls[0][0];

      expect(query).toContain("id = $1");
      expect(query).toContain("user_id = $2");
      expect(query).toContain("status = 'reserved'");
    });

    it("should return zero when the booking cannot be cancelled", async () => {
      pool.query.mockResolvedValueOnce({
        rowCount: 0,
      });

      const result = await cancelUserBooking(pool, 999, 5);

      expect(result.rowCount).toBe(0);
    });

    it("should propagate database errors", async () => {
      pool.query.mockRejectedValueOnce(
        new Error("Booking cancellation failed"),
      );

      await expect(cancelUserBooking(pool, 10, 5)).rejects.toThrow(
        "Booking cancellation failed",
      );
    });
  });
});
