const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const port = process.env.PORT || 5000;
const TMDB_API_KEY = process.env.TMDB_KEY;

app.use(cors());
app.use(express.json());

// Postgres Connection Pool setup
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

app.get("/", async (req, res) => {
  let dbStatus = "Database not connected yet";
  try {
    const result = await pool.query("SELECT NOW()");
    dbStatus = `Database connected successfully at ${result.rows[0].now}`;
  } catch (err) {
    dbStatus = `Database connection error: ${err.message}`;
  }

  res.json({
    message: "Hello World from Backend!",
    database: dbStatus,
  });
});

// Dedicated endpoint to fetch now playing movies from TMDB
app.get("/api/movies/now-playing", async (req, res) => {
  try {
    const response = await fetch(
      "https://api.themoviedb.org/3/movie/now_playing?language=en-US&page=1",
      {
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${TMDB_API_KEY}`,
        },
      },
    );

    if (!response.ok) {
      throw new Error(`TMDB API error: ${response.statusText}`);
    }

    const data = await response.json();
    res.json(data.results);
  } catch (err) {
    console.error("Error fetching movies:", err);
    res.status(500).json({ error: "Failed to fetch movies" });
  }
});

// Dedicated endpoint to fetch upcoming movies from TMDB
app.get("/api/movies/upcoming", async (req, res) => {
  try {
    const response = await fetch(
      "https://api.themoviedb.org/3/movie/upcoming?language=en-US&page=1",
      {
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${TMDB_API_KEY}`,
        },
      },
    );

    if (!response.ok) {
      throw new Error(`TMDB API error: ${response.statusText}`);
    }

    const data = await response.json();
    res.json(data.results);
  } catch (err) {
    console.error("Error fetching upcoming movies:", err);
    res.status(500).json({ error: "Failed to fetch upcoming movies" });
  }
});

app.listen(port, () => {
  console.log(`Backend server running on port ${port}`);
});
