const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Vehicle = require("../models/Vehicle");
const SetupState = require("../models/SetupState");
const { buildStarterVehicleDocs } = require("../data/starterVehicles");

const STARTER_VEHICLES_KEY = "starter_vehicles";

/**
 * Ensure the configured admin account exists without modifying any existing user.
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
    console.log("Startup admin setup skipped: account already exists");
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
      console.log("Startup admin setup skipped: account already exists");
      return { created: false, reason: "exists" };
    }
    throw error;
  }
}

/**
 * Seed the 30 starter vehicles once when SEED_VEHICLES_ON_START=true and inventory is empty.
 */
async function seedStarterVehiclesIfEmpty() {
  if (process.env.SEED_VEHICLES_ON_START !== "true") {
    return { seeded: false, reason: "disabled" };
  }

  const existingMarker = await SetupState.findOne({ key: STARTER_VEHICLES_KEY });
  if (existingMarker) {
    return { seeded: false, reason: "already_initialized" };
  }

  const existingVehicle = await Vehicle.exists({});

  let claimedBefore = null;
  try {
    claimedBefore = await SetupState.findOneAndUpdate(
      { key: STARTER_VEHICLES_KEY },
      { $setOnInsert: { key: STARTER_VEHICLES_KEY, seededAt: new Date() } },
      { upsert: true, returnDocument: "before" },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return { seeded: false, reason: "already_initialized" };
    }
    throw error;
  }

  if (claimedBefore) {
    return { seeded: false, reason: "already_initialized" };
  }

  if (existingVehicle) {
    console.log(
      "Startup vehicle seed skipped: existing inventory preserved",
    );
    return { seeded: false, reason: "inventory_not_empty" };
  }

  try {
    const docs = buildStarterVehicleDocs();
    await Vehicle.insertMany(docs);
    console.log(`Startup starter vehicles seeded (${docs.length})`);
    return { seeded: true, count: docs.length };
  } catch (error) {
    await SetupState.deleteOne({ key: STARTER_VEHICLES_KEY }).catch(() => {});
    throw error;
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
