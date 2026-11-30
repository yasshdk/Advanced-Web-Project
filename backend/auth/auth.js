const express = require("express");
const bcrypt = require("bcrypt");
const { rateLimit } = require("express-rate-limit");
const createAuthModel = require("../models/authModel");

function authRouter(pool) {
  const router = express.Router();
  const db = createAuthModel(pool);

  // --- REGISTER ROUTE ---

  /**
   * @swagger
   * /register:
   *   post:
   *     summary: Register a new user
   *     description: Creates a new user account after verifying the Cloudflare Turnstile CAPTCHA.
   *     tags:
   *       - Authentication
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - email
   *               - password
   *               - captchaToken
   *             properties:
   *               email:
   *                 type: string
   *                 format: email
   *               phone:
   *                 type: string
   *                 example: "+358401234567"
   *               password:
   *                 type: string
   *                 format: password
   *               captchaToken:
   *                 type: string
   *                 description: Cloudflare Turnstile verification token.
   *     responses:
   *       201:
   *         description: Registration successful
   *       400:
   *         description: Invalid input or CAPTCHA verification failed
   *       409:
   *         description: Email is already registered
   *       500:
   *         description: Registration failed
   *       503:
   *         description: CAPTCHA verification service unavailable
   */
  router.post("/register", async (req, res) => {
    const { email, phone, password, captchaToken } = req.body;

    if (
      !email ||
      !/^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(password || "")
    ) {
      return res.status(400).json({
        message:
          "Enter an email and a password with 8+ characters, uppercase, lowercase, and a special character.",
      });
    }

    if (!captchaToken) {
      return res.status(400).json({
        message: "Please complete the CAPTCHA verification.",
      });
    }

    if (!process.env.TURNSTILE_SECRET_KEY) {
      console.error("TURNSTILE_SECRET_KEY is not configured.");
      return res.status(500).json({
        message: "Registration is temporarily unavailable.",
      });
    }

    try {
      const captchaResponse = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            secret: process.env.TURNSTILE_SECRET_KEY,
            response: captchaToken,
            ...(req.ip ? { remoteip: req.ip } : {}),
          }),
        },
      );

      if (!captchaResponse.ok) {
        return res.status(503).json({
          message: "CAPTCHA verification is temporarily unavailable.",
        });
      }

      const captchaResult = await captchaResponse.json();

      if (!captchaResult.success) {
        return res.status(400).json({
          message: "CAPTCHA verification failed. Please try again.",
        });
      }

      const hash = await bcrypt.hash(password, 12);
      await db.createUser(email, hash);

      return res
        .status(201)
        .json({ success: true, message: "Registration complete." });
    } catch (err) {
      console.error("Registration error:", err);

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

  /**
   * @swagger
   * /login:
   *   post:
   *     summary: Login user
   *     description: Authenticates a user and creates an Express session.
   *     tags:
   *       - Authentication
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - email
   *               - password
   *             properties:
   *               email:
   *                 type: string
   *                 format: email
   *                 example: user@example.com
   *               password:
   *                 type: string
   *                 format: password
   *                 example: Password@123
   *     responses:
   *       200:
   *         description: Login successful. A session cookie is created.
   *         headers:
   *           Set-Cookie:
   *             description: Express session cookie (connect.sid).
   *             schema:
   *               type: string
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 role:
   *                   type: string
   *                   example: registered_user
   *       401:
   *         description: Invalid email or password
   *       429:
   *         description: Too many login attempts (maximum 5 per 15 minutes)
   *       500:
   *         description: Server error during login
   */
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

  /**
   * @swagger
   * /me:
   *   get:
   *     summary: Check authentication status
   *     description: Returns the currently authenticated user's session details.
   *     tags:
   *       - Authentication
   *     responses:
   *       200:
   *         description: User is authenticated
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 isAuthenticated:
   *                   type: boolean
   *                   example: true
   *                 user:
   *                   type: object
   *                   properties:
   *                     id:
   *                       type: integer
   *                       example: 1
   *                     email:
   *                       type: string
   *                       format: email
   *                       example: user@example.com
   *                     role:
   *                       type: string
   *                       example: registered_user
   *       401:
   *         description: User is not authenticated
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 isAuthenticated:
   *                   type: boolean
   *                   example: false
   */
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

  /**
   * @swagger
   * /logout:
   *   post:
   *     summary: Logout user
   *     description: Destroys the current Express session and clears the session cookie.
   *     tags:
   *       - Authentication
   *     responses:
   *       200:
   *         description: Logout successful
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *       500:
   *         description: Could not log out
   */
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
