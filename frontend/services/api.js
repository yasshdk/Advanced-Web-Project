const API_BASE_URL = "http://localhost:5000";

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

// Add this new function for upcoming movies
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

// endpoint to
export async function fetchCarouselMovies() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/movies/now-playing`);
    if (!response.ok) {
      throw new Error("Failed to fetch carousel movies");
    }
    const data = await response.json();
    // Return top 5 featured movies for the carousel banner
    return data.slice(0, 5);
  } catch (error) {
    console.error("API error:", error);
    return [];
  }
}

// Add this new function for fetching single movie details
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

// route to fetch movies time slots
export async function fetchMovieShowtimes(tmdbId, auditoriumId) {
  try {
    let url = `${API_BASE_URL}/api/showtimes/movie/${tmdbId}`;
    if (auditoriumId) {
      url += `?auditorium=${auditoriumId}`;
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
