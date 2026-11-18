const express = require("express");
const cors = require("cors");
const session = require("express-session");
const { Pool } = require("pg");
const path = require("path");
const swaggerJSDoc = require("swagger-jsdoc");
const swaggerUi = require("swagger-ui-express");

// Import route factories
const tmdbRouter = require("./routes/tmdb");
const stripeRouter = require("./routes/stripe");
const auditoriumsRouter = require("./routes/auditoriums");
const showtimesRouter = require("./routes/showtimes");
const bookingsRouter = require("./routes/bookings");
const authRouter = require("./auth/auth");
const adminRouter = require("./admin/admin");
const cashierRouter = require("./cashier/cashier");
const userRouter = require("./user/user");
const privateScreeningsRouter = require("./routes/privateScreening");
const masterScheduleRoutes = require("./routes/masterSchedule");

const app = express();
const port = process.env.PORT || 5000;

// Environment detection
const isProduction = process.env.NODE_ENV === "production";

// 1. CORS setup with credentials enabled (Required for cookies)
const allowedOrigins = [
  "http://localhost:3000",
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

app.use(express.json());

// Trust reverse proxy in production (Required for secure cookies behind HTTPS proxies)
if (isProduction) {
  app.set("trust proxy", 1);
}

// 2. HTTP-Only Cookie Session Configuration
if (!process.env.SESSION_SECRET) {
  console.error(
    "FATAL ERROR: SESSION_SECRET environment variable is not defined.",
  );
  process.exit(1);
}

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 1000 * 60 * 60, // 1 hour
    },
  }),
);

// --- Swagger Setup ---
const swaggerOptions = {
  definition: {
    openapi: "3.0.0",

    info: {
      title: "Movie Theater Booking API",
      version: "1.0.0",
      description:
        "API documentation for cinema showtimes, bookings, and authentication",
    },

    servers: [
      {
        url: process.env.API_URL || `http://localhost:${port}`,
        description: "API Server",
      },
    ],

    // ADD COOKIE AUTHENTICATION HERE
    components: {
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "connect.sid",
        },
      },
    },
  },

  apis: [
    path.join(__dirname, "routes/*.js"),
    path.join(__dirname, "auth/*.js"),
    path.join(__dirname, "admin/*.js"),
    path.join(__dirname, "cashier/*.js"),
    path.join(__dirname, "user/*.js"),
  ],
};

const swaggerDocs = swaggerJSDoc(swaggerOptions);
console.log("Admin endpoint:", swaggerDocs.paths?.["/api/admin/dashboard"]);

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocs));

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
app.use("/api", authRouter(pool));
app.use("/api/admin", adminRouter(pool));
app.use("/api/cashier", cashierRouter(pool));
app.use("/api/user", userRouter(pool));
app.use("/api/private-screenings", privateScreeningsRouter(pool));
app.use("/api/masterSchedule", masterScheduleRoutes(pool));

// Only listen if run directly (node server.js), not when imported by Jest
if (require.main === module) {
  app.listen(port, "0.0.0.0", () => {
    console.log(`Backend server running on port ${port}`);
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(
      `Swagger documentation available at http://localhost:${port}/api-docs`,
    );
    console.log(`Debugger active on port 9229`);
  });
}

// Export app for testing
module.exports = app;
