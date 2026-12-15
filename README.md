# MotorHub

MotorHub is a full-stack car dealership inventory system. Buyers can register, browse available vehicles, and purchase a unit from inventory. Dealership administrators can add, edit, delete, and restock vehicles from the same dashboard.

[Live application](https://motorhub-car-dealership.vercel.app/) · [Backend health check](https://motorhub-car-dealership.onrender.com/api/health) · [Source repository](https://github.com/akshatha-27/motorhub-car-dealership)

## Features

| Buyer | Administrator |
| --- | --- |
| Register and sign in. Registration checks password confirmation in the browser and on the server. | Sign in with an administrator account provisioned by the backend. |
| Search by make, model, or category and filter by category. | Add vehicles and edit their make, model, category, price, and stock quantity. |
| View prices in INR, current stock, and availability. | Restock vehicles and delete listings. |
| Purchase one available unit per request. The API rejects purchases when stock is zero. | Use the dashboard to review the current inventory and stock totals. |

Purchasing updates inventory. Payment processing is outside the scope of this project.

## Technology

- **Frontend:** React, Vite, and CSS. Vercel hosts the production build.
- **Backend:** Node.js and Express. Render hosts the REST API.
- **Database:** MongoDB Atlas, accessed through Mongoose.
- **Authentication:** JWT bearer tokens and bcrypt password hashing.
- **Testing:** Jest and Supertest for backend tests. Oxlint checks the frontend.

The React app sends HTTP requests to Express. Express checks permissions, runs inventory operations, and reads or writes MongoDB records.

## Run locally

### Prerequisites

Install Git and Node.js 24 LTS with npm. Use an Atlas database for local development and add your development machine’s public IP to that Atlas project’s IP access list. If you enable starter-vehicle seeding on your own MongoDB server, use a replica set to support the seed transaction.

### 1. Clone the repository

```sh
git clone https://github.com/akshatha-27/motorhub-car-dealership.git
cd motorhub-car-dealership
```

### 2. Configure and run the backend

Create `backend/.env` using the template below. Replace the example values with your own. Use a separate database for local development.

```dotenv
MONGODB_URI=mongodb+srv://<db-user>:<db-password>@<atlas-host>/motorhub_dev
JWT_SECRET=<random-secret>
PORT=5000
SEED_VEHICLES_ON_START=true
```

Generate a signing secret locally with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

To provision a local admin on startup, add `ADMIN_EMAIL` and `ADMIN_PASSWORD` to the same file. Use an unused email and a strong private password. Skip those variables if you only want to use the buyer workflow. Keep `.env` out of Git.

From the repository root, run:

```sh
cd backend
npm ci
npm run dev
```

The local API runs at `http://localhost:5000/api` by default. Visit [the local health endpoint](http://localhost:5000/api/health) to check that the server responds.

### 3. Run the frontend

Open a second terminal at the repository root:

```sh
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). The development build calls `http://localhost:5000/api` by default. If you use a different backend address or port, set `VITE_API_URL` in `frontend/.env.local`, including the `/api` path, then restart Vite.

On Windows PowerShell, use `npm.cmd` in place of `npm` if PowerShell blocks `npm.ps1`.

## Startup setup and deployment

Once MongoDB connects, the backend completes startup setup before it accepts requests.

- If both `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set and the email is unused, startup creates an admin. Existing accounts keep their passwords and roles.
- If `SEED_VEHICLES_ON_START=true` and the inventory has never been initialized, startup creates 30 starter vehicles in an empty inventory. It saves the vehicles and the completion marker in one MongoDB transaction. An inventory that already contains vehicles is preserved. Once setup completes, restarts preserve stock changes and deletions, even if the showroom is empty.

### Render backend

Set the service root directory to `backend`, the build command to `npm ci`, and the start command to `npm start`. Set `MONGODB_URI` and `JWT_SECRET` under **Environment**. Add the optional admin and seed variables there when provisioning a fresh database. Add all outbound IP ranges listed under **Connect → Outbound** to the target Atlas project’s IP access list. After deployment, check the Render logs and visit [the health endpoint](https://motorhub-car-dealership.onrender.com/api/health).

### Vercel frontend

Set the project root to `frontend` and use the Vite preset. The build command is `npm run build` and the output directory is `dist`. Set `VITE_API_URL` to the Render base URL ending in `/api` if you want to override the built-in production URL. Redeploy Vercel after changing that variable.

## REST API

Send `Authorization: Bearer <token>` with protected requests. Both registration and login can return a token. Public registration creates a buyer account.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Check the server response |
| POST | `/api/auth/register` | Public | Register with name, email, password, and `confirmPassword` |
| POST | `/api/auth/login` | Public | Sign in with email and password |
| GET | `/api/vehicles` | Signed in | List vehicles, with optional `search` and `category` query parameters |
| POST | `/api/vehicles` | Admin | Add a vehicle |
| PUT | `/api/vehicles/:id` | Admin | Update a vehicle |
| DELETE | `/api/vehicles/:id` | Admin | Delete a vehicle |
| POST | `/api/vehicles/:id/purchase` | Signed in | Decrease stock by one if a unit is available |
| POST | `/api/vehicles/:id/restock` | Admin | Increase stock by a positive integer `quantity` |

## Testing

Run backend commands from `backend` after installing dependencies. The startup suite uses mocks and can run without a database:

```sh
npm test -- tests/startup.test.js
```

For the full suite, set `MONGODB_URI` to a **dedicated test database** and set a test `JWT_SECRET` before running `npm test`. The auth and vehicle suites use `MONGODB_URI` and write test records.

| Suite | Coverage focus |
| --- | --- |
| `tests/auth.test.js` | Registration, matching and mismatched passwords, missing confirmation, login |
| `tests/vehicles.test.js` | Vehicle creation, listing, search, purchasing, out-of-stock behavior, restocking |
| `tests/startup.test.js` | Setup order, repeated startup, rollback and retry, and preservation of existing accounts and inventory |

**Recorded check for commit `cfdc5e7`:** The isolated startup suite passed **5 of 5 tests**. The database-backed suites were not run for this README update.

From `frontend`, run `npm run lint` and `npm run build` to check the frontend.

## Project layout

| Path | Contents |
| --- | --- |
| `frontend/src/` | React screens, inventory dashboard, and styles |
| `backend/src/routes/` | Authentication and vehicle endpoints |
| `backend/src/middleware/` | Authentication and role checks |
| `backend/src/models/` | User, vehicle, and startup state models |
| `backend/src/startup/` | Admin and starter-inventory setup |
| `backend/tests/` | API and startup tests |
