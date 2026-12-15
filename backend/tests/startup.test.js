const bcrypt = require("bcryptjs");

describe("Backend startup setup (isolated)", () => {
  let users;
  let vehicles;
  let setupStates;
  let callOrder;
  let serverModule;
  let seedModule;
  let logSpy;
  let errorSpy;

  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
    users = [];
    vehicles = [];
    setupStates = [];
    callOrder = [];

    process.env = {
      ...originalEnv,
      MONGODB_URI: "mongodb+srv://isolated-user:isolated-secret@example.invalid/motorhub",
      JWT_SECRET: "isolated-jwt-secret-value",
      PORT: "5055",
    };
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    delete process.env.SEED_VEHICLES_ON_START;

    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    jest.doMock("mongoose", () => ({
      connect: jest.fn(async () => {
        callOrder.push("mongoose.connect");
      }),
      disconnect: jest.fn(async () => {}),
    }));

    jest.doMock("../src/app", () => ({
      listen: jest.fn((port, cb) => {
        callOrder.push(`app.listen:${port}`);
        if (cb) cb();
        return { close: jest.fn() };
      }),
    }));

    jest.doMock("../src/models/User", () => ({
      findOne: jest.fn(async (query) => {
        return users.find((u) => u.email === query.email) || null;
      }),
      create: jest.fn(async (doc) => {
        const record = { _id: `u_${users.length + 1}`, ...doc };
        users.push(record);
        return record;
      }),
    }));

    jest.doMock("../src/models/Vehicle", () => ({
      exists: jest.fn(async () => {
        return vehicles.length > 0 ? { _id: vehicles[0]._id } : null;
      }),
      insertMany: jest.fn(async (docs) => {
        const inserted = docs.map((d, idx) => ({
          _id: `v_${vehicles.length + idx + 1}`,
          ...d,
        }));
        vehicles.push(...inserted);
        return inserted;
      }),
    }));

    jest.doMock("../src/models/SetupState", () => ({
      findOne: jest.fn(async (query) => {
        return setupStates.find((s) => s.key === query.key) || null;
      }),
      findOneAndUpdate: jest.fn(async (query, update) => {
        const existing = setupStates.find((s) => s.key === query.key) || null;
        if (existing) {
          return existing;
        }
        const inserted = {
          _id: `s_${setupStates.length + 1}`,
          ...(update.$setOnInsert || {}),
        };
        setupStates.push(inserted);
        return null;
      }),
      deleteOne: jest.fn(async (query) => {
        setupStates = setupStates.filter((s) => s.key !== query.key);
      }),
    }));

    seedModule = require("../src/startup/seedDatabase");
    serverModule = require("../src/server");
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    process.env = originalEnv;
    jest.dontMock("mongoose");
    jest.dontMock("../src/app");
    jest.dontMock("../src/models/User");
    jest.dontMock("../src/models/Vehicle");
    jest.dontMock("../src/models/SetupState");
  });

  test("runs startup setup after MongoDB connects and before app.listen(), without logging secrets", async () => {
    process.env.ADMIN_EMAIL = "  Admin@MotorHub.com ";
    process.env.ADMIN_PASSWORD = "SuperSecretAdminPass!99";
    process.env.SEED_VEHICLES_ON_START = "true";

    await serverModule.startServer();

    expect(callOrder).toEqual(["mongoose.connect", "app.listen:5055"]);
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe("admin@motorhub.com");
    expect(users[0].role).toBe("admin");
    expect(users[0].password).not.toBe("SuperSecretAdminPass!99");
    expect(
      await bcrypt.compare("SuperSecretAdminPass!99", users[0].password),
    ).toBe(true);

    expect(vehicles).toHaveLength(30);
    expect(setupStates).toHaveLength(1);

    const allLogs = [
      ...logSpy.mock.calls.flat(),
      ...errorSpy.mock.calls.flat(),
    ].join("\n");
    expect(allLogs).not.toContain("SuperSecretAdminPass!99");
    expect(allLogs).not.toContain("isolated-secret");
    expect(allLogs).not.toContain("isolated-jwt-secret-value");
  });

  test("repeat startup is idempotent and preserves modified stock and deletions", async () => {
    process.env.ADMIN_EMAIL = "admin@motorhub.com";
    process.env.ADMIN_PASSWORD = "InitialAdminPassword!1";
    process.env.SEED_VEHICLES_ON_START = "true";

    // First startup seeds admin + 30 vehicles
    await serverModule.startServer();
    expect(users).toHaveLength(1);
    expect(vehicles).toHaveLength(30);

    const originalHash = users[0].password;

    // Simulate admin modifying stock and deleting one vehicle
    vehicles[0].quantity = 2;
    const deletedMakeModel = `${vehicles[1].make} ${vehicles[1].model}`;
    vehicles.splice(1, 1);
    expect(vehicles).toHaveLength(29);

    // Second startup with changed ADMIN_PASSWORD must NOT overwrite admin or restore/reset vehicles
    process.env.ADMIN_PASSWORD = "DifferentPassword!2";
    await serverModule.startServer();

    expect(users).toHaveLength(1);
    expect(users[0].password).toBe(originalHash);
    expect(users[0].role).toBe("admin");
    expect(vehicles).toHaveLength(29);
    expect(vehicles[0].quantity).toBe(2);
    expect(
      vehicles.some((v) => `${v.make} ${v.model}` === deletedMakeModel),
    ).toBe(false);

    // Even if all vehicles are later deleted, restart must NOT restore starter cars
    vehicles.length = 0;
    await serverModule.startServer();
    expect(vehicles).toHaveLength(0);
  });

  test("preserves existing non-admin user role/password and pre-existing inventory", async () => {
    const existingPasswordHash = await bcrypt.hash("ExistingUserPass!1", 10);
    users.push({
      _id: "u_existing",
      name: "Existing User",
      email: "owner@motorhub.com",
      password: existingPasswordHash,
      role: "user",
    });
    vehicles.push({
      _id: "v_custom",
      make: "Custom",
      model: "Roadster",
      category: "Coupe",
      price: 5000000,
      quantity: 1,
    });

    process.env.ADMIN_EMAIL = "owner@motorhub.com";
    process.env.ADMIN_PASSWORD = "NewAdminPassword!1";
    process.env.SEED_VEHICLES_ON_START = "true";

    await seedModule.runStartupSetup();

    expect(users).toHaveLength(1);
    expect(users[0].password).toBe(existingPasswordHash);
    expect(users[0].role).toBe("user");
    expect(vehicles).toHaveLength(1);
    expect(vehicles[0].make).toBe("Custom");
  });

  test("skips vehicle seeding when SEED_VEHICLES_ON_START is not true", async () => {
    process.env.ADMIN_EMAIL = "admin@motorhub.com";
    process.env.ADMIN_PASSWORD = "AdminPassword!1";
    process.env.SEED_VEHICLES_ON_START = "false";

    await seedModule.runStartupSetup();

    expect(users).toHaveLength(1);
    expect(vehicles).toHaveLength(0);
    expect(setupStates).toHaveLength(0);
  });
});
