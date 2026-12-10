const {
  getShowtimesByMovieId,
  getEnabledMoviesForScheduling,
  getAuditoriums,
  getAdminShowtimesByDateRange,
  createShowtime,
  deleteShowtime,
} = require("../../models/showtimeModel");

describe("Showtime Model", () => {
  let pool;
  let client;

  const showtimeData = {
    movieId: 123,
    auditoriumId: "oulu-pohjola",
    showDate: "2099-12-20",
    startTime: "18:00",
    endsAt: "2099-12-20 20:00:00",
    pricing: {
      finalPrice: 15,
      originalPrice: 12,
      increaseEnabled: true,
    },
    screeningType: "public",
    privateScreeningRequestId: null,
  };

  beforeEach(() => {
    client = {
      query: jest.fn(),
      release: jest.fn(),
    };

    pool = {
      query: jest.fn(),
      connect: jest.fn().mockResolvedValue(client),
    };
  });

  describe("getShowtimesByMovieId", () => {
    it("should return future public showtimes for a movie", async () => {
      const showtimes = [{ id: 1, movie_id: 123 }];
      pool.query.mockResolvedValueOnce({ rows: showtimes });

      const result = await getShowtimesByMovieId(pool, 123);

      expect(result).toEqual(showtimes);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("s.movie_id = $1"),
        [123],
      );
      expect(pool.query.mock.calls[0][0]).toContain("Europe/Helsinki");
      expect(pool.query.mock.calls[0][0]).toContain(
        "s.screening_type = 'public'",
      );
    });

    it("should filter showtimes by auditorium when provided", async () => {
      pool.query.mockResolvedValueOnce({ rows: [{ id: 1 }] });

      await getShowtimesByMovieId(pool, 123, "oulu-pohjola");

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("s.auditorium_id = $2"),
        [123, "oulu-pohjola"],
      );
    });

    it("should return an empty array when no showtimes exist", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(getShowtimesByMovieId(pool, 123)).resolves.toEqual([]);
    });

    it("should propagate database errors", async () => {
      pool.query.mockRejectedValueOnce(new Error("Database error"));

      await expect(getShowtimesByMovieId(pool, 123)).rejects.toThrow(
        "Database error",
      );
    });
  });

  describe("getEnabledMoviesForScheduling", () => {
    it("should return active movies for scheduling", async () => {
      const movies = [{ tmdb_id: 123, title: "Test Movie" }];
      pool.query.mockResolvedValueOnce({ rows: movies });

      await expect(getEnabledMoviesForScheduling(pool)).resolves.toEqual(
        movies,
      );

      expect(pool.query.mock.calls[0][0]).toContain("WHERE is_active = TRUE");
    });

    it("should return an empty array when no active movies exist", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(getEnabledMoviesForScheduling(pool)).resolves.toEqual([]);
    });
  });

  describe("getAuditoriums", () => {
    it("should return all auditoriums", async () => {
      const auditoriums = [
        { id: "oulu-pohjola", name: "Oulu Pohjola", capacity: 100 },
        { id: "tampere-koski", name: "Tampere Koski", capacity: 80 },
      ];

      pool.query.mockResolvedValueOnce({ rows: auditoriums });

      await expect(getAuditoriums(pool)).resolves.toEqual(auditoriums);
    });

    it("should return an empty array when no auditoriums exist", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(getAuditoriums(pool)).resolves.toEqual([]);
    });
  });

  describe("getAdminShowtimesByDateRange", () => {
    it("should return showtimes within the requested date range", async () => {
      const showtimes = [{ id: 1, movie_title: "Test Movie" }];
      pool.query.mockResolvedValueOnce({ rows: showtimes });

      const result = await getAdminShowtimesByDateRange(
        pool,
        "2099-12-01",
        "2099-12-31",
      );

      expect(result).toEqual([
        {
          ...showtimes[0],
          poster_url: null,
        },
      ]);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("s.show_date BETWEEN $1::date AND $2::date"),
        ["2099-12-01", "2099-12-31"],
      );
    });

    it("should return an empty array when no showtimes match", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        getAdminShowtimesByDateRange(pool, "2099-12-01", "2099-12-31"),
      ).resolves.toEqual([]);
    });
  });

  describe("createShowtime", () => {
    it("should create a public showtime", async () => {
      const createdShowtime = { id: 10, movie_id: 123 };

      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [createdShowtime] }) // INSERT
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await createShowtime(pool, showtimeData);

      expect(result).toEqual(createdShowtime);
      expect(client.query).toHaveBeenCalledWith("BEGIN");
      expect(client.query).toHaveBeenCalledWith("COMMIT");

      const insertCall = client.query.mock.calls[1];

      expect(insertCall[0]).toContain("INSERT INTO public.showtimes");
      expect(insertCall[1]).toEqual([
        123,
        "oulu-pohjola",
        "2099-12-20",
        "18:00",
        "2099-12-20 20:00:00",
        15,
        "public",
        12,
        true,
      ]);

      expect(client.release).toHaveBeenCalled();
    });

    it("should reject creation when the movie or auditorium is invalid", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      await expect(createShowtime(pool, showtimeData)).rejects.toMatchObject({
        message:
          "Could not create the showtime. Check that the movie and auditorium are valid.",
        status: 400,
      });

      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
      expect(client.release).toHaveBeenCalled();
    });

    it("should roll back when the database query fails", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] })
        .mockRejectedValueOnce(new Error("Database error"));

      await expect(createShowtime(pool, showtimeData)).rejects.toThrow(
        "Database error",
      );

      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
      expect(client.release).toHaveBeenCalled();
    });

    it("should reject an early private request when no matching request exists", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      await expect(
        createShowtime(pool, {
          ...showtimeData,
          screeningType: "private",
          privateScreeningRequestId: 5,
        }),
      ).rejects.toMatchObject({
        message: "Paid early-date private screening request not found.",
        status: 404,
      });

      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    });

    it("should reject an unpaid early private screening request", async () => {
      client.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({
        rows: [
          {
            status: "pending",
            early_date_requested: true,
            invoice_status: "sent",
            showtime_id: null,
          },
        ],
      });

      await expect(
        createShowtime(pool, {
          ...showtimeData,
          screeningType: "private",
          privateScreeningRequestId: 5,
        }),
      ).rejects.toMatchObject({
        message:
          "The selected request must be a pending, paid early-date request.",
        status: 400,
      });
    });

    it("should reject a request that already has a showtime", async () => {
      client.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({
        rows: [
          {
            status: "pending",
            early_date_requested: true,
            invoice_status: "paid",
            showtime_id: 10,
          },
        ],
      });

      await expect(
        createShowtime(pool, {
          ...showtimeData,
          screeningType: "private",
          privateScreeningRequestId: 5,
        }),
      ).rejects.toMatchObject({
        message: "This private screening request already has a showtime.",
        status: 409,
      });
    });

    it("should reject a private request linked to a public showtime", async () => {
      client.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        createShowtime(pool, {
          ...showtimeData,
          privateScreeningRequestId: 5,
        }),
      ).rejects.toMatchObject({
        message:
          "A private screening request can only be linked to a private showtime.",
        status: 400,
      });
    });

    it("should reject when the selected movie does not match the invoice", async () => {
      client.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({
        rows: [
          {
            movie_id: 456,
            auditorium_id: "oulu-pohjola",
            status: "pending",
            early_date_requested: true,
            invoice_status: "paid",
            invoice_date_text: "2099-12-20",
            invoice_time_text: "18:00",
            showtime_id: null,
          },
        ],
      });

      await expect(
        createShowtime(pool, {
          ...showtimeData,
          screeningType: "private",
          privateScreeningRequestId: 5,
        }),
      ).rejects.toMatchObject({
        message:
          "The showtime must match the movie, auditorium, date and time on the paid invoice.",
        status: 400,
      });
    });

    it("should create and link a paid early private screening showtime", async () => {
      const createdShowtime = {
        id: 20,
        movie_id: 123,
        screening_type: "private",
      };

      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              movie_id: 123,
              auditorium_id: "oulu-pohjola",
              status: "pending",
              early_date_requested: true,
              invoice_status: "paid",
              invoice_date_text: "2099-12-20",
              invoice_time_text: "18:00",
              showtime_id: null,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [createdShowtime] }) // INSERT
        .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // Link request
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await createShowtime(pool, {
        ...showtimeData,
        screeningType: "private",
        privateScreeningRequestId: 5,
      });

      expect(result).toEqual(createdShowtime);
      expect(client.query.mock.calls[3][0]).toContain(
        "UPDATE public.private_screening_requests",
      );
      expect(client.query.mock.calls[3][1]).toEqual([20, 5]);
      expect(client.query).toHaveBeenCalledWith("COMMIT");
      expect(client.release).toHaveBeenCalled();
    });

    it("should roll back if the new showtime cannot be linked to the request", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            {
              movie_id: 123,
              auditorium_id: "oulu-pohjola",
              status: "pending",
              early_date_requested: true,
              invoice_status: "paid",
              invoice_date_text: "2099-12-20",
              invoice_time_text: "18:00",
              showtime_id: null,
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 20 }],
        })
        .mockResolvedValueOnce({
          rows: [],
          rowCount: 0,
        });

      await expect(
        createShowtime(pool, {
          ...showtimeData,
          screeningType: "private",
          privateScreeningRequestId: 5,
        }),
      ).rejects.toMatchObject({
        message:
          "Could not link the showtime to the private screening request.",
        status: 409,
      });

      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
      expect(client.release).toHaveBeenCalled();
    });
  });

  describe("deleteShowtime", () => {
    it("should delete a showtime without bookings or private requests", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 10 }],
        rowCount: 1,
      });

      await expect(deleteShowtime(pool, 10)).resolves.toEqual({
        deleted: true,
      });

      expect(pool.query.mock.calls[0][1]).toEqual([10]);
    });

    it("should return notFound when the showtime does not exist", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [], rowCount: 0 })
        .mockResolvedValueOnce({
          rows: [
            {
              showtime_exists: false,
              has_bookings: false,
              has_private_request: false,
            },
          ],
        });

      await expect(deleteShowtime(pool, 10)).resolves.toEqual({
        deleted: false,
        notFound: true,
      });
    });

    it("should prevent deleting a showtime linked to a private request", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [], rowCount: 0 })
        .mockResolvedValueOnce({
          rows: [
            {
              showtime_exists: true,
              has_bookings: false,
              has_private_request: true,
            },
          ],
        });

      await expect(deleteShowtime(pool, 10)).resolves.toEqual({
        deleted: false,
        hasPrivateRequest: true,
      });
    });

    it("should prevent deleting a showtime with bookings", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [], rowCount: 0 })
        .mockResolvedValueOnce({
          rows: [
            {
              showtime_exists: true,
              has_bookings: true,
              has_private_request: false,
            },
          ],
        });

      await expect(deleteShowtime(pool, 10)).resolves.toEqual({
        deleted: false,
        hasBookings: true,
      });
    });

    it("should return deleted false if the showtime cannot be deleted", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [], rowCount: 0 })
        .mockResolvedValueOnce({
          rows: [
            {
              showtime_exists: true,
              has_bookings: false,
              has_private_request: false,
            },
          ],
        });

      await expect(deleteShowtime(pool, 10)).resolves.toEqual({
        deleted: false,
      });
    });
  });
});
