require("dotenv").config();
const mongoose = require("mongoose");
const Vehicle = require("./src/models/Vehicle");
const { buildStarterVehicleDocs } = require("./src/data/starterVehicles");

async function resetInventory() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing from your .env file");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    if (mongoose.connection.name !== "motorhub") {
      throw new Error(
        `Expected motorhub, connected to ${mongoose.connection.name}`,
      );
    }

    if (await Vehicle.exists({})) {
      throw new Error("Inventory already has vehicles. Seed cancelled.");
    }

    const docs = buildStarterVehicleDocs();
    await Vehicle.insertMany(docs);

    console.log(`Successfully added ${docs.length} vehicles!`);
  } catch (error) {
    console.error("Inventory reset failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

resetInventory();
