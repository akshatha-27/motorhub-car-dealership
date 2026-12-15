require("dotenv").config();
const mongoose = require("mongoose");
const { ensureAdminAccount } = require("./src/startup/seedDatabase");

async function createAdmin() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing from environment variables");
    }

    if (!process.env.ADMIN_EMAIL?.trim() || !process.env.ADMIN_PASSWORD) {
      throw new Error(
        "ADMIN_EMAIL and ADMIN_PASSWORD must be set in environment variables",
      );
    }

    await mongoose.connect(process.env.MONGODB_URI);
    await ensureAdminAccount();
  } catch (error) {
    console.error("Admin seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();
