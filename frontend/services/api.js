// src/services/api.js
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

export async function fetchNowPlayingMovies() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/movies/now-playing`);
    if (!response.ok) {
      throw new Error("Failed to fetch now playing movies");
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("API error:", error);
    return [];
  }
}

export async function fetchUpcomingMovies() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/movies/upcoming`);
    if (!response.ok) {
      throw new Error("Failed to fetch upcoming movies");
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("API error:", error);
    return [];
  }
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
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("API error:", error);
    return null;
  }
}

// src/services/api.js
export async function fetchMovieShowtimes(
  tmdbId,
  auditoriumId = "oulu-pohjola",
) {
  try {
    let url = `${API_BASE_URL}/api/showtimes/movie/${tmdbId}`;
    if (auditoriumId) {
      url += `?auditorium=${encodeURIComponent(auditoriumId)}`;
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error("Failed to fetch showtimes");
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("API error:", error);
    return [];
  }
}

export async function createStripeCheckoutSession(paymentData) {
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/stripe/create-checkout-session`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(paymentData),
      },
    );

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Failed to create checkout session");
    }
    return data; // Returns { url, sessionId }
  } catch (error) {
    console.error("Stripe API error:", error);
    throw error;
  }
}

// auth routes
// Inside src/services/api.js

export async function loginUser(email, password) {
  const response = await fetch(`${API_BASE_URL}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    credentials: "include", // Crucial for HTTP-only cookies
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Login failed");
  }
  return data;
}

export async function checkAuthStatus() {
  try {
    // NOTE: Must match backend route (/api/me)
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

//Users endpoints
// Admin & Cashier dashboard API calls
export async function fetchAdminDashboard() {
  const response = await fetch(`${API_BASE_URL}/api/admin/dashboard`, {
    credentials: "include", // Crucial for session cookies
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.message || "Failed to fetch admin data");
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function fetchCashierDashboard() {
  const response = await fetch(`${API_BASE_URL}/api/cashier/dashboard`, {
    credentials: "include", // Crucial for session cookies
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.message || "Failed to fetch cashier data");
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function fetchUserBookings() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/user/bookings`, {
      credentials: "include", // Required for session cookies
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "Failed to fetch bookings");
    }
    return data; // Returns array of user bookings
  } catch (error) {
    console.error("User bookings API error:", error);
    return [];
  }
}
