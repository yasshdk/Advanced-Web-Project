async function createPrivateScreeningRequest(pool, requestData) {
  const {
    auditoriumId,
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
    VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'pending')
    RETURNING *`,
    [
      auditoriumId,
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

async function createPrivateScreeningRequest(pool, requestData) {
  const {
    auditoriumId,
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
    VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'pending')
    RETURNING *`,
    [
      auditoriumId,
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
    `SELECT r.*, a.name AS auditorium_name 
     FROM public.private_screening_requests r
     LEFT JOIN public.auditoriums a ON r.auditorium_id = a.id
     ORDER BY r.created_at DESC`,
  );
  return result.rows;
}

async function updatePrivateScreeningStatus(pool, id, status, adminNotes) {
  const result = await pool.query(
    `UPDATE public.private_screening_requests 
     SET status = $1, admin_notes = $2, reviewed_at = CURRENT_TIMESTAMP 
     WHERE id = $3 
     RETURNING *`,
    [status, adminNotes || null, id],
  );

  if (result.rows.length === 0) {
    const error = new Error("Private screening request not found.");
    error.status = 404;
    throw error;
  }

  return result.rows[0];
}

module.exports = {
  createPrivateScreeningRequest,
  getAllPrivateScreeningRequests,
  updatePrivateScreeningStatus,
};
