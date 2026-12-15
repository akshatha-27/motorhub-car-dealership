const request = require("supertest");
const mongoose = require("mongoose");
require("dotenv").config();
const app = require("../src/app");
const User = require("../src/models/User");

const createdEmails = [];

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
});

afterAll(async () => {
  if (createdEmails.length > 0 && mongoose.connection.readyState === 1) {
    await User.deleteMany({ email: { $in: createdEmails } });
  }
  await mongoose.connection.close();
});

describe("POST /api/auth/register", () => {
  describe("Confirm Password checks", () => {
    test("should register a new user successfully when confirmPassword matches", async () => {
      const uniqueEmail = `confirm_ok_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
      const user = {
        name: "Test User",
        email: uniqueEmail,
        password: "TestPass123!",
        confirmPassword: "TestPass123!",
      };
      createdEmails.push(uniqueEmail);

      try {
        const response = await request(app)
          .post("/api/auth/register")
          .send(user);

        expect(response.statusCode).toBe(201);
        expect(response.body).toHaveProperty("token");
        expect(response.body.user.email).toBe(uniqueEmail);
        expect(response.body.user).not.toHaveProperty("password");
        expect(response.body.user).not.toHaveProperty("confirmPassword");
      } finally {
        await User.deleteOne({ email: uniqueEmail });
        const deletedCheck = await User.findOne({ email: uniqueEmail });
        expect(deletedCheck).toBeNull();
      }
    });

    test("should reject registration when confirmPassword is missing", async () => {
      const email = `missing_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
      createdEmails.push(email);
      const response = await request(app).post("/api/auth/register").send({
        name: "Missing Confirm",
        email,
        password: "TestPass123!",
      });

      expect(response.statusCode).toBe(400);
      expect(response.body).toHaveProperty("message");

      const savedUser = await User.findOne({ email });
      expect(savedUser).toBeNull();
    });

    test("should reject registration when passwords do not match (exact case and spaces)", async () => {
      const cases = [
        { password: "TestPass123!", confirmPassword: "DifferentPass123!" },
        { password: "TestPass123!", confirmPassword: "testpass123!" },
        { password: "TestPass123!", confirmPassword: "TestPass123! " },
      ];

      for (let i = 0; i < cases.length; i += 1) {
        const email = `mismatch_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}@example.com`;
        createdEmails.push(email);
        const response = await request(app).post("/api/auth/register").send({
          name: "Mismatch User",
          email,
          password: cases[i].password,
          confirmPassword: cases[i].confirmPassword,
        });

        expect(response.statusCode).toBe(400);
        expect(response.body.message).toBe("Passwords do not match");

        const savedUser = await User.findOne({ email });
        expect(savedUser).toBeNull();
      }
    });
  });

  test("should log in an existing user successfully", async () => {
    const user = {
      name: "Login Test User",
      email: `login_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`,
      password: "TestPass123!",
      confirmPassword: "TestPass123!",
    };
    createdEmails.push(user.email);

    await request(app).post("/api/auth/register").send(user);

    const response = await request(app).post("/api/auth/login").send({
      email: user.email,
      password: user.password,
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).toHaveProperty("token");
    expect(response.body.user.email).toBe(user.email);
  });
});
