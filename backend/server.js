// server.js
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

// Import route factories
const tmdbRouter = require("./routes/tmdb");
const stripeRouter = require("./routes/stripe");
const auditoriumsRouter = require("./routes/auditoriums");
const showtimesRouter = require("./routes/showtimes");
const bookingsRouter = require("./routes/bookings");

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Postgres Connection Pool setup
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Health check endpoint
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

// Mount Routes and inject database pool
app.use("/api/movies", tmdbRouter(pool));
app.use("/api/stripe", stripeRouter(pool));
app.use("/api/auditoriums", auditoriumsRouter(pool));
app.use("/api/showtimes", showtimesRouter(pool));
app.use("/api/bookings", bookingsRouter(pool));

app.listen(port, () => {
  console.log(`Backend server running on port ${port}`);
});
