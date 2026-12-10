const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

// fetch the movie theaters details
export async function fetchAuditoriums() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/auditoriums`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Failed to fetch auditoriums");
    }

    return data;
  } catch (error) {
    console.error("Auditoriums API error:", error);
    return [];
  }
}

export async function submitPrivateScreeningRequest(requestData) {
  const response = await fetch(
    `${API_BASE_URL}/api/private-screenings/requests`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestData),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to submit private screening request",
    );
  }

  return data;
}

async function readApiResponse(response, fallbackMessage) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || data.error || fallbackMessage);
    error.status = response.status;
    throw error;
  }

  return data;
}

// --------------------------------------------------
// PUBLIC MOVIES
// --------------------------------------------------

export async function fetchMovieArtwork(tmdbId) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/movies/${tmdbId}/images`);

    return readApiResponse(response, "Failed to fetch movie artwork");
  } catch (error) {
    console.error("Movie artwork API error:", error);
    return null;
  }
}

export async function fetchNowPlayingMovies() {
  const response = await fetch(`${API_BASE_URL}/api/movies/now-playing`);

  return readApiResponse(response, "Failed to fetch now playing movies");
}

export async function fetchUpcomingMovies() {
  const response = await fetch(`${API_BASE_URL}/api/movies/upcoming`);

  return readApiResponse(response, "Failed to fetch upcoming movies");
}

export async function fetchCarouselMovies() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/movies/now-playing`);

    if (!response.ok) {
      throw new Error("Failed to fetch carousel movies");
    }

    const data = await response.json();
    return data.slice(0, 5);
  } catch (error) {
    console.error("API error:", error);
    return [];
  }
}

export async function fetchMovieDetails(tmdbId) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/movies/movie/${tmdbId}`);

    if (!response.ok) {
      throw new Error("Failed to fetch movie details");
    }

    return await response.json();
  } catch (error) {
    console.error("API error:", error);
    return null;
  }
}

//-----------------------------------------------------------------
//Showtime endpoint
//-----------------------------------------------------------------

export async function fetchMovieShowtimes(tmdbId, auditoriumId) {
  try {
    let url = `${API_BASE_URL}/api/showtimes/movie/${tmdbId}`;

    // Only append if auditoriumId has a valid value (not null or empty string)
    if (auditoriumId && auditoriumId !== "") {
      url += `?auditorium=${encodeURIComponent(auditoriumId)}`;
    }

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Failed to fetch showtimes");
    }

    return await response.json();
  } catch (error) {
    console.error("API error:", error);
    return [];
  }
}

// --------------------------------------------------
// STRIPE
// --------------------------------------------------

export async function createStripeCheckoutSession(paymentData) {
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/stripe/create-checkout-session`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(paymentData),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Failed to create checkout session");
    }

    return data;
  } catch (error) {
    console.error("Stripe API error:", error);
    throw error;
  }
}

export async function createReservationStripeCheckoutSession(
  reservationGroupId,
) {
  const response = await fetch(
    `${API_BASE_URL}/api/user/reservations/${encodeURIComponent(
      reservationGroupId,
    )}/stripe-checkout`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );

  return readApiResponse(
    response,
    "Failed to create reservation checkout session",
  );
}

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

export async function registerUser(userData) {
  const response = await fetch(`${API_BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(userData),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Registration failed");
  }

  return data;
}

export async function loginUser(email, password) {
  const response = await fetch(`${API_BASE_URL}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    credentials: "include",
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Login failed");
  }

  return data;
}

export async function checkAuthStatus() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/me`, {
      credentials: "include",
    });

    if (!response.ok) {
      return { isAuthenticated: false };
    }

    return await response.json();
  } catch (error) {
    console.error("Auth check error:", error);
    return { isAuthenticated: false };
  }
}

export async function logoutUser() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/logout`, {
      method: "POST",
      credentials: "include",
    });

    return await response.json();
  } catch (error) {
    console.error("Logout error:", error);
    throw error;
  }
}

// --------------------------------------------------
// ADMIN AND CASHIER DASHBOARDS
// --------------------------------------------------

export async function fetchAdminDashboard() {
  const response = await fetch(`${API_BASE_URL}/api/admin/dashboard`, {
    credentials: "include",
  });

  return readApiResponse(response, "Failed to fetch admin data");
}

export async function fetchAdminRevenue() {
  const response = await fetch(`${API_BASE_URL}/api/admin/revenue`, {
    credentials: "include",
  });

  return readApiResponse(response, "Failed to fetch revenue data");
}

export async function fetchCashierDashboard() {
  const response = await fetch(`${API_BASE_URL}/api/cashier/dashboard`, {
    credentials: "include",
  });

  return readApiResponse(response, "Failed to fetch cashier data");
}
//googlesheets analytics
export async function fetchAdminEmailEvents(page = 1, limit = 10) {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/email-events?page=${page}&limit=${limit}`,
    {
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to fetch email monitoring data");
}

// --------------------------------------------------
// ADMIN MOVIE MANAGEMENT
// --------------------------------------------------

export async function deleteAdminMovie(tmdbId) {
  const response = await fetch(`${API_BASE_URL}/api/movies/admin/${tmdbId}`, {
    method: "DELETE",
    credentials: "include",
  });

  return readApiResponse(response, "Failed to delete movie");
}

export async function fetchAdminMovieCandidates(category) {
  const endpoint = category === "upcoming" ? "upcoming" : "now-playing";

  const response = await fetch(
    `${API_BASE_URL}/api/movies/admin/candidates/${endpoint}`,
    {
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to fetch TMDB movie candidates");
}

export async function fetchAdminImportedMovies() {
  const response = await fetch(`${API_BASE_URL}/api/movies/admin/imported`, {
    credentials: "include",
  });

  return readApiResponse(response, "Failed to fetch imported movies");
}

export async function importAdminMovie({
  tmdbId,
  category,
  originalPrice,
  increaseEnabled,
}) {
  const response = await fetch(`${API_BASE_URL}/api/movies/admin/import`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({
      tmdbId,
      category,
      originalPrice: Number(originalPrice),
      increaseEnabled,
    }),
  });

  return readApiResponse(response, "Failed to import movie");
}

export async function updateAdminMovieStatus(tmdbId, isActive) {
  const response = await fetch(
    `${API_BASE_URL}/api/movies/admin/${tmdbId}/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({ isActive }),
    },
  );

  return readApiResponse(response, "Failed to update movie status");
}

// --------------------------------------------------
// ADMIN SHOWTIME SCHEDULING
// --------------------------------------------------

export async function fetchSchedulingMovies() {
  const response = await fetch(`${API_BASE_URL}/api/showtimes/admin/movies`, {
    credentials: "include",
  });

  return readApiResponse(response, "Failed to fetch movies for scheduling");
}

export async function fetchSchedulingAuditoriums() {
  const response = await fetch(
    `${API_BASE_URL}/api/showtimes/admin/auditoriums`,
    {
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to fetch auditoriums");
}

export async function fetchAdminShowtimeCalendar() {
  const response = await fetch(`${API_BASE_URL}/api/showtimes/admin/calendar`, {
    credentials: "include",
  });

  return readApiResponse(response, "Failed to fetch showtime calendar");
}

export async function fetchAdminMasterSchedule() {
  const response = await fetch(
    `${API_BASE_URL}/api/masterSchedule/admin/master-schedule`,
    {
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to fetch master schedule data");
}

export async function createAdminShowtime({
  movieId,
  auditoriumId,
  showDate,
  startTime,
  isPrivate = false,
  privateScreeningRequestId = null,
}) {
  const response = await fetch(`${API_BASE_URL}/api/showtimes/admin`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({
      movieId,
      auditoriumId,
      showDate,
      startTime,
      isPrivate,
      privateScreeningRequestId,
    }),
  });

  return readApiResponse(response, "Failed to create showtime");
}
/**
 * Delete an existing showtime (Admin).
 *
 * @param {number} showtimeId - ID of the showtime to delete.
 * @returns {Promise<Object>} API response confirming deletion.
 * @throws {Error} If the request fails.
 */
export async function deleteAdminShowtime(showtimeId) {
  const response = await fetch(
    `${API_BASE_URL}/api/showtimes/admin/${showtimeId}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to delete showtime");
}

// --------------------------------------------------
// USER BOOKINGS
// --------------------------------------------------

export async function fetchUserBookings() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/user/bookings`, {
      credentials: "include",
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to fetch bookings");
    }

    return data;
  } catch (error) {
    console.error("User bookings API error:", error);
    return [];
  }
}

// --------------------------------------------------
// ADMIN PRIVATE SCREENINGS
// --------------------------------------------------

export async function fetchAdminPrivateScreenings() {
  const response = await fetch(
    `${API_BASE_URL}/api/private-screenings/admin/requests`,
    {
      credentials: "include",
    },
  );

  return readApiResponse(
    response,
    "Failed to fetch private screening requests",
  );
}

export async function fetchEligibleEarlyPrivateScreeningRequests() {
  const response = await fetch(
    `${API_BASE_URL}/api/private-screenings/admin/eligible-early-requests`,
    { credentials: "include" },
  );

  return readApiResponse(
    response,
    "Failed to fetch eligible early private screening requests",
  );
}

export async function updatePrivateScreeningStatus(id, updateData) {
  const response = await fetch(
    `${API_BASE_URL}/api/private-screenings/admin/requests/${id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(updateData),
    },
  );

  return readApiResponse(response, "Failed to update private screening status");
}

export async function createPrivateScreeningInvoice(requestId, invoiceData) {
  const response = await fetch(
    `${API_BASE_URL}/api/private-screenings/admin/requests/${requestId}/invoice`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(invoiceData),
    },
  );

  return readApiResponse(response, "Failed to create invoice");
}

export async function fetchPrivateScreeningInvoice(requestId) {
  const response = await fetch(
    `${API_BASE_URL}/api/private-screenings/admin/requests/${requestId}/invoice`,
    {
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to fetch invoice");
}

export async function sendPrivateScreeningInvoice(invoiceId) {
  const response = await fetch(
    `${API_BASE_URL}/api/private-screenings/admin/invoices/${invoiceId}/send`,
    {
      method: "POST",
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to send invoice");
}

export async function markPrivateScreeningInvoicePaid(invoiceId) {
  const response = await fetch(
    `${API_BASE_URL}/api/private-screenings/admin/invoices/${invoiceId}/paid`,
    {
      method: "POST",
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to mark invoice as paid");
}

// --------------------------------------------------
// BOOKINGS & SEAT MANAGEMENT
// --------------------------------------------------

export async function fetchBookedSeats(showtimeId) {
  const response = await fetch(
    `${API_BASE_URL}/api/bookings/showtime/${showtimeId}`,
    {
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to fetch booked seats");
}

export async function createManualBooking({
  showtimeId,
  seatNumbers,
  customeremail,
}) {
  const response = await fetch(`${API_BASE_URL}/api/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ showtimeId, seatNumbers, customeremail }),
  });

  return readApiResponse(response, "Failed to create booking");
}

// Reservation helper function
export async function createSeatReservation(reservationData) {
  console.log("im here");
  const response = await fetch(`${API_BASE_URL}/api/bookings/reservations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include", // Ensures the user session cookie is sent to the backend
    body: JSON.stringify(reservationData),
  });

  return readApiResponse(response, "Failed to create reservation");
}

// --------------------------------------------------
// USER PROFILE & BOOKING MANAGEMENT
// --------------------------------------------------

export async function fetchUserProfileBookings() {
  const response = await fetch(`${API_BASE_URL}/api/user/bookings`, {
    credentials: "include",
  });
  return readApiResponse(response, "Failed to fetch user profile bookings");
}

export const cancelBookingGroup = async (reservationGroupId) => {
  const response = await fetch(
    `${API_BASE_URL}/api/user/reservations/${reservationGroupId}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to cancel reservation group");
  }

  return data;
};

// --------------------------------------------------
// USER BOOKINGS & CANCELLATIONS
// --------------------------------------------------

export async function cancelIndividualBooking(bookingId) {
  const response = await fetch(
    `${API_BASE_URL}/api/user/bookings/${bookingId}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );
  return readApiResponse(response, "Failed to cancel individual booking");
}

// --------------------------------------------------
// USER MOVIE NOTIFICATIONS
// --------------------------------------------------

// Subscribe the logged-in user to notifications for a movie
export async function subscribeToMovieNotifications(movieId) {
  const response = await fetch(`${API_BASE_URL}/api/user/notifications`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ movieId }),
  });

  return readApiResponse(
    response,
    "Failed to subscribe to movie notifications",
  );
}

// Check whether the logged-in user subscribed to a specific movie
export async function checkMovieNotification(movieId) {
  const response = await fetch(
    `${API_BASE_URL}/api/user/notifications/movie/${movieId}`,
    {
      credentials: "include",
    },
  );

  return readApiResponse(response, "Failed to check movie notification");
}

// --------------------------------------------------
// TEMPORARY SEAT HOLDS (5 MINUTES)
// --------------------------------------------------

// Hold multiple seats for five minutes.
// Only authenticated users can use this endpoint.
export async function holdSeats(showtimeId, seatNumbers) {
  console.log("im here");
  const response = await fetch(`${API_BASE_URL}/api/bookings/hold`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({
      showtimeId,
      seatNumbers,
    }),
  });

  return readApiResponse(response, "Failed to hold seats");
}

// Release multiple temporary seat holds.
export async function releaseSeats(showtimeId, seatNumbers) {
  const response = await fetch(`${API_BASE_URL}/api/bookings/hold`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({
      showtimeId,
      seatNumbers,
    }),
  });

  return readApiResponse(response, "Failed to release seats");
}

// --------------------------------------------------
// PUBLIC CINEMA SETTINGS
// --------------------------------------------------

export async function fetchPublicSettings() {
  const response = await fetch(`${API_BASE_URL}/api/public-settings`);

  return readApiResponse(response, "Failed to fetch public settings");
}

// --------------------------------------------------
// ADMIN BUSINESS RULES
// --------------------------------------------------

export async function fetchAdminBusinessRules() {
  const response = await fetch(`${API_BASE_URL}/api/admin/business-rules`, {
    credentials: "include",
  });

  return readApiResponse(response, "Failed to fetch business rules");
}

export async function updateAdminBusinessRules(rules) {
  const response = await fetch(`${API_BASE_URL}/api/admin/business-rules`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(rules),
  });

  return readApiResponse(response, "Failed to update business rules");
}
