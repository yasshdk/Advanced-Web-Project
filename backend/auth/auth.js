// backend/routes/auth.js
const express = require("express");
const bcrypt = require("bcrypt");
const { rateLimit } = require("express-rate-limit");

function authRouter(pool) {
  const router = express.Router();

  router.post("/register", async (req, res) => {
    const { email, phone, password } = req.body;
    if (!email || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(password || ""))
      return res.status(400).json({ message: "Enter an email and a password with 8+ characters, uppercase, lowercase, and a special character." });
    try {
      const hash = await bcrypt.hash(password, 12);
      await pool.query("INSERT INTO users (email, phone, password_hash, role) VALUES ($1, $2, $3, 'registered_user')", [email, phone || null, hash]);
      return res.status(201).json({ success: true });
    } catch (err) {
      return res.status(err.code === "23505" ? 409 : 500).json({ message: err.code === "23505" ? "Email is already registered." : "Registration failed." });
    }
  });

  // --- LOGIN RATE LIMITER ---
  // Limits each IP address to 5 failed/total login attempts per 15 minutes
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // Limit each IP to 5 requests per windowMs
    message: {
      message:
        "Too many login attempts from this IP, please try again after 15 minutes.",
    },
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  });

  // --- LOGIN ROUTE (Protected by loginLimiter & Session Regeneration) ---
  router.post("/login", loginLimiter, async (req, res) => {
    const { email, password } = req.body;

    try {
      const result = await pool.query("SELECT * FROM users WHERE email = $1", [
        email,
      ]);
      const user = result.rows[0];

      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      // SECURITY UPGRADE: Regenerate session to prevent session fixation attacks
      req.session.regenerate((err) => {
        if (err) {
          console.error("Session regeneration error:", err);
          return res.status(500).json({ message: "Server error during login" });
        }

        // Assign user data to the fresh, secure session
        req.session.userId = user.id;
        req.session.email = user.email;
        req.session.role = user.role;

        res.json({ success: true, role: user.role });
      });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ message: "Server error during login" });
    }
  });

  // --- CHECK AUTH STATUS ROUTE ---
  router.get("/me", (req, res) => {
    if (req.session && req.session.userId) {
      res.json({
        isAuthenticated: true,
        user: {
          id: req.session.userId,
          email: req.session.email,
          role: req.session.role,
        },
      });
    } else {
      res.status(401).json({ isAuthenticated: false });
    }
  });

  // --- LOGOUT ROUTE ---
  router.post("/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Could not log out" });
      }
      res.clearCookie("connect.sid");
      res.json({ success: true });
    });
  });

  return router;
}

module.exports = authRouter;
