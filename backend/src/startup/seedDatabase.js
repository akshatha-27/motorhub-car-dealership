const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Vehicle = require("../models/Vehicle");
const SetupState = require("../models/SetupState");
const { buildStarterVehicleDocs } = require("../data/starterVehicles");

const STARTER_VEHICLES_KEY = "starter_vehicles";

/**
 * Ensure the configured admin account exists without modifying or promoting any existing user.
 */
async function ensureAdminAccount() {
  const rawEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!rawEmail?.trim() || !adminPassword) {
    console.log(
      "Startup admin setup skipped: ADMIN_EMAIL or ADMIN_PASSWORD not configured",
    );
    return { created: false, reason: "missing_env" };
  }

  const email = rawEmail.trim().toLowerCase();
  const existingUser = await User.findOne({ email });

  if (existingUser) {
    if (existingUser.role !== "admin") {
      console.warn(
        `Startup admin setup skipped: ADMIN_EMAIL belongs to an existing ${existingUser.role} account and will not be promoted`,
      );
      return {
        created: false,
        reason: "existing_non_admin",
        role: existingUser.role,
      };
    }

    console.log("Startup admin setup skipped: admin account already exists");
    return { created: false, reason: "exists" };
  }

  const hashedPassword = await bcrypt.hash(adminPassword, 12);

  try {
    await User.create({
      name: "Admin",
      email,
      password: hashedPassword,
      role: "admin",
    });
    console.log("Startup admin account created");
    return { created: true };
  } catch (error) {
    if (error?.code === 11000) {
      const racedUser = await User.findOne({ email });
      if (racedUser && racedUser.role !== "admin") {
        console.warn(
          `Startup admin setup skipped: ADMIN_EMAIL belongs to an existing ${racedUser.role} account and will not be promoted`,
        );
        return {
          created: false,
          reason: "existing_non_admin",
          role: racedUser.role,
        };
      }
      console.log("Startup admin setup skipped: admin account already exists");
      return { created: false, reason: "exists" };
    }
    throw error;
  }
}

/**
 * Seed the 30 starter vehicles atomically with a completion marker inside one MongoDB transaction.
 */
async function seedStarterVehiclesIfEmpty() {
  if (process.env.SEED_VEHICLES_ON_START !== "true") {
    return { seeded: false, reason: "disabled" };
  }

  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const existingMarker = await SetupState.findOne({
      key: STARTER_VEHICLES_KEY,
    }).session(session);

    if (existingMarker) {
      await session.abortTransaction();
      return { seeded: false, reason: "already_initialized" };
    }

    const existingVehicle = await Vehicle.exists({}).session(session);

    if (existingVehicle) {
      await SetupState.create(
        [{ key: STARTER_VEHICLES_KEY, seededAt: new Date() }],
        { session },
      );
      await session.commitTransaction();
      console.log("Startup vehicle seed skipped: existing inventory preserved");
      return { seeded: false, reason: "inventory_not_empty" };
    }

    const docs = buildStarterVehicleDocs();
    await Vehicle.insertMany(docs, { session });
    await SetupState.create(
      [{ key: STARTER_VEHICLES_KEY, seededAt: new Date() }],
      { session },
    );

    await session.commitTransaction();
    console.log(`Startup starter vehicles seeded (${docs.length})`);
    return { seeded: true, count: docs.length };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    if (error?.code === 11000) {
      return { seeded: false, reason: "already_initialized" };
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * Run idempotent startup initialization after MongoDB connects and before app.listen().
 */
async function runStartupSetup() {
  await ensureAdminAccount();
  await seedStarterVehiclesIfEmpty();
}

module.exports = {
  STARTER_VEHICLES_KEY,
  ensureAdminAccount,
  seedStarterVehiclesIfEmpty,
  runStartupSetup,
};
