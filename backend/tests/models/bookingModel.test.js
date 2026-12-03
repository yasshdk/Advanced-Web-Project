const {
  applyBookingRules,
  validateSeatSelection,
  validateBookingRequest,
} = require("../../services/BookingRules");

jest.mock("../../services/BookingRules", () => ({
  applyBookingRules: jest.fn((seats) => seats),
  validateSeatSelection: jest.fn(),
  validateBookingRequest: jest.fn(),
}));

const bookingModel = require("../../models/bookingModel");

describe("Booking Model", () => {
  let pool;

  beforeEach(() => {
    jest.clearAllMocks();
    pool = { query: jest.fn() };
  });

  describe("getBookedSeatsByShowtimeId", () => {
    it("should return booked seat numbers", async () => {
      pool.query.mockResolvedValue({
        rows: [{ seat_number: "5" }, { seat_number: "8" }],
      });

      const result = await bookingModel.getBookedSeatsByShowtimeId(pool, 10);

      expect(result).toEqual([5, 8]);
      expect(applyBookingRules).toHaveBeenCalledWith([5, 8]);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("FROM bookings"),
        [10, null, null],
      );
    });

    it("should pass user and guest IDs to the query", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await bookingModel.getBookedSeatsByShowtimeId(pool, 10, 3, "guest-id");

      expect(pool.query).toHaveBeenCalledWith(expect.any(String), [
        10,
        3,
        "guest-id",
      ]);
    });
  });

  describe("getDetailedBookingsByShowtimeId", () => {
    it("should return detailed bookings and add staff seat 11 when missing", async () => {
      pool.query.mockResolvedValue({
        rows: [
          {
            id: 1,
            seat_number: "5",
            status: "confirmed",
            customer_email: "user@example.com",
            reservation_group_id: "group-1",
            payment_id: 2,
            expires_at: null,
            is_mine: true,
          },
        ],
      });

      const result = await bookingModel.getDetailedBookingsByShowtimeId(
        pool,
        10,
      );

      expect(result).toHaveLength(2);
      expect(result[0].seat_number).toBe(5);
      expect(result[1]).toEqual({
        id: null,
        seat_number: 11,
        status: "reserved",
        customer_email: "staff@riocinema.fi",
        reservation_group_id: null,
        payment_id: null,
        expires_at: null,
        is_mine: false,
      });
    });

    it("should not add seat 11 when it already exists", async () => {
      pool.query.mockResolvedValue({
        rows: [
          {
            id: 11,
            seat_number: "11",
            status: "reserved",
            customer_email: "staff@riocinema.fi",
            reservation_group_id: null,
            payment_id: null,
            expires_at: null,
            is_mine: false,
          },
        ],
      });

      const result = await bookingModel.getDetailedBookingsByShowtimeId(
        pool,
        10,
      );

      expect(result).toHaveLength(1);
    });
  });

  describe("getShowtimeCapacity", () => {
    it("should return auditorium capacity", async () => {
      pool.query.mockResolvedValue({ rows: [{ capacity: 120 }] });

      await expect(bookingModel.getShowtimeCapacity(pool, 10)).resolves.toBe(
        120,
      );
    });

    it("should use 100 when capacity is empty", async () => {
      pool.query.mockResolvedValue({ rows: [{ capacity: null }] });

      await expect(bookingModel.getShowtimeCapacity(pool, 10)).resolves.toBe(
        100,
      );
    });

    it("should throw 404 when showtime does not exist", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        bookingModel.getShowtimeCapacity(pool, 10),
      ).rejects.toMatchObject({
        message: "Showtime not found.",
        statusCode: 404,
      });
    });
  });

  describe("getShowtimeDateTime", () => {
    it("should return the showtime date and time", async () => {
      pool.query.mockResolvedValue({
        rows: [
          {
            show_date: "2026-12-20",
            start_time: "18:30:00",
          },
        ],
      });

      const result = await bookingModel.getShowtimeDateTime(pool, 10);

      expect(result).toBeInstanceOf(Date);
      expect(result.toISOString()).toBe("2026-12-20T18:30:00.000Z");
    });

    it("should throw 404 when showtime does not exist", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        bookingModel.getShowtimeDateTime(pool, 10),
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("should throw 500 for an invalid date or time", async () => {
      pool.query.mockResolvedValue({
        rows: [
          {
            show_date: "invalid-date",
            start_time: "invalid-time",
          },
        ],
      });

      await expect(
        bookingModel.getShowtimeDateTime(pool, 10),
      ).rejects.toMatchObject({ statusCode: 500 });
    });
  });

  describe("getBookingCountByEmail", () => {
    it("should return zero when email is missing", async () => {
      await expect(
        bookingModel.getBookingCountByEmail(pool, 10, ""),
      ).resolves.toBe(0);

      expect(pool.query).not.toHaveBeenCalled();
    });

    it("should return the active booking count", async () => {
      pool.query.mockResolvedValue({ rows: [{ count: 4 }] });

      await expect(
        bookingModel.getBookingCountByEmail(pool, 10, "user@example.com"),
      ).resolves.toBe(4);
    });
  });

  describe("validateSeatsForShowtime", () => {
    it("should validate a normal customer booking", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ capacity: 100 }] })
        .mockResolvedValueOnce({ rows: [{ seat_number: "5" }] })
        .mockResolvedValueOnce({ rows: [{ count: 2 }] });

      await bookingModel.validateSeatsForShowtime(
        pool,
        10,
        [6, 7],
        "user@example.com",
        3,
      );

      expect(validateBookingRequest).toHaveBeenCalledWith({
        seatNumbers: [6, 7],
        bookedSeats: [5],
        capacity: 100,
        existingEmailBookingsCount: 2,
        existingUnpaidReservationsCount: 0,
      });
    });

    it("should validate cashier seats without applying the customer booking limit", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ capacity: 100 }] })
        .mockResolvedValueOnce({ rows: [{ seat_number: "5" }] });

      await bookingModel.validateSeatsForShowtime(
        pool,
        10,
        [6, 7],
        "cashier@example.com",
        null,
        0,
        null,
        { cashier: true },
      );

      expect(validateSeatSelection).toHaveBeenCalledTimes(2);
      expect(validateBookingRequest).not.toHaveBeenCalled();
    });

    it("should reject unavailable cashier seats", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ capacity: 100 }] })
        .mockResolvedValueOnce({ rows: [{ seat_number: "5" }] });

      await expect(
        bookingModel.validateSeatsForShowtime(
          pool,
          10,
          [5],
          "cashier@example.com",
          null,
          0,
          null,
          { cashier: true },
        ),
      ).rejects.toThrow("These seats are unavailable: 5.");
    });

    it("should reject cashier seat 11", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ capacity: 100 }] })
        .mockResolvedValueOnce({ rows: [] });

      await expect(
        bookingModel.validateSeatsForShowtime(
          pool,
          10,
          [11],
          "cashier@example.com",
          null,
          0,
          null,
          { cashier: true },
        ),
      ).rejects.toThrow("These seats are unavailable: 11.");
    });

    it("should reject cashier seats beyond auditorium capacity plus 11", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ capacity: 100 }] })
        .mockResolvedValueOnce({ rows: [] });

      await expect(
        bookingModel.validateSeatsForShowtime(
          pool,
          10,
          [112],
          "cashier@example.com",
          null,
          0,
          null,
          { cashier: true },
        ),
      ).rejects.toThrow("Invalid seat number(s): 112.");
    });
  });

  describe("checkSeatBooking", () => {
    it("should return true when a seat is booked", async () => {
      pool.query.mockResolvedValue({ rows: [{ id: 1 }] });

      await expect(bookingModel.checkSeatBooking(pool, 10, 5)).resolves.toBe(
        true,
      );
    });

    it("should return false when a seat is available", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(bookingModel.checkSeatBooking(pool, 10, 5)).resolves.toBe(
        false,
      );
    });

    it("should validate the seat number", async () => {
      validateSeatSelection.mockImplementationOnce(() => {
        throw new Error("Invalid seat");
      });

      await expect(bookingModel.checkSeatBooking(pool, 10, 0)).rejects.toThrow(
        "Invalid seat",
      );

      expect(pool.query).not.toHaveBeenCalled();
    });
  });

  describe("getPaymentByIntentId", () => {
    it("should return the payment when found", async () => {
      const payment = { id: 1, status: "succeeded" };
      pool.query.mockResolvedValue({ rows: [payment] });

      await expect(
        bookingModel.getPaymentByIntentId(pool, "pi_123"),
      ).resolves.toEqual(payment);
    });

    it("should return null when payment is not found", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        bookingModel.getPaymentByIntentId(pool, "pi_missing"),
      ).resolves.toBeNull();
    });
  });

  describe("getBookingsByPaymentId", () => {
    it("should return bookings for a payment", async () => {
      const bookings = [{ id: 1 }, { id: 2 }];
      pool.query.mockResolvedValue({ rows: bookings });

      await expect(
        bookingModel.getBookingsByPaymentId(pool, 5),
      ).resolves.toEqual(bookings);
    });
  });

  describe("createBooking", () => {
    it("should insert and return a confirmed booking", async () => {
      const booking = { id: 1, seat_number: 5, status: "confirmed" };
      pool.query.mockResolvedValue({ rows: [booking] });

      const result = await bookingModel.createBooking(
        pool,
        10,
        5,
        "user@example.com",
        2,
        1,
        0,
        12,
        "group-1",
      );

      expect(result).toEqual(booking);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO bookings"),
        [10, 5, "user@example.com", 2, 1, 0, 12, "group-1"],
      );
    });
  });

  describe("createReservation", () => {
    it("should insert and return a temporary reservation", async () => {
      const reservation = { id: 1, status: "reserved" };
      pool.query.mockResolvedValue({ rows: [reservation] });

      const result = await bookingModel.createReservation(pool, {
        userId: 3,
        reservationGroupId: "group-1",
        showtimeId: 10,
        seatNumber: 5,
        customerEmail: "user@example.com",
        expiresAt: "2026-12-03T18:00:00Z",
        adultCount: 1,
        childCount: 0,
        totalPrice: 12,
      });

      expect(result).toEqual(reservation);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO bookings"),
        [
          3,
          null,
          "group-1",
          10,
          5,
          "user@example.com",
          "2026-12-03T18:00:00Z",
          1,
          0,
          12,
        ],
      );
    });
  });

  describe("confirmReservationsByGroup", () => {
    it("should confirm all reservations in a group", async () => {
      const rows = [{ id: 1, status: "confirmed" }];
      pool.query.mockResolvedValue({ rows });

      await expect(
        bookingModel.confirmReservationsByGroup(pool, "group-1", 5),
      ).resolves.toEqual(rows);
    });
  });

  describe("deleteReservationsByGroup", () => {
    it("should delete temporary reservations in a group", async () => {
      const rows = [{ id: 1 }];
      pool.query.mockResolvedValue({ rows });

      await expect(
        bookingModel.deleteReservationsByGroup(pool, "group-1"),
      ).resolves.toEqual(rows);

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM public.bookings"),
        ["group-1"],
      );
    });

    it("should filter by selected seats when supplied", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await bookingModel.deleteReservationsByGroup(pool, "group-1", [5, 6]);

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("seat_number = ANY($2::int[])"),
        ["group-1", [5, 6]],
      );
    });
  });

  describe("getUnpaidReservationCount", () => {
    it("should return zero when user ID is missing", async () => {
      await expect(
        bookingModel.getUnpaidReservationCount(pool, 10, null),
      ).resolves.toBe(0);

      expect(pool.query).not.toHaveBeenCalled();
    });

    it("should return the unpaid reservation count", async () => {
      pool.query.mockResolvedValue({ rows: [{ count: 3 }] });

      await expect(
        bookingModel.getUnpaidReservationCount(pool, 10, 3, [5, 6]),
      ).resolves.toBe(3);
    });
  });

  describe("deleteExpiredStripeReservations", () => {
    it("should delete expired Stripe reservations", async () => {
      const rows = [{ id: 1 }];
      pool.query.mockResolvedValue({ rows });

      await expect(
        bookingModel.deleteExpiredStripeReservations(
          pool,
          "group-1",
          "cs_test_123",
        ),
      ).resolves.toEqual(rows);
    });
  });

  describe("deleteFailedStripeReservations", () => {
    it("should delete failed Stripe reservations", async () => {
      const rows = [{ id: 1 }];
      pool.query.mockResolvedValue({ rows });

      await expect(
        bookingModel.deleteFailedStripeReservations(
          pool,
          "group-1",
          "cs_test_123",
        ),
      ).resolves.toEqual(rows);
    });
  });
});
