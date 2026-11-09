// backend/routes/auth.js
const express = require("express");
const bcrypt = require("bcrypt");
const { rateLimit } = require("express-rate-limit");

function authRouter(pool) {
  const router = express.Router();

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
