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
    location,
    yTunnus,
    cateringType,
    earlyDateRequested,
    refreshments,
    additionalNotes,
  } = requestData;

  // Validate movie ID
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

  // Check that the selected movie exists and is active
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

  // Validate location
  if (!["Oulu", "Tampere"].includes(location)) {
    const error = new Error("Please select Oulu or Tampere.");
    error.status = 400;
    throw error;
  }

  // Check auditorium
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

  // Validate guest count: minimum 20, maximum 200
  const guests = Number(guestCount);

  if (!Number.isInteger(guests) || guests < 20 || guests > 200) {
    const error = new Error("Guest count must be between 20 and 200.");
    error.status = 400;
    throw error;
  }

  // Check auditorium capacity
  if (guests > auditorium.capacity) {
    const error = new Error(
      `This theater can accommodate up to ${auditorium.capacity} guests.`,
    );
    error.status = 400;
    throw error;
  }

  // Validate earlier-date option
  const isEarlyRequest = earlyDateRequested === true;
  let validPreferredDate = null;

  if (!isEarlyRequest) {
    if (
      typeof preferredDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)
    ) {
      const error = new Error("Please select a valid preferred date.");
      error.status = 400;
      throw error;
    }

    const requestedDate = new Date(`${preferredDate}T00:00:00.000Z`);

    if (
      Number.isNaN(requestedDate.getTime()) ||
      requestedDate.toISOString().slice(0, 10) !== preferredDate
    ) {
      const error = new Error("Invalid preferred date.");
      error.status = 400;
      throw error;
    }

    const today = new Date();
    const minimumDate = new Date(
      Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate() + 15,
      ),
    );

    if (requestedDate < minimumDate) {
      const error = new Error(
        "Please request a date at least 15 days in advance.",
      );
      error.status = 400;
      throw error;
    }

    validPreferredDate = preferredDate;
  }

  // Validate start time
  if (
    typeof preferredStartTime !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredStartTime)
  ) {
    const error = new Error("Invalid start time.");
    error.status = 400;
    throw error;
  }

  // Validate catering option
  const validCateringTypes = ["none", "refreshments", "buffet", "custom"];

  if (!validCateringTypes.includes(cateringType)) {
    const error = new Error("Please select a valid catering option.");
    error.status = 400;
    throw error;
  }

  // Validate company information
  if (
    !companyName?.trim() ||
    !contactPerson?.trim() ||
    !email?.trim() ||
    !phone?.trim() ||
    !yTunnus?.trim()
  ) {
    const error = new Error("Please fill in all required company details.");
    error.status = 400;
    throw error;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    const error = new Error("Please provide a valid email address.");
    error.status = 400;
    throw error;
  }

  if (!/^\d{7}-\d$/.test(yTunnus.trim())) {
    const error = new Error("Please enter Y-tunnus in the format 1234567-8.");
    error.status = 400;
    throw error;
  }

  // Keep the existing refreshments field compatible
  const requiresRefreshments = cateringType !== "none";

  // Save request, including the new fields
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
      location,
      y_tunnus,
      catering_type,
      early_date_requested,
      status
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9,
      $10, $11, $12, $13, $14, $15, $16, 'pending'
    )
    RETURNING *`,
    [
      auditoriumId,
      numericMovieId,
      requestedMovieTitle.trim(),
      validPreferredDate,
      preferredStartTime,
      guests,
      companyName.trim(),
      contactPerson.trim(),
      email.trim(),
      phone.trim(),
      requiresRefreshments,
      additionalNotes?.trim() || null,
      location,
      yTunnus.trim(),
      cateringType,
      isEarlyRequest,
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

async function getEligibleEarlyPrivateScreeningRequests(pool) {
  const result = await pool.query(
    `SELECT
       r.id,
       r.company_name,
       r.contact_person,
       r.requested_movie_title,
       r.movie_id,
       r.auditorium_id,
       i.screening_date,
       i.screening_time
     FROM public.private_screening_requests r
     JOIN public.private_screening_invoices i
       ON i.private_screening_request_id = r.id
     WHERE r.status = 'pending'
       AND r.early_date_requested = TRUE
       AND r.showtime_id IS NULL
     ORDER BY r.created_at ASC`,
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
  adminSelectedDate,
  adminSelectedStartTime,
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
      // Lock and verify the invoice before confirming the booking.
      const invoiceResult = await client.query(
        `SELECT status,
          screening_date::text AS screening_date,
          TO_CHAR(screening_time, 'HH24:MI') AS screening_time,
          price
          FROM public.private_screening_invoices
          WHERE private_screening_request_id = $1
          FOR UPDATE`,
        [id],
      );

      if (
        invoiceResult.rows.length === 0 ||
        invoiceResult.rows[0].status !== "paid"
      ) {
        const error = new Error(
          "Invoice must be paid before approving the private screening.",
        );
        error.status = 400;
        throw error;
      }

      const invoice = invoiceResult.rows[0];

      const effectiveMovieId =
        movieId !== undefined &&
        movieId !== null &&
        String(movieId).trim() !== ""
          ? movieId
          : request.movie_id;

      const numericMovieId = Number(effectiveMovieId);

      if (!Number.isSafeInteger(numericMovieId) || numericMovieId <= 0) {
        const error = new Error("Please select a valid movie.");
        error.status = 400;
        throw error;
      }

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

      const effectivePrice =
        privatePrice !== undefined &&
        privatePrice !== null &&
        String(privatePrice).trim() !== ""
          ? privatePrice
          : movie.original_price;

      const price = Number(effectivePrice);

      if (!Number.isFinite(price) || price < 0) {
        const error = new Error("Please enter a valid screening price.");
        error.status = 400;
        throw error;
      }

      let finalDate;
      let finalTime;
      let showtime = null;

      if (request.early_date_requested === true) {
        // EARLY-DATE REQUEST:
        // The invoice contains the date and time selected by the admin.
        finalDate = invoice.screening_date;
        finalTime = invoice.screening_time;

        if (!finalDate || !finalTime) {
          const error = new Error(
            "The invoice must contain a screening date and time.",
          );
          error.status = 400;
          throw error;
        }

        // The scheduler must already have created and linked the showtime.
        if (!request.showtime_id) {
          const error = new Error(
            "Create and link the private showtime in the scheduler before confirming this request.",
          );
          error.status = 400;
          throw error;
        }

        // Retrieve the existing showtime. Do not create another one.
        const showtimeResult = await client.query(
          `SELECT
             id,
             movie_id,
             auditorium_id,
             show_date,
             TO_CHAR(start_time, 'HH24:MI') AS start_time,
             price,
             ends_at,
             screening_type
           FROM public.showtimes
           WHERE id = $1
           FOR UPDATE`,
          [request.showtime_id],
        );

        if (showtimeResult.rows.length === 0) {
          const error = new Error(
            "The linked private showtime could not be found.",
          );
          error.status = 400;
          throw error;
        }

        showtime = showtimeResult.rows[0];

        const invoiceDate = String(finalDate).slice(0, 10);
        const invoiceTime = String(finalTime).slice(0, 5);
        const showtimeDate = new Date(showtime.show_date)
          .toISOString()
          .slice(0, 10);
        const showtimeTime = String(showtime.start_time).slice(0, 5);

        // Verify that the linked showtime belongs to this request.
        if (
          showtime.screening_type !== "private" ||
          Number(showtime.movie_id) !== numericMovieId ||
          String(showtime.auditorium_id) !== String(request.auditorium_id) ||
          showtimeDate !== invoiceDate ||
          showtimeTime !== invoiceTime
        ) {
          const error = new Error(
            "The linked showtime does not match the request and invoice details.",
          );
          error.status = 400;
          throw error;
        }

        finalDate = invoiceDate;
        finalTime = invoiceTime;
      } else {
        // NORMAL-DATE REQUEST:
        // Automatically create the private showtime after payment.
        finalDate = invoice.screening_date;
        finalTime = invoice.screening_time;

        if (!finalDate || !finalTime) {
          const error = new Error("Please select a screening date and time.");
          error.status = 400;
          throw error;
        }

        finalDate = String(finalDate).slice(0, 10);
        finalTime = String(finalTime).slice(0, 5);
      }

      // Validate the final date.
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(finalDate))) {
        const error = new Error("Invalid screening date.");
        error.status = 400;
        throw error;
      }

      const parsedDate = new Date(`${finalDate}T00:00:00.000Z`);

      if (
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== finalDate
      ) {
        const error = new Error("Invalid screening date.");
        error.status = 400;
        throw error;
      }

      // Validate the final start time.
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(finalTime))) {
        const error = new Error("Invalid screening start time.");
        error.status = 400;
        throw error;
      }

      // Only normal-date requests create a showtime here.
      // Early-date requests already have their scheduler-created showtime.
      if (request.early_date_requested === false) {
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
           VALUES ($1, $2, $3, $4, $5, 'private', $6, FALSE)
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
            finalDate,
            finalTime,
            price,
            movie.original_price,
          ],
        );

        showtime = showtimeResult.rows[0];
      }

      // For early requests, this preserves the existing showtime_id.
      // For normal requests, it saves the newly created showtime_id.
      const updateResult = await client.query(
        `UPDATE public.private_screening_requests
          SET status = 'approved',
          movie_id = $1,
          showtime_id = $2,
          admin_selected_date = $3,
          admin_selected_start_time = $4,
          admin_notes = $5,
          reviewed_at = CURRENT_TIMESTAMP
          WHERE id = $6
          RETURNING
          *,
          (
        SELECT a.name
          FROM public.auditoriums a
          WHERE a.id = public.private_screening_requests.auditorium_id
          ) AS auditorium_name`,
        [
          numericMovieId,
          showtime.id,
          finalDate,
          finalTime,
          adminNotes || null,
          id,
        ],
      );

      await client.query("COMMIT");

      return {
        ...updateResult.rows[0],
        created_showtime: showtime,
      };
    }

    // Rejected or cancelled requests do not create showtimes.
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

async function createPrivateScreeningInvoice(
  pool,
  requestId,
  price,
  vatRate,
  dueDate,
  screeningDate,
  screeningTime,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the screening request while creating its invoice.
    const requestResult = await client.query(
      `SELECT *
       FROM public.private_screening_requests
       WHERE id = $1
       FOR UPDATE`,
      [requestId],
    );

    if (requestResult.rows.length === 0) {
      const error = new Error("Private screening request not found.");
      error.status = 404;
      throw error;
    }

    const screening = requestResult.rows[0];

    // An invoice can only be created while the request is pending.
    if (screening.status !== "pending") {
      throw new Error(
        "Private screening request must be pending before an invoice can be created.",
      );
    }

    // Prevent duplicate invoices.
    const existingInvoice = await client.query(
      `SELECT id
       FROM public.private_screening_invoices
       WHERE private_screening_request_id = $1`,
      [requestId],
    );

    if (existingInvoice.rows.length > 0) {
      const error = new Error("An invoice already exists for this request.");
      error.status = 409;
      throw error;
    }

    // Validate price and VAT.
    const invoicePrice = Number(price);
    const invoiceVatRate = Number(vatRate);

    if (
      !Number.isFinite(invoicePrice) ||
      invoicePrice < 0 ||
      !Number.isFinite(invoiceVatRate) ||
      invoiceVatRate < 0
    ) {
      const error = new Error("Invalid invoice price or VAT rate.");
      error.status = 400;
      throw error;
    }

    // Validate invoice due date.
    if (typeof dueDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      const error = new Error("Please provide a valid invoice due date.");
      error.status = 400;
      throw error;
    }

    const parsedDueDate = new Date(`${dueDate}T00:00:00.000Z`);

    if (
      Number.isNaN(parsedDueDate.getTime()) ||
      parsedDueDate.toISOString().slice(0, 10) !== dueDate
    ) {
      const error = new Error("Invalid invoice due date.");
      error.status = 400;
      throw error;
    }

    // Use the dates entered by the admin first.
    // Fall back to the dates already stored on the request.
    const finalScreeningDate =
      screeningDate ||
      screening.admin_selected_date ||
      screening.preferred_date;

    const finalScreeningTime =
      screeningTime ||
      screening.admin_selected_start_time ||
      screening.preferred_start_time;

    // Validate screening date.
    if (
      typeof finalScreeningDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(finalScreeningDate)
    ) {
      const error = new Error(
        "Please select a valid screening date before creating the invoice.",
      );
      error.status = 400;
      throw error;
    }

    const parsedScreeningDate = new Date(`${finalScreeningDate}T00:00:00.000Z`);

    if (
      Number.isNaN(parsedScreeningDate.getTime()) ||
      parsedScreeningDate.toISOString().slice(0, 10) !== finalScreeningDate
    ) {
      const error = new Error("Invalid screening date.");
      error.status = 400;
      throw error;
    }

    // Validate screening time.
    if (
      typeof finalScreeningTime !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(finalScreeningTime)
    ) {
      const error = new Error(
        "Please select a valid screening time before creating the invoice.",
      );
      error.status = 400;
      throw error;
    }

    const totalAmount = Number(
      (invoicePrice * (1 + invoiceVatRate / 100)).toFixed(2),
    );

    // Reserve a unique database ID for the invoice number.
    const idResult = await client.query(
      `SELECT nextval(
         pg_get_serial_sequence(
           'public.private_screening_invoices',
           'id'
         )
       ) AS id`,
    );

    const invoiceId = Number(idResult.rows[0].id);
    const year = new Date().getFullYear();

    const invoiceNumber = `RIO-${year}-${String(invoiceId).padStart(5, "0")}`;

    // Create the invoice with the final screening date and time.
    const invoiceResult = await client.query(
      `INSERT INTO public.private_screening_invoices (
         id,
         private_screening_request_id,
         invoice_number,
         price,
         vat_rate,
         total_amount,
         due_date,
         screening_date,
         screening_time
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        invoiceId,
        requestId,
        invoiceNumber,
        invoicePrice,
        invoiceVatRate,
        totalAmount,
        dueDate,
        finalScreeningDate,
        finalScreeningTime,
      ],
    );

    await client.query("COMMIT");

    return invoiceResult.rows[0];
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Invoice transaction rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}

async function getPrivateScreeningInvoice(pool, requestId) {
  const result = await pool.query(
    `SELECT
       i.*,
       r.company_name,
       r.contact_person,
       r.email,
       r.phone,
       r.y_tunnus,
       r.requested_movie_title,
       r.location,
       r.status AS screening_status
     FROM public.private_screening_invoices i
     JOIN public.private_screening_requests r
       ON r.id = i.private_screening_request_id
     WHERE i.private_screening_request_id = $1`,
    [requestId],
  );

  if (result.rows.length === 0) {
    const error = new Error("Invoice not found.");
    error.status = 404;
    throw error;
  }

  return result.rows[0];
}

async function markPrivateScreeningInvoiceSent(pool, invoiceId) {
  const result = await pool.query(
    `UPDATE public.private_screening_invoices
     SET status = 'sent',
         sent_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
       AND status = 'unsent'
     RETURNING *`,
    [invoiceId],
  );

  if (result.rows.length === 0) {
    const error = new Error(
      "Invoice not found, already sent, or already paid.",
    );
    error.status = 409;
    throw error;
  }

  return result.rows[0];
}

async function markPrivateScreeningInvoicePaid(pool, invoiceId) {
  const result = await pool.query(
    `UPDATE private_screening_invoices
     SET status = 'paid',
         paid_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
       AND status = 'sent'
     RETURNING *`,
    [invoiceId],
  );

  if (result.rows.length === 0) {
    throw new Error("Invoice not found or has not been sent");
  }

  return result.rows[0];
}

module.exports = {
  createPrivateScreeningRequest,
  getAllPrivateScreeningRequests,
  updatePrivateScreeningStatus,
  createPrivateScreeningInvoice,
  getPrivateScreeningInvoice,
  markPrivateScreeningInvoiceSent,
  markPrivateScreeningInvoicePaid,
  getEligibleEarlyPrivateScreeningRequests,
};
