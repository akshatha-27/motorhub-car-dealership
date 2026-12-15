const bcrypt = require("bcryptjs");

function queryResult(value) {
  const result = {
    session: jest.fn(() => result),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return result;
}

describe("Backend startup setup (isolated)", () => {
  let users;
  let vehicles;
  let setupStates;
  let callOrder;
  let activeSession;
  let commitError;
  let SetupStateMock;
  let VehicleMock;
  let serverModule;
  let seedModule;
  let logSpy;
  let warnSpy;
  let errorSpy;

  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
    users = [];
    vehicles = [];
    setupStates = [];
    callOrder = [];
    activeSession = null;
    commitError = null;

    process.env = {
      ...originalEnv,
      MONGODB_URI:
        "mongodb+srv://isolated-user:isolated-secret@example.invalid/motorhub",
      JWT_SECRET: "isolated-jwt-secret-value",
      PORT: "5055",
    };
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    delete process.env.SEED_VEHICLES_ON_START;

    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    jest.doMock("mongoose", () => ({
      connect: jest.fn(async () => {
        callOrder.push("mongoose.connect");
      }),
      disconnect: jest.fn(async () => {}),
      startSession: jest.fn(async () => {
        const session = {
          _inTransaction: false,
          _stagedVehicles: null,
          _stagedSetupStates: null,
          startTransaction: jest.fn(() => {
            session._inTransaction = true;
            session._stagedVehicles = [...vehicles];
            session._stagedSetupStates = [...setupStates];
            activeSession = session;
          }),
          inTransaction: jest.fn(() => session._inTransaction),
          commitTransaction: jest.fn(async () => {
            if (commitError) {
              throw commitError;
            }
            vehicles = session._stagedVehicles;
            setupStates = session._stagedSetupStates;
            session._inTransaction = false;
          }),
          abortTransaction: jest.fn(async () => {
            session._stagedVehicles = null;
            session._stagedSetupStates = null;
            session._inTransaction = false;
          }),
          endSession: jest.fn(async () => {
            if (activeSession === session) {
              activeSession = null;
            }
          }),
        };
        return session;
      }),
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

    VehicleMock = {
      exists: jest.fn((_query) => {
        const target =
          activeSession && activeSession._inTransaction
            ? activeSession._stagedVehicles
            : vehicles;
        return queryResult(target.length > 0 ? { _id: target[0]._id } : null);
      }),
      insertMany: jest.fn(async (docs, options) => {
        const session = options?.session;
        const target =
          session && session._inTransaction
            ? session._stagedVehicles
            : vehicles;
        const inserted = docs.map((d, idx) => ({
          _id: `v_${target.length + idx + 1}`,
          ...d,
        }));
        target.push(...inserted);
        return inserted;
      }),
    };
    jest.doMock("../src/models/Vehicle", () => VehicleMock);

    SetupStateMock = {
      findOne: jest.fn((query) => {
        const target =
          activeSession && activeSession._inTransaction
            ? activeSession._stagedSetupStates
            : setupStates;
        return queryResult(target.find((s) => s.key === query.key) || null);
      }),
      create: jest.fn(async (docs, options) => {
        const list = Array.isArray(docs) ? docs : [docs];
        const session = options?.session;
        const target =
          session && session._inTransaction
            ? session._stagedSetupStates
            : setupStates;
        const inserted = list.map((d, idx) => {
          if (target.some((s) => s.key === d.key)) {
            const dupErr = new Error("Duplicate key");
            dupErr.code = 11000;
            throw dupErr;
          }
          return {
            _id: `s_${target.length + idx + 1}`,
            ...d,
          };
        });
        target.push(...inserted);
        return Array.isArray(docs) ? inserted : inserted[0];
      }),
    };
    jest.doMock("../src/models/SetupState", () => SetupStateMock);

    seedModule = require("../src/startup/seedDatabase");
    serverModule = require("../src/server");
  });

  afterEach(() => {
    logSpy.mockRestore();
    warnSpy.mockRestore();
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
      ...warnSpy.mock.calls.flat(),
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

    await serverModule.startServer();
    expect(users).toHaveLength(1);
    expect(vehicles).toHaveLength(30);

    const originalHash = users[0].password;

    vehicles[0].quantity = 2;
    const deletedMakeModel = `${vehicles[1].make} ${vehicles[1].model}`;
    vehicles.splice(1, 1);
    expect(vehicles).toHaveLength(29);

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

    vehicles.length = 0;
    await serverModule.startServer();
    expect(vehicles).toHaveLength(0);
  });

  test("rolls back failed or interrupted seed transaction and retries successfully on next startup", async () => {
    process.env.ADMIN_EMAIL = "admin@motorhub.com";
    process.env.ADMIN_PASSWORD = "AdminPassword!1";
    process.env.SEED_VEHICLES_ON_START = "true";

    // Case A: SetupState completion marker write fails after Vehicle.insertMany inside transaction
    SetupStateMock.create.mockRejectedValueOnce(
      new Error("Simulated marker write failure"),
    );

    await expect(seedModule.seedStarterVehiclesIfEmpty()).rejects.toThrow(
      "Simulated marker write failure",
    );

    // Transaction rolled back: no partial vehicles and no completion marker saved
    expect(vehicles).toHaveLength(0);
    expect(setupStates).toHaveLength(0);

    // Case B: Startup is interrupted right at commitTransaction
    commitError = new Error("Simulated connection drop during commit");
    await expect(seedModule.seedStarterVehiclesIfEmpty()).rejects.toThrow(
      "Simulated connection drop during commit",
    );
    expect(vehicles).toHaveLength(0);
    expect(setupStates).toHaveLength(0);

    // Next startup retries cleanly and succeeds atomically
    commitError = null;
    const retryResult = await seedModule.seedStarterVehiclesIfEmpty();
    expect(retryResult).toEqual({ seeded: true, count: 30 });
    expect(vehicles).toHaveLength(30);
    expect(setupStates).toHaveLength(1);

    // Subsequent startup does not duplicate
    const repeatResult = await seedModule.seedStarterVehiclesIfEmpty();
    expect(repeatResult).toEqual({
      seeded: false,
      reason: "already_initialized",
    });
    expect(vehicles).toHaveLength(30);
  });

  test("preserves existing regular user without promoting and reports clearly, and preserves pre-existing inventory", async () => {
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

    const adminResult = await seedModule.ensureAdminAccount();
    const vehicleResult = await seedModule.seedStarterVehiclesIfEmpty();

    expect(adminResult).toEqual({
      created: false,
      reason: "existing_non_admin",
      role: "user",
    });
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("will not be promoted"),
    );
    expect(users).toHaveLength(1);
    expect(users[0].password).toBe(existingPasswordHash);
    expect(users[0].role).toBe("user");

    expect(vehicleResult).toEqual({
      seeded: false,
      reason: "inventory_not_empty",
    });
    expect(vehicles).toHaveLength(1);
    expect(vehicles[0].make).toBe("Custom");
    expect(setupStates).toHaveLength(1);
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
