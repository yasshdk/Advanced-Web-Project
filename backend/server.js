const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const port = process.env.PORT || 5000;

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

app.listen(port, () => {
  console.log(`Backend server running on port ${port}`);
});
