const authModel = require("../../models/authModel");

describe("Auth Model", () => {
  let pool;
  let model;

  beforeEach(() => {
    pool = {
      query: jest.fn(),
    };

    model = authModel(pool);
  });

  describe("createUser", () => {
    it("should create a registered user and return the new user", async () => {
      const newUser = {
        id: 1,
        email: "newuser@example.com",
        role: "registered_user",
        created_at: "2026-12-03T10:00:00.000Z",
      };

      pool.query.mockResolvedValue({
        rows: [newUser],
      });

      const result = await model.createUser(
        "newuser@example.com",
        "hashed-password",
      );

      expect(result).toEqual(newUser);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining(
          "INSERT INTO public.users (email, password_hash, role)",
        ),
        ["newuser@example.com", "hashed-password"],
      );
    });

    it("should return undefined when the database returns no user", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      const result = await model.createUser(
        "newuser@example.com",
        "hashed-password",
      );

      expect(result).toBeUndefined();
    });

    it("should throw an error when the database insert fails", async () => {
      pool.query.mockRejectedValue(new Error("Database insert failed"));

      await expect(
        model.createUser("newuser@example.com", "hashed-password"),
      ).rejects.toThrow("Database insert failed");
    });
  });

  describe("findByEmail", () => {
    it("should return the user matching the email", async () => {
      const user = {
        id: 1,
        email: "user@example.com",
        password_hash: "hashed-password",
        role: "registered_user",
      };

      pool.query.mockResolvedValue({
        rows: [user],
      });

      const result = await model.findByEmail("user@example.com");

      expect(result).toEqual(user);
      expect(pool.query).toHaveBeenCalledWith(
        "SELECT * FROM public.users WHERE email = $1;",
        ["user@example.com"],
      );
    });

    it("should return undefined when no user is found", async () => {
      pool.query.mockResolvedValue({ rows: [] });

      const result = await model.findByEmail("missing@example.com");

      expect(result).toBeUndefined();
    });

    it("should throw an error when the database query fails", async () => {
      pool.query.mockRejectedValue(new Error("Database query failed"));

      await expect(model.findByEmail("user@example.com")).rejects.toThrow(
        "Database query failed",
      );
    });
  });
});
