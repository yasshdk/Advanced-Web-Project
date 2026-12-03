const request = require("supertest");
const express = require("express");

const mockCreateUser = jest.fn();
const mockFindByEmail = jest.fn();
const mockBcryptHash = jest.fn();
const mockBcryptCompare = jest.fn();

jest.mock("../../models/authModel", () =>
  jest.fn(() => ({
    createUser: mockCreateUser,
    findByEmail: mockFindByEmail,
  })),
);

jest.mock("bcrypt", () => ({
  hash: mockBcryptHash,
  compare: mockBcryptCompare,
}));

const createAuthRouter = require("../../auth/auth");

describe("Authentication API", () => {
  let app;
  let mockPool;
  let session;

  const originalSecret = process.env.TURNSTILE_SECRET_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();

    process.env.TURNSTILE_SECRET_KEY = "test-turnstile-secret";

    mockPool = {};

    session = {
      regenerate: jest.fn((callback) => callback(null)),
      destroy: jest.fn((callback) => callback(null)),
    };

    app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      req.session = session;
      next();
    });

    app.use("/", createAuthRouter(mockPool));

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ success: true }),
    });
  });

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.TURNSTILE_SECRET_KEY;
    } else {
      process.env.TURNSTILE_SECRET_KEY = originalSecret;
    }

    global.fetch = originalFetch;
  });

  // REGISTER TESTS

  describe("POST /register", () => {
    const validRegistration = {
      email: "test@example.com",
      password: "Password@123",
      captchaToken: "valid-captcha-token",
    };

    it("should register a user successfully", async () => {
      mockBcryptHash.mockResolvedValue("hashed-password");
      mockCreateUser.mockResolvedValue({});

      const res = await request(app).post("/register").send(validRegistration);

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/registration complete/i);

      expect(global.fetch).toHaveBeenCalled();
      expect(mockBcryptHash).toHaveBeenCalledWith("Password@123", 12);
      expect(mockCreateUser).toHaveBeenCalledWith(
        "test@example.com",
        "hashed-password",
      );
    });

    it("should reject a missing email", async () => {
      const res = await request(app).post("/register").send({
        password: "Password@123",
        captchaToken: "valid-token",
      });

      expect(res.statusCode).toBe(400);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("should reject a weak password", async () => {
      const res = await request(app)
        .post("/register")
        .send({
          ...validRegistration,
          password: "password",
        });

      expect(res.statusCode).toBe(400);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("should reject a missing CAPTCHA token", async () => {
      const res = await request(app).post("/register").send({
        email: validRegistration.email,
        password: validRegistration.password,
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/captcha/i);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("should return 500 when the CAPTCHA secret is missing", async () => {
      delete process.env.TURNSTILE_SECRET_KEY;

      const res = await request(app).post("/register").send(validRegistration);

      expect(res.statusCode).toBe(500);
      expect(res.body.message).toMatch(/temporarily unavailable/i);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("should return 503 when the CAPTCHA service is unavailable", async () => {
      global.fetch.mockResolvedValueOnce({
        ok: false,
      });

      const res = await request(app).post("/register").send(validRegistration);

      expect(res.statusCode).toBe(503);
      expect(res.body.message).toMatch(/captcha/i);
    });

    it("should reject an invalid CAPTCHA response", async () => {
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ success: false }),
      });

      const res = await request(app).post("/register").send(validRegistration);

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/captcha verification failed/i);
      expect(mockCreateUser).not.toHaveBeenCalled();
    });

    it("should return 409 when the email is already registered", async () => {
      mockBcryptHash.mockResolvedValue("hashed-password");

      const duplicateError = new Error("Duplicate email");
      duplicateError.code = "23505";

      mockCreateUser.mockRejectedValue(duplicateError);

      const res = await request(app).post("/register").send(validRegistration);

      expect(res.statusCode).toBe(409);
      expect(res.body.message).toMatch(/already registered/i);
    });

    it("should return 500 when registration fails", async () => {
      mockBcryptHash.mockRejectedValue(new Error("Hashing failed"));

      const res = await request(app).post("/register").send(validRegistration);

      expect(res.statusCode).toBe(500);
      expect(res.body.message).toMatch(/registration failed/i);
    });
  });

  // LOGIN TESTS

  describe("POST /login", () => {
    const user = {
      id: 1,
      email: "test@example.com",
      password_hash: "hashed-password",
      role: "registered_user",
    };

    it("should log in successfully", async () => {
      mockFindByEmail.mockResolvedValue(user);
      mockBcryptCompare.mockResolvedValue(true);

      const res = await request(app).post("/login").send({
        email: user.email,
        password: "Password@123",
      });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.role).toBe("registered_user");

      expect(mockFindByEmail).toHaveBeenCalledWith(user.email);
      expect(mockBcryptCompare).toHaveBeenCalledWith(
        "Password@123",
        "hashed-password",
      );

      expect(session.regenerate).toHaveBeenCalled();
      expect(session.userId).toBe(1);
      expect(session.email).toBe(user.email);
      expect(session.role).toBe("registered_user");
    });

    it("should reject an unknown user", async () => {
      mockFindByEmail.mockResolvedValue(null);

      const res = await request(app).post("/login").send({
        email: "unknown@example.com",
        password: "Password@123",
      });

      expect(res.statusCode).toBe(401);
      expect(res.body.message).toMatch(/invalid email or password/i);
    });

    it("should reject an incorrect password", async () => {
      mockFindByEmail.mockResolvedValue(user);
      mockBcryptCompare.mockResolvedValue(false);

      const res = await request(app).post("/login").send({
        email: user.email,
        password: "WrongPassword@123",
      });

      expect(res.statusCode).toBe(401);
      expect(res.body.message).toMatch(/invalid email or password/i);
    });

    it("should return 500 if session regeneration fails", async () => {
      mockFindByEmail.mockResolvedValue(user);
      mockBcryptCompare.mockResolvedValue(true);

      session.regenerate.mockImplementationOnce((callback) =>
        callback(new Error("Session error")),
      );

      const res = await request(app).post("/login").send({
        email: user.email,
        password: "Password@123",
      });

      expect(res.statusCode).toBe(500);
      expect(res.body.message).toMatch(/server error/i);
    });

    it("should return 500 if the database lookup fails", async () => {
      mockFindByEmail.mockRejectedValue(new Error("Database unavailable"));

      const res = await request(app).post("/login").send({
        email: user.email,
        password: "Password@123",
      });

      expect(res.statusCode).toBe(500);
    });
  });

  // AUTH STATUS TESTS

  describe("GET /me", () => {
    it("should return authenticated user details", async () => {
      session.userId = 1;
      session.email = "test@example.com";
      session.role = "registered_user";

      const res = await request(app).get("/me");

      expect(res.statusCode).toBe(200);
      expect(res.body.isAuthenticated).toBe(true);
      expect(res.body.user).toEqual({
        id: 1,
        email: "test@example.com",
        role: "registered_user",
      });
    });

    it("should return 401 when the user is not authenticated", async () => {
      session.userId = null;

      const res = await request(app).get("/me");

      expect(res.statusCode).toBe(401);
      expect(res.body.isAuthenticated).toBe(false);
    });
  });

  // LOGOUT TESTS

  describe("POST /logout", () => {
    it("should log out successfully", async () => {
      const res = await request(app).post("/logout");

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(session.destroy).toHaveBeenCalled();
      expect(res.headers["set-cookie"]).toBeDefined();
    });

    it("should return 500 if session destruction fails", async () => {
      session.destroy.mockImplementationOnce((callback) =>
        callback(new Error("Logout failed")),
      );

      const res = await request(app).post("/logout");

      expect(res.statusCode).toBe(500);
      expect(res.body.message).toMatch(/could not log out/i);
    });
  });
});
