const { calculateTicketPrice } = require("../../services/PricingRules");

jest.mock("../../services/PricingRules", () => ({
  calculateTicketPrice: jest.fn(() => ({
    originalPrice: 12,
    finalPrice: 12,
  })),
}));

const movieModel = require("../../models/movieModel");

describe("Movie Model", () => {
  let pool;

  beforeEach(() => {
    jest.clearAllMocks();
    pool = {
      query: jest.fn(),
      connect: jest.fn(),
    };
  });

  describe("saveMovieToDB", () => {
    it("should save a movie", async () => {
      const movie = {
        id: 123,
        title: "Test Movie",
        poster_path: "/poster.jpg",
        release_date: "2026-12-01",
        overview: "Test overview",
      };

      pool.query.mockResolvedValue({
        rows: [{ tmdb_id: 123, title: "Test Movie" }],
      });

      const result = await movieModel.saveMovieToDB(pool, movie);

      expect(result.title).toBe("Test Movie");
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO movies"),
        [123, "Test Movie", "/poster.jpg", "2026-12-01", "Test overview"],
      );
    });

    it("should use fallback movie fields", async () => {
      pool.query.mockResolvedValue({ rows: [{ tmdb_id: 123 }] });

      await movieModel.saveMovieToDB(pool, {
        id: 123,
        name: "TV Movie",
        first_air_date: "2026-01-01",
      });

      expect(pool.query).toHaveBeenCalledWith(expect.any(String), [
        123,
        "TV Movie",
        null,
        "2026-01-01",
        "",
      ]);
    });
  });

  describe("importApprovedMovie", () => {
    const movie = {
      id: 123,
      title: "Approved Movie",
      poster_path: "/poster.jpg",
      release_date: "2026-12-01",
      overview: "Movie overview",
      runtime: 120,
      vote_average: 8.5,
      finnish_certification: "16",
      kavi_data: { classification: "16" },
    };

    it("should import an approved movie with its pricing and classification", async () => {
      const savedMovie = { tmdb_id: 123, title: "Approved Movie" };
      pool.query.mockResolvedValue({ rows: [savedMovie] });

      const result = await movieModel.importApprovedMovie(
        pool,
        movie,
        "on-screen",
        12,
        false,
      );

      expect(result.movie).toEqual(savedMovie);
      expect(result.pricing).toEqual({
        originalPrice: 12,
        finalPrice: 12,
      });

      expect(calculateTicketPrice).toHaveBeenCalledWith(12, false);

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO movies"),
        [
          123,
          "Approved Movie",
          "/poster.jpg",
          "2026-12-01",
          "Movie overview",
          "on-screen",
          120,
          12,
          false,
          "16",
          true,
          8.5,
          JSON.stringify({ classification: "16" }),
        ],
      );
    });

    it("should reject an invalid TMDB ID", async () => {
      await expect(
        movieModel.importApprovedMovie(
          pool,
          { ...movie, id: "invalid" },
          "on-screen",
          12,
          false,
        ),
      ).rejects.toThrow("A valid TMDB movie ID is required.");
    });

    it("should reject an invalid catalogue category", async () => {
      await expect(
        movieModel.importApprovedMovie(pool, movie, "archived", 12, false),
      ).rejects.toThrow("Category must be on-screen or upcoming.");
    });

    it("should reject a non-boolean price increase setting", async () => {
      await expect(
        movieModel.importApprovedMovie(pool, movie, "on-screen", 12, "yes"),
      ).rejects.toThrow("Price increase setting must be true or false.");
    });

    it("should handle missing optional movie information", async () => {
      pool.query.mockResolvedValue({ rows: [{ tmdb_id: 123 }] });

      await movieModel.importApprovedMovie(
        pool,
        { id: 123, title: "Minimal Movie" },
        "upcoming",
        12,
        false,
      );

      const values = pool.query.mock.calls[0][1];

      expect(values[6]).toBeNull(); // Runtime
      expect(values[9]).toBeNull(); // Certification
      expect(values[10]).toBe(false); // Age verification
      expect(values[11]).toBeNull(); // TMDB rating
      expect(values[12]).toBeNull(); // KAVI data
    });

    it("should ignore invalid TMDB ratings", async () => {
      pool.query.mockResolvedValue({ rows: [{}] });

      await movieModel.importApprovedMovie(
        pool,
        { ...movie, vote_average: 15 },
        "on-screen",
        12,
        false,
      );

      expect(pool.query.mock.calls[0][1][11]).toBeNull();
    });
  });

  describe("getMovieByTmdbId", () => {
    it("should return a movie by TMDB ID", async () => {
      const movie = { tmdb_id: 123, title: "Test Movie" };
      pool.query.mockResolvedValue({ rows: [movie] });

      await expect(movieModel.getMovieByTmdbId(pool, 123)).resolves.toEqual(
        movie,
      );
    });

    it("should return undefined when the movie is not found", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        movieModel.getMovieByTmdbId(pool, 123),
      ).resolves.toBeUndefined();
    });
  });

  describe("getApprovedMoviesByCategory", () => {
    it("should return approved movies in a valid category", async () => {
      const movies = [{ tmdb_id: 123, title: "Test Movie" }];
      pool.query.mockResolvedValue({ rows: movies });

      await expect(
        movieModel.getApprovedMoviesByCategory(pool, "on-screen"),
      ).resolves.toEqual(movies);
    });

    it("should reject an invalid category", async () => {
      await expect(
        movieModel.getApprovedMoviesByCategory(pool, "archived"),
      ).rejects.toThrow("Invalid movie category.");
    });
  });

  describe("getApprovedMovieByTmdbId", () => {
    it("should return an active approved movie", async () => {
      const movie = { tmdb_id: 123, is_active: true };
      pool.query.mockResolvedValue({ rows: [movie] });

      await expect(
        movieModel.getApprovedMovieByTmdbId(pool, 123),
      ).resolves.toEqual(movie);
    });

    it("should return undefined when no approved movie exists", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        movieModel.getApprovedMovieByTmdbId(pool, 123),
      ).resolves.toBeUndefined();
    });
  });

  describe("getAllImportedMovies", () => {
    it("should return all imported movies", async () => {
      const movies = [{ tmdb_id: 123 }, { tmdb_id: 456 }];
      pool.query.mockResolvedValue({ rows: movies });

      await expect(movieModel.getAllImportedMovies(pool)).resolves.toEqual(
        movies,
      );
    });
  });

  describe("updateMovieStatus", () => {
    let client;

    beforeEach(() => {
      client = {
        query: jest.fn(),
        release: jest.fn(),
      };
      pool.connect.mockResolvedValue(client);
    });

    it("should activate an existing movie", async () => {
      client.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({
          rows: [{ tmdb_id: 123, is_active: true }],
        })
        .mockResolvedValueOnce({});

      const result = await movieModel.updateMovieStatus(pool, 123, true);

      expect(result.is_active).toBe(true);
      expect(client.query).toHaveBeenCalledWith("COMMIT");
      expect(client.release).toHaveBeenCalled();
    });

    it("should disable a movie when it has no showtimes", async () => {
      client.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 0 })
        .mockResolvedValueOnce({
          rows: [{ tmdb_id: 123, is_active: false }],
        })
        .mockResolvedValueOnce({});

      const result = await movieModel.updateMovieStatus(pool, 123, false);

      expect(result.is_active).toBe(false);
      expect(client.query).toHaveBeenCalledWith("COMMIT");
    });

    it("should block disabling a movie that has showtimes", async () => {
      client.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({});

      const result = await movieModel.updateMovieStatus(pool, 123, false);

      expect(result).toEqual({
        blocked: true,
        reason: "existing_showtimes",
      });
      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
      expect(client.release).toHaveBeenCalled();
    });

    it("should return null when the movie does not exist", async () => {
      client.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 0 })
        .mockResolvedValueOnce({});

      const result = await movieModel.updateMovieStatus(pool, 123, true);

      expect(result).toBeNull();
      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    });

    it("should reject an invalid TMDB ID", async () => {
      await expect(
        movieModel.updateMovieStatus(pool, "invalid", true),
      ).rejects.toThrow("A valid TMDB movie ID is required.");

      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("should reject a non-boolean movie status", async () => {
      await expect(
        movieModel.updateMovieStatus(pool, 123, "yes"),
      ).rejects.toThrow("Movie status must be true or false.");

      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("should rollback and rethrow database errors", async () => {
      client.query
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(new Error("Database error"))
        .mockResolvedValueOnce({});

      await expect(
        movieModel.updateMovieStatus(pool, 123, true),
      ).rejects.toThrow("Database error");

      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
      expect(client.release).toHaveBeenCalled();
    });
  });

  describe("deleteMovie", () => {
    it("should block deletion when future showtimes exist", async () => {
      pool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 10 }],
      });

      const result = await movieModel.deleteMovie(pool, 123);

      expect(result).toEqual({
        deleted: false,
        reason: "future_showtimes",
      });
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    it("should delete a movie when no future showtimes exist", async () => {
      pool.query
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ tmdb_id: 123 }],
        });

      const result = await movieModel.deleteMovie(pool, 123);

      expect(result).toEqual({
        deleted: true,
        tmdbId: 123,
      });
      expect(pool.query).toHaveBeenCalledTimes(2);
    });

    it("should return null when the movie does not exist", async () => {
      pool.query
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] });

      await expect(movieModel.deleteMovie(pool, 123)).resolves.toBeNull();
    });
  });
});
