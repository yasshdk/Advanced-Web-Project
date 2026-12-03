const { calculateTicketPrice } = require("../services/PricingRules");

// Legacy function retained for compatibility.
// Public routes must not use this to automatically save TMDB movies.
async function saveMovieToDB(pool, movie) {
  const query = `
    INSERT INTO movies (
      tmdb_id,
      title,
      poster_path,
      release_date,
      overview
    )
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (tmdb_id)
    DO UPDATE SET
      title = EXCLUDED.title,
      poster_path = EXCLUDED.poster_path,
      release_date = EXCLUDED.release_date,
      overview = EXCLUDED.overview
    RETURNING *;
  `;

  const values = [
    movie.id,
    movie.title || movie.name,
    movie.poster_path || null,
    movie.release_date || movie.first_air_date || null,
    movie.overview || "",
  ];

  const result = await pool.query(query, values);
  return result.rows[0];
}

// Import a movie explicitly selected by an admin.

//
// Import a movie explicitly selected by an admin.
async function importApprovedMovie(
  pool,
  movie,
  catalogueCategory,
  originalPrice,
  increaseEnabled,
) {
  const tmdbId = Number(movie.id);

  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    throw new Error("A valid TMDB movie ID is required.");
  }

  if (!["on-screen", "upcoming"].includes(catalogueCategory)) {
    throw new Error("Category must be on-screen or upcoming.");
  }

  if (typeof increaseEnabled !== "boolean") {
    throw new Error("Price increase setting must be true or false.");
  }

  const pricing = calculateTicketPrice(originalPrice, increaseEnabled);

  const runtimeMinutes =
    Number.isInteger(movie.runtime) && movie.runtime > 0 ? movie.runtime : null;

  // TMDB audience rating, between 0 and 10.
  const tmdbRating =
    Number.isFinite(Number(movie.vote_average)) &&
    movie.vote_average !== null &&
    movie.vote_average !== undefined &&
    Number(movie.vote_average) >= 0 &&
    Number(movie.vote_average) <= 10
      ? Number(movie.vote_average)
      : null;

  // Finnish age classification.
  const finnishCertification =
    typeof movie.finnish_certification === "string" &&
    movie.finnish_certification.trim() !== ""
      ? movie.finnish_certification.trim()
      : null;

  const requiresAgeVerification = ["16", "18"].includes(finnishCertification);

  // Complete KAVI classification record.
  const kaviData =
    movie.kavi_data &&
    typeof movie.kavi_data === "object" &&
    !Array.isArray(movie.kavi_data)
      ? JSON.stringify(movie.kavi_data)
      : null;

  const query = `
    INSERT INTO movies (
      tmdb_id,
      title,
      poster_path,
      release_date,
      overview,
      catalogue_category,
      runtime_minutes,
      original_price,
      price_increase_enabled,
      finnish_certification,
      requires_age_verification,
      tmdb_rating,
      kavi_data
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    ON CONFLICT (tmdb_id)
    DO UPDATE SET
      title = EXCLUDED.title,
      poster_path = EXCLUDED.poster_path,
      release_date = EXCLUDED.release_date,
      overview = EXCLUDED.overview,
      catalogue_category = EXCLUDED.catalogue_category,
      runtime_minutes = EXCLUDED.runtime_minutes,
      original_price = EXCLUDED.original_price,
      price_increase_enabled = EXCLUDED.price_increase_enabled,
      finnish_certification = EXCLUDED.finnish_certification,
      tmdb_rating = EXCLUDED.tmdb_rating,
      kavi_data = EXCLUDED.kavi_data,
      requires_age_verification = EXCLUDED.requires_age_verification
    RETURNING *;
  `;

  const values = [
    tmdbId,
    movie.title || "",
    movie.poster_path || null,
    movie.release_date || null,
    movie.overview || "",
    catalogueCategory,
    runtimeMinutes,
    pricing.originalPrice,
    increaseEnabled,
    finnishCertification,
    requiresAgeVerification,
    tmdbRating,
    kaviData,
  ];

  const result = await pool.query(query, values);

  return {
    movie: result.rows[0],
    pricing,
  };
}

// Find a movie by TMDB ID.
async function getMovieByTmdbId(pool, tmdbId) {
  const result = await pool.query("SELECT * FROM movies WHERE tmdb_id = $1", [
    tmdbId,
  ]);

  return result.rows[0];
}

// Get active, approved movies by category for public pages.

// Get active, approved movies by category for public pages.
async function getApprovedMoviesByCategory(pool, category) {
  if (!["on-screen", "upcoming"].includes(category)) {
    throw new Error("Invalid movie category.");
  }

  const result = await pool.query(
    `
      SELECT
        tmdb_id AS id,
        tmdb_id,
        title,
        poster_path,
        release_date,
        overview,
        catalogue_category,
        runtime_minutes,
        original_price,
        price_increase_enabled,
        finnish_certification,
        requires_age_verification,
        tmdb_rating,
        kavi_data
      FROM movies
      WHERE catalogue_category = $1
        AND is_active = TRUE
      ORDER BY release_date DESC NULLS LAST, title ASC;
    `,
    [category],
  );

  return result.rows;
}

// Find an active, approved movie for public movie details.
async function getApprovedMovieByTmdbId(pool, tmdbId) {
  const result = await pool.query(
    `
      SELECT *
      FROM movies
      WHERE tmdb_id = $1
        AND catalogue_category IN ('on-screen', 'upcoming')
        AND is_active = TRUE;
    `,
    [tmdbId],
  );

  return result.rows[0];
}

// Get every imported movie, including disabled movies, for administrators.
async function getAllImportedMovies(pool) {
  const result = await pool.query(`
    SELECT
      tmdb_id AS id,
      tmdb_id,
      title,
      poster_path,
      release_date,
      overview,
      catalogue_category,
      runtime_minutes,
      original_price,
      price_increase_enabled,
      finnish_certification,
      requires_age_verification,
      is_active
    FROM movies
    ORDER BY title ASC;
  `);

  return result.rows;
}

// Enable or disable an imported movie.

async function updateMovieStatus(pool, tmdbId, isActive) {
  const parsedTmdbId = Number(tmdbId);

  if (!Number.isInteger(parsedTmdbId) || parsedTmdbId <= 0) {
    throw new Error("A valid TMDB movie ID is required.");
  }

  if (typeof isActive !== "boolean") {
    throw new Error("Movie status must be true or false.");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Check that the movie exists and lock its row.
    const movieResult = await client.query(
      `
        SELECT tmdb_id
        FROM movies
        WHERE tmdb_id = $1
        FOR UPDATE;
      `,
      [parsedTmdbId],
    );

    if (movieResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    // Only check showtimes when disabling the movie.
    if (isActive === false) {
      const showtimesResult = await client.query(
        `
          SELECT id
          FROM showtimes
          WHERE movie_id = $1
          LIMIT 1;
        `,
        [parsedTmdbId],
      );

      if (showtimesResult.rowCount > 0) {
        await client.query("ROLLBACK");

        return {
          blocked: true,
          reason: "existing_showtimes",
        };
      }
    }

    // Enable or disable the movie.
    const result = await client.query(
      `
        UPDATE movies
        SET is_active = $2
        WHERE tmdb_id = $1
        RETURNING
          tmdb_id AS id,
          tmdb_id,
          title,
          poster_path,
          catalogue_category,
          is_active;
      `,
      [parsedTmdbId, isActive],
    );

    await client.query("COMMIT");

    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Delete an imported movie only if it has no future showtimes.
async function deleteMovie(pool, tmdbId) {
  const showtimesResult = await pool.query(
    `
      SELECT id
      FROM showtimes
      WHERE movie_id = $1
        AND (show_date + start_time) > NOW()
      LIMIT 1;
    `,
    [tmdbId],
  );

  if (showtimesResult.rowCount > 0) {
    return {
      deleted: false,
      reason: "future_showtimes",
    };
  }

  const result = await pool.query(
    `
      DELETE FROM movies
      WHERE tmdb_id = $1
      RETURNING tmdb_id;
    `,
    [tmdbId],
  );

  if (result.rowCount === 0) {
    return null;
  }

  return {
    deleted: true,
    tmdbId: result.rows[0].tmdb_id,
  };
}

module.exports = {
  saveMovieToDB,
  importApprovedMovie,
  getMovieByTmdbId,
  getApprovedMoviesByCategory,
  getApprovedMovieByTmdbId,
  getAllImportedMovies,
  updateMovieStatus,
  deleteMovie,
};
