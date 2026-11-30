async function createPrivateScreeningRequest(pool, requestData) {
  const {
    auditoriumId,
    movieId,
    requestedMovieTitle,
    preferredDate,
    preferredStartTime,
    guestCount,
    companyName,
    contactPerson,
    email,
    phone,
    refreshments,
    additionalNotes,
  } = requestData;

  const numericMovieId = Number(movieId);

  if (
    movieId === undefined ||
    movieId === null ||
    String(movieId).trim() === "" ||
    !Number.isSafeInteger(numericMovieId) ||
    numericMovieId <= 0
  ) {
    const error = new Error("Please select a valid movie.");
    error.status = 400;
    throw error;
  }

  const movieResult = await pool.query(
    `SELECT tmdb_id, title
     FROM public.movies
     WHERE tmdb_id = $1
       AND is_active = TRUE`,
    [numericMovieId],
  );

  if (movieResult.rows.length === 0) {
    const error = new Error(
      "Selected movie does not exist or is not available.",
    );
    error.status = 400;
    throw error;
  }

  const auditoriumResult = await pool.query(
    `SELECT id, name, capacity
     FROM public.auditoriums
     WHERE id = $1`,
    [auditoriumId],
  );

  if (auditoriumResult.rows.length === 0) {
    const error = new Error("Selected theater does not exist.");
    error.status = 404;
    throw error;
  }

  const auditorium = auditoriumResult.rows[0];

  if (guestCount > auditorium.capacity) {
    const error = new Error(
      `This theater can accommodate up to ${auditorium.capacity} guests.`,
    );
    error.status = 400;
    throw error;
  }

  const result = await pool.query(
    `INSERT INTO public.private_screening_requests (
      auditorium_id,
      movie_id,
      requested_movie_title,
      preferred_date,
      preferred_start_time,
      guest_count,
      company_name,
      contact_person,
      email,
      phone,
      refreshments,
      additional_notes,
      status
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pending')
    RETURNING *`,
    [
      auditoriumId,
      numericMovieId,
      requestedMovieTitle,
      preferredDate,
      preferredStartTime,
      guestCount,
      companyName,
      contactPerson,
      email,
      phone,
      refreshments,
      additionalNotes || null,
    ],
  );

  return result.rows[0];
}

async function getAllPrivateScreeningRequests(pool) {
  const result = await pool.query(
    `SELECT
       r.*,
       a.name AS auditorium_name
     FROM public.private_screening_requests r
     LEFT JOIN public.auditoriums a
       ON r.auditorium_id = a.id
     ORDER BY r.created_at DESC`,
  );

  return result.rows;
}

async function updatePrivateScreeningStatus(
  pool,
  id,
  status,
  adminNotes,
  movieId,
  privatePrice,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const requestResult = await client.query(
      `SELECT *
       FROM public.private_screening_requests
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );

    if (requestResult.rows.length === 0) {
      const error = new Error("Private screening request not found.");
      error.status = 404;
      throw error;
    }

    const request = requestResult.rows[0];

    // Only pending requests can be reviewed.
    if (request.status !== "pending") {
      const error = new Error(
        `This request is already ${request.status} and cannot be reviewed again.`,
      );
      error.status = 400;
      throw error;
    }

    if (!["approved", "rejected", "cancelled"].includes(status)) {
      const error = new Error("Invalid private screening status.");
      error.status = 400;
      throw error;
    }

    if (status === "approved") {
      // Use the movie ID sent by the admin, or fall back
      // to the movie ID saved when the customer submitted the request.
      const effectiveMovieId =
        movieId !== undefined &&
        movieId !== null &&
        String(movieId).trim() !== ""
          ? movieId
          : request.movie_id;

      const numericMovieId = Number(effectiveMovieId);

      if (
        effectiveMovieId === undefined ||
        effectiveMovieId === null ||
        String(effectiveMovieId).trim() === "" ||
        !Number.isSafeInteger(numericMovieId) ||
        numericMovieId <= 0
      ) {
        const error = new Error(
          "This request does not have a valid movie ID. Please check the selected movie.",
        );
        error.status = 400;
        throw error;
      }

      // Get the movie and its original price.
      const movieResult = await client.query(
        `SELECT tmdb_id, title, original_price
         FROM public.movies
         WHERE tmdb_id = $1
           AND is_active = TRUE`,
        [numericMovieId],
      );

      if (movieResult.rows.length === 0) {
        const error = new Error(
          "The selected movie does not exist or is not available.",
        );
        error.status = 400;
        throw error;
      }

      const movie = movieResult.rows[0];

      // Use the admin-provided price when available.
      // Otherwise, use the movie's original price.
      const effectivePrice =
        privatePrice !== undefined &&
        privatePrice !== null &&
        String(privatePrice).trim() !== ""
          ? privatePrice
          : movie.original_price;

      const price = Number(effectivePrice);

      if (
        effectivePrice === undefined ||
        effectivePrice === null ||
        String(effectivePrice).trim() === "" ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        const error = new Error(
          "A valid private screening price could not be determined.",
        );
        error.status = 400;
        throw error;
      }

      // Create the actual private showtime.
      // The database trigger calculates ends_at using the movie runtime.
      const showtimeResult = await client.query(
        `INSERT INTO public.showtimes (
           movie_id,
           auditorium_id,
           show_date,
           start_time,
           price,
           screening_type,
           original_price,
           price_increase_enabled
         )
         VALUES (
           $1,
           $2,
           $3,
           $4,
           $5,
           'private',
           $6,
           FALSE
         )
         RETURNING
           id,
           movie_id,
           auditorium_id,
           show_date,
           start_time,
           price,
           ends_at`,
        [
          numericMovieId,
          request.auditorium_id,
          request.preferred_date,
          request.preferred_start_time,
          price,
          movie.original_price,
        ],
      );

      const showtime = showtimeResult.rows[0];

      // Approve the request and link it to the created showtime.
      const updateResult = await client.query(
        `UPDATE public.private_screening_requests
         SET status = 'approved',
             movie_id = $1,
             showtime_id = $2,
             admin_notes = $3,
             reviewed_at = CURRENT_TIMESTAMP
         WHERE id = $4
         RETURNING *`,
        [numericMovieId, showtime.id, adminNotes || null, id],
      );

      await client.query("COMMIT");

      return {
        ...updateResult.rows[0],
        created_showtime: showtime,
      };
    }

    // Rejection and cancellation do not create showtimes.
    const updateResult = await client.query(
      `UPDATE public.private_screening_requests
       SET status = $1,
           admin_notes = $2,
           reviewed_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [status, adminNotes || null, id],
    );

    await client.query("COMMIT");

    return updateResult.rows[0];
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Transaction rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  createPrivateScreeningRequest,
  getAllPrivateScreeningRequests,
  updatePrivateScreeningStatus,
};
