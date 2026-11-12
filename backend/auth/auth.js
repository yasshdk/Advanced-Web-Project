// backend/auth/auth.js
const express = require("express");
const bcrypt = require("bcrypt");
const { rateLimit } = require("express-rate-limit");
const createAuthModel = require("../models/authModel");

function authRouter(pool) {
  const router = express.Router();
  const db = createAuthModel(pool);

  // --- REGISTER ROUTE ---
  router.post("/register", async (req, res) => {
    const { email, phone, password } = req.body;

    if (
      !email ||
      !/^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(password || "")
    ) {
      return res.status(400).json({
        message:
          "Enter an email and a password with 8+ characters, uppercase, lowercase, and a special character.",
      });
    }

    try {
      const hash = await bcrypt.hash(password, 12);
      await db.createUser(email, hash);

      return res
        .status(201)
        .json({ success: true, message: "Registration complete." });
    } catch (err) {
      return res.status(err.code === "23505" ? 409 : 500).json({
        message:
          err.code === "23505"
            ? "Email is already registered."
            : "Registration failed.",
      });
    }
  });

  // --- LOGIN RATE LIMITER ---
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: {
      message:
        "Too many login attempts from this IP, please try again after 15 minutes.",
    },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // --- LOGIN ROUTE ---
  router.post("/login", loginLimiter, async (req, res) => {
    const { email, password } = req.body;

    try {
      const user = await db.findByEmail(email);

      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      req.session.regenerate((err) => {
        if (err) {
          console.error("Session regeneration error:", err);
          return res.status(500).json({ message: "Server error during login" });
        }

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
