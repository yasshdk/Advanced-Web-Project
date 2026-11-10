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

module.exports = {
  createPrivateScreeningRequest,
};
