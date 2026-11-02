import React, { useState, useEffect } from "react";
// Adjust this import to match how your API functions are named/imported
import { fetchNowPlayingMovies, fetchUpcomingMovies } from "../../services/api";

export default function MainContent({ category }) {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMovies() {
      setLoading(true);
      try {
        // Switch which API function gets called based on the category prop!
        const data =
          category === "upcoming"
            ? await fetchUpcomingMovies()
            : await fetchNowPlayingMovies();
        setMovies(data);
      } catch (error) {
        console.error("Failed to load movies:", error);
      } finally {
        setLoading(false);
      }
    }
    loadMovies();
  }, [category]); // Re-runs every time the route category changes

  const titleText =
    category === "upcoming" ? "Upcoming Movies" : "Now Playing in Rio Cinema";

export default function MainContent({ category }) {
  const page = category === "on-screen"
    ? { title: "On Screen", description: "Movies currently showing at the selected theater will appear here." }
    : category === "upcoming"
      ? { title: "Upcoming Movies", description: "Movies coming soon to the selected theater will appear here." }
      : { title: "🎬 Welcome to Rio Cinema", description: "Select your theater and explore our movies above." };

  return (
    <main style={{ padding: "40px 20px", textAlign: "center" }}>
      <h2>{page.title}</h2>
      <p>{page.description}</p>
    </main>
  );
}
