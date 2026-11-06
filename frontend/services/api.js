// src/services/api.js
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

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
