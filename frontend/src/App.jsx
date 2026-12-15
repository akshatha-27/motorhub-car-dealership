import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";

const API =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV
    ? "http://localhost:5000/api"
    : "https://motorhub-car-dealership.onrender.com/api");

const CATEGORIES = [
  { value: "", label: "All categories" },
  { value: "Sedan", label: "Sedan" },
  { value: "SUV", label: "SUV" },
  { value: "MUV", label: "MUV" },
  { value: "Hatchback", label: "Hatchback" },
  { value: "Coupe", label: "Coupe" },
  { value: "Electric", label: "Electric" },
];

const VEHICLE_IMAGE =
  "https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=900&q=80";

function isErrorMessage(text) {
  const lower = text.toLowerCase();
  return (
    lower.includes("fail") ||
    lower.includes("could not") ||
    lower.includes("error") ||
    lower.includes("invalid") ||
    lower.includes("valid") ||
    lower.includes("not configured") ||
    lower.includes("out of stock") ||
    lower.includes("required") ||
    lower.includes("already") ||
    lower.includes("denied") ||
    lower.includes("unauthorized")
  );
}

function BrandMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 17H3a1 1 0 0 1-1-1v-4.2a2 2 0 0 1 .6-1.43L5.2 7.8A3 3 0 0 1 7.3 7h8.9a3 3 0 0 1 2.24 1l2.2 2.46A2 2 0 0 1 21 11.8V16a1 1 0 0 1-1 1h-2" />
      <circle cx="7.5" cy="17" r="2.5" />
      <circle cx="16.5" cy="17" r="2.5" />
      <path d="M10 17h4" />
    </svg>
  );
}

function App() {
  const [vehicles, setVehicles] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [userRole, setUserRole] = useState(
    () => localStorage.getItem("role") || "",
  );
  const [adminForm, setAdminForm] = useState({
    make: "",
    model: "",
    category: "SUV",
    price: "",
    quantity: "",
  });

  const [editingId, setEditingId] = useState(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef(null);

  const handleLogout = () => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.href = "/";
  };

  const loadVehicles = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (category) params.set("category", category);

      const response = await fetch(`${API}/vehicles?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      console.log("Vehicles from API:", data);

      if (!response.ok)
        throw new Error(data.message || "Could not load inventory");
      setVehicles(data);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }, [token, search, category]);

  useEffect(() => {
    if (token) {
      loadVehicles();
    }
  }, [token, loadVehicles]);

  async function login(event) {
    event.preventDefault();
    setMessage("");
    setConfirmPasswordError("");

    if (isRegister && password !== confirmPassword) {
      setConfirmPasswordError("Passwords do not match");
      return;
    }

    try {
      const endpoint = isRegister ? "register" : "login";

      const body = isRegister
        ? { name, email, password, confirmPassword }
        : { email, password };

      const response = await fetch(`${API}/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Authentication failed");
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("role", data.user.role);
      localStorage.setItem("username", data.user.name);
      setToken(data.token);
      setUserRole(data.user.role);
      setName("");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function restockVehicle(vehicleId) {
    const amount = Number(window.prompt("How many units do you want to add?"));

    if (!Number.isInteger(amount) || amount <= 0) {
      setMessage("Please enter a valid positive whole number.");
      return;
    }

    try {
      const response = await fetch(`${API}/vehicles/${vehicleId}/restock`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quantity: amount }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not restock vehicle");
      }

      setMessage("Vehicle restocked successfully!");
      await loadVehicles();

      setTimeout(() => {
        setMessage("");
      }, 3000);
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function deleteVehicle(vehicleId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this vehicle?",
    );

    if (!confirmed) return;

    try {
      const response = await fetch(`${API}/vehicles/${vehicleId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete vehicle");
      }

      setMessage("Vehicle deleted successfully!");
      await loadVehicles();
      setTimeout(() => {
        setMessage("");
      }, 3000);
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function saveVehicle(event) {
    event.preventDefault();
    setMessage("");

    try {
      const isEditing = Boolean(editingId);
      const response = await fetch(
        isEditing ? `${API}/vehicles/${editingId}` : `${API}/vehicles`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ...adminForm,
            price: Number(adminForm.price),
            quantity: Number(adminForm.quantity),
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not save vehicle");
      }

      setMessage(
        isEditing
          ? "Vehicle updated successfully!"
          : "Vehicle added successfully!",
      );
      setAdminForm({
        make: "",
        model: "",
        category: "SUV",
        price: "",
        quantity: "",
      });
      setEditingId(null);
      await loadVehicles();

      setTimeout(() => {
        setMessage("");
      }, 3000);
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function purchase(vehicleId) {
    try {
      const response = await fetch(`${API}/vehicles/${vehicleId}/purchase`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Purchase failed");
      }

      await loadVehicles();
      setMessage("Purchase successful!");

      setTimeout(() => {
        setMessage("");
      }, 3000);
    } catch (error) {
      setMessage(error.message);
    }
  }

  useEffect(() => {
    function handleClickOutside(event) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setIsUserMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsUserMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  if (!token) {
    return (
      <main className="auth-page">
        <section
          className={`auth-card ${isRegister ? "register-mode" : ""}`}
          aria-labelledby="auth-heading-title"
        >
          <div className="auth-brand">
            <div className="auth-brand-top">
              <div className="auth-logo-mark" aria-hidden="true">
                <BrandMark />
              </div>
              <span className="auth-brand-tag">DEALERSHIP PORTAL</span>
            </div>

            <div className="auth-brand-copy">
              <h1>
                Motor<span>Hub</span>
              </h1>
              <p className="brand-description">
                Manage showroom stock, compare body styles, and complete lot
                purchases from one streamlined dealership workspace.
              </p>
            </div>

            <ul className="auth-highlights">
              <li>Live lot inventory and unit counts</li>
              <li>Fast search by make, model, or category</li>
              <li>Dedicated admin stock management</li>
            </ul>
          </div>

          <div className="auth-form-panel">
            <div className="auth-heading">
              <p className="auth-eyebrow">
                {isRegister ? "NEW ACCOUNT" : "MEMBER ACCESS"}
              </p>
              <h2 id="auth-heading-title">
                {isRegister ? "Create your account" : "Welcome back"}
              </h2>
              <p className="auth-subtitle">
                {isRegister
                  ? "Register to browse available dealership inventory."
                  : "Sign in to view showroom inventory and manage vehicles."}
              </p>
            </div>

            <form onSubmit={login} className="motorhub-form">
              {isRegister && (
                <div className="motorhub-field">
                  <label htmlFor="motorhub-name">Full Name</label>
                  <div className="motorhub-input">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
                    </svg>
                    <input
                      id="motorhub-name"
                      type="text"
                      autoComplete="name"
                      placeholder="Enter your full name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              <div className="motorhub-field">
                <label htmlFor="motorhub-email">Email Address</label>
                <div className="motorhub-input">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect width="20" height="16" x="2" y="4" rx="2" />
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                  </svg>
                  <input
                    id="motorhub-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="motorhub-field">
                <label htmlFor="motorhub-password">Password</label>
                <div className="motorhub-input">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <input
                    id="motorhub-password"
                    type="password"
                    autoComplete={
                      isRegister ? "new-password" : "current-password"
                    }
                    placeholder={
                      isRegister
                        ? "At least 8 characters"
                        : "Enter your password"
                    }
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (confirmPasswordError) setConfirmPasswordError("");
                    }}
                    required
                  />
                </div>
              </div>

              {isRegister && (
                <div className="motorhub-field">
                  <label htmlFor="motorhub-confirm-password">
                    Confirm Password
                  </label>
                  <div
                    className={`motorhub-input ${
                      confirmPasswordError ? "has-error" : ""
                    }`}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <input
                      id="motorhub-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Re-enter your password"
                      value={confirmPassword}
                      aria-invalid={Boolean(confirmPasswordError)}
                      aria-describedby={
                        confirmPasswordError
                          ? "confirm-password-error"
                          : undefined
                      }
                      onChange={(event) => {
                        setConfirmPassword(event.target.value);
                        if (confirmPasswordError) setConfirmPasswordError("");
                      }}
                      required
                    />
                  </div>
                  {confirmPasswordError && (
                    <p
                      id="confirm-password-error"
                      className="field-error"
                      role="alert"
                    >
                      {confirmPasswordError}
                    </p>
                  )}
                </div>
              )}

              {/*
              {!isRegister && (
                <div className="motorhub-forgot">
                  <button
                    type="button"
                    className="text-link-button"
                    onClick={() =>
                      setMessage("Password reset is not configured yet.")
                    }
                  >
                    Forgot Password?
                  </button>
                </div>
              )}
              */}

              <button type="submit" className="motorhub-submit">
                <span>{isRegister ? "Create Account" : "Sign In"}</span>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            </form>

            {message && (
              <p
                className={`motorhub-message ${
                  isErrorMessage(message) ? "is-error" : "is-info"
                }`}
                role="status"
              >
                {message}
              </p>
            )}

            <div className="motorhub-switch">
              <span>
                {isRegister
                  ? "Already have an account?"
                  : "Don't have an account?"}
              </span>
              <button
                type="button"
                className="text-link-button"
                onClick={() => {
                  setIsRegister(!isRegister);
                  setConfirmPassword("");
                  setConfirmPasswordError("");
                  setMessage("");
                }}
              >
                {isRegister ? "Sign In" : "Sign Up"}
              </button>
            </div>

            <p className="motorhub-footer">
              © 2026 MotorHub · Dealership Inventory Portal
            </p>
          </div>
        </section>
      </main>
    );
  }

  const displayName =
    localStorage.getItem("username") ||
    localStorage.getItem("name") ||
    JSON.parse(localStorage.getItem("user") || "{}").username ||
    JSON.parse(localStorage.getItem("user") || "{}").name ||
    "User";

  const totalUnits = vehicles.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0,
  );
  const inStockCount = vehicles.filter((item) => item.quantity > 0).length;
  const outOfStockCount = vehicles.filter((item) => item.quantity === 0).length;
  const hasActiveFilters = Boolean(search.trim() || category);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-lockup">
            <div className="brand-badge" aria-hidden="true">
              <BrandMark />
            </div>
            <div>
              <span className="brand-wordmark">MotorHub</span>
              <p className="brand-subtitle">Dealership Inventory Dashboard</p>
            </div>
          </div>

          <div className="topbar-actions">
            <span
              className={`role-pill ${
                userRole === "admin" ? "role-admin" : "role-buyer"
              }`}
            >
              {userRole === "admin" ? "Admin Access" : "Showroom Buyer"}
            </span>

            <div className="user-menu-container" ref={userMenuRef}>
              <button
                type="button"
                className="user-menu-trigger"
                onClick={() => setIsUserMenuOpen((open) => !open)}
                aria-label="Open user menu"
                aria-expanded={isUserMenuOpen}
                aria-haspopup="menu"
              >
                <span className="user-avatar" aria-hidden="true">
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="user-trigger-name">{displayName}</span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {isUserMenuOpen && (
                <div className="user-dropdown" role="menu">
                  <div className="user-dropdown-header">
                    <p className="user-dropdown-name">{displayName}</p>
                    <p className="user-dropdown-role">
                      {userRole === "admin" ? "Inventory Manager" : "Customer"}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="user-dropdown-logout"
                    onClick={handleLogout}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" x2="9" y1="12" y2="12" />
                    </svg>
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="page">
        <section className="dashboard-intro" aria-label="Showroom overview">
          <div>
            <p className="eyebrow">LOT OVERVIEW</p>
            <h1>Showroom Inventory</h1>
            <p className="intro-copy">
              Search live inventory, check unit availability, and{" "}
              {userRole === "admin"
                ? "manage dealership stock."
                : "purchase available vehicles."}
            </p>
          </div>

          <div className="stats-grid">
            <div className="stat-card">
              <span className="stat-label">Listed Models</span>
              <strong className="stat-value">{vehicles.length}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Units</span>
              <strong className="stat-value">{totalUnits}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">In Stock</span>
              <strong className="stat-value">{inStockCount}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Out of Stock</span>
              <strong className="stat-value stat-out">{outOfStockCount}</strong>
            </div>
          </div>
        </section>

        {message && (
          <div
            className={`message ${
              isErrorMessage(message) ? "message-error" : "message-success"
            }`}
            role="status"
          >
            <span>{message}</span>
            <button
              type="button"
              className="message-dismiss"
              onClick={() => setMessage("")}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}

        {userRole === "admin" && (
          <section className="admin-panel" aria-labelledby="admin-panel-title">
            <div className="admin-panel-header">
              <div>
                <p className="eyebrow">ADMIN CONTROLS</p>
                <h2 id="admin-panel-title">
                  {editingId ? "Edit Vehicle" : "Manage Inventory"}
                </h2>
                <p className="muted">
                  Add new vehicles to the lot, update pricing, or adjust stock
                  levels.
                </p>
              </div>
              <span className="admin-badge">ADMIN</span>
            </div>

            <form onSubmit={saveVehicle} className="admin-form">
              <div className="form-field">
                <label htmlFor="admin-make">Make</label>
                <input
                  id="admin-make"
                  type="text"
                  placeholder="e.g. Toyota"
                  value={adminForm.make}
                  onChange={(e) =>
                    setAdminForm({ ...adminForm, make: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="admin-model">Model</label>
                <input
                  id="admin-model"
                  type="text"
                  placeholder="e.g. Corolla"
                  value={adminForm.model}
                  onChange={(e) =>
                    setAdminForm({ ...adminForm, model: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="admin-category">Category</label>
                <select
                  id="admin-category"
                  value={adminForm.category}
                  onChange={(e) =>
                    setAdminForm({ ...adminForm, category: e.target.value })
                  }
                >
                  <option value="SUV">SUV</option>
                  <option value="MUV">MUV</option>
                  <option value="Sedan">Sedan</option>
                  <option value="Hatchback">Hatchback</option>
                  <option value="Coupe">Coupe</option>
                  <option value="Electric">Electric</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="admin-price">Price (₹)</label>
                <input
                  id="admin-price"
                  type="number"
                  placeholder="e.g. 1850000"
                  min="0"
                  step="0.01"
                  value={adminForm.price}
                  onChange={(e) =>
                    setAdminForm({ ...adminForm, price: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="admin-quantity">Stock Quantity</label>
                <input
                  id="admin-quantity"
                  type="number"
                  placeholder="e.g. 5"
                  min="0"
                  step="1"
                  value={adminForm.quantity}
                  onChange={(e) =>
                    setAdminForm({ ...adminForm, quantity: e.target.value })
                  }
                  required
                />
              </div>

              <div className="admin-form-actions">
                <button type="submit" className="primary">
                  {editingId ? "Save Changes" : "Add Vehicle"}
                </button>

                {editingId && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setEditingId(null);
                      setAdminForm({
                        make: "",
                        model: "",
                        category: "SUV",
                        price: "",
                        quantity: "",
                      });
                    }}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        <section
          className="filters-panel"
          aria-label="Search and filter vehicles"
        >
          <div className="filters-main">
            <div className="filter-field filter-search">
              <label htmlFor="inventory-search">Search inventory</label>
              <div className="search-input-wrap">
                <svg
                  className="search-icon"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  id="inventory-search"
                  type="search"
                  placeholder="Search by make, model, or category..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>

            <div className="filter-field filter-select">
              <label htmlFor="inventory-category">Category</label>
              <select
                id="inventory-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                aria-label="Filter by category"
              >
                {CATEGORIES.map((item) => (
                  <option key={item.value || "all"} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-actions">
              {hasActiveFilters && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setSearch("");
                    setCategory("");
                  }}
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                className="secondary"
                onClick={loadVehicles}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                  <path d="M21 3v5h-5" />
                </svg>
                Refresh
              </button>
            </div>
          </div>

          <div className="category-pills" role="group" aria-label="Quick category filter">
            {CATEGORIES.map((item) => {
              const isActive = category === item.value;
              return (
                <button
                  key={item.value || "all"}
                  type="button"
                  className={`category-pill ${isActive ? "is-active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => setCategory(item.value)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        <div className="inventory-heading">
          <div>
            <h2>Available Vehicles</h2>
            <p className="inventory-subtext">
              {hasActiveFilters
                ? "Showing filtered showroom matches"
                : "Current vehicles in dealership inventory"}
            </p>
          </div>
          <span className="results-count">
            {vehicles.length} {vehicles.length === 1 ? "vehicle" : "vehicles"}
          </span>
        </div>

        {loading ? (
          <div className="loading-state" role="status">
            <span className="loading-spinner" aria-hidden="true" />
            <p>Loading inventory...</p>
          </div>
        ) : vehicles.length === 0 ? (
          <section className="empty-state">
            <h3>No vehicles found</h3>
            <p>
              {hasActiveFilters
                ? "No vehicles match your current search or category filter."
                : "There are currently no vehicles in the inventory."}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setSearch("");
                  setCategory("");
                }}
              >
                Reset Search &amp; Filters
              </button>
            )}
          </section>
        ) : (
          <section className="vehicle-grid" aria-label="Vehicle inventory">
            {vehicles.map((vehicle) => {
              const isOutOfStock = vehicle.quantity === 0;
              const isAdmin =
                userRole === "admin" ||
                localStorage.getItem("role") === "admin";

              return (
                <article
                  className={`vehicle-card ${
                    isOutOfStock ? "is-out-of-stock" : ""
                  }`}
                  key={vehicle._id}
                >
                  <div className="vehicle-art">
                    <img
                      src={VEHICLE_IMAGE}
                      alt={`${vehicle.make} ${vehicle.model}`}
                      className="vehicle-image"
                    />
                    <span className="category-tag">{vehicle.category}</span>
                    {isOutOfStock && (
                      <span className="out-of-stock-badge">Out of Stock</span>
                    )}
                  </div>

                  <div className="vehicle-content">
                    <div className="vehicle-header">
                      <p className="vehicle-make">{vehicle.make}</p>
                      <h3 className="vehicle-title">
                        <span className="sr-only">{vehicle.make} </span>
                        {vehicle.model}
                      </h3>
                    </div>

                    <div className="vehicle-metrics">
                      <div className="metric-block">
                        <span className="metric-label">Price</span>
                        <strong className="vehicle-price">
                          {Number(vehicle.price).toLocaleString("en-IN", {
                            style: "currency",
                            currency: "INR",
                            maximumFractionDigits: 0,
                          })}
                        </strong>
                      </div>

                      <div className="metric-block metric-stock">
                        <span className="metric-label">Stock</span>
                        <p
                          className={`stock ${
                            isOutOfStock ? "unavailable" : "available"
                          }`}
                        >
                          <span className="stock-dot" aria-hidden="true" />
                          {isOutOfStock
                            ? "Out of stock"
                            : `${vehicle.quantity} in stock`}
                        </p>
                      </div>
                    </div>

                    {userRole === "admin" && (
                      <div
                        className="admin-actions"
                        role="group"
                        aria-label={`Manage ${vehicle.make} ${vehicle.model}`}
                      >
                        <button
                          type="button"
                          className="secondary admin-btn"
                          onClick={() => {
                            setEditingId(vehicle._id);
                            setAdminForm({
                              make: vehicle.make,
                              model: vehicle.model,
                              category: vehicle.category,
                              price: String(vehicle.price),
                              quantity: String(vehicle.quantity),
                            });
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="secondary admin-btn admin-btn-restock"
                          onClick={() => restockVehicle(vehicle._id)}
                        >
                          Restock
                        </button>

                        <button
                          type="button"
                          className="secondary admin-btn admin-btn-delete"
                          onClick={() => deleteVehicle(vehicle._id)}
                        >
                          Delete
                        </button>
                      </div>
                    )}

                    <div className="vehicle-footer">
                      <button
                        type="button"
                        className={`primary purchase-btn ${
                          isOutOfStock ? "is-unavailable-btn" : ""
                        }`}
                        disabled={isAdmin || isOutOfStock}
                        title={
                          isAdmin && !isOutOfStock
                            ? "Buyer account required to purchase"
                            : undefined
                        }
                        onClick={() => {
                          if (
                            window.confirm(
                              `Are you sure you want to purchase ${vehicle.make} ${vehicle.model}?`,
                            )
                          ) {
                            purchase(vehicle._id);
                          }
                        }}
                      >
                        {isOutOfStock ? "Out of Stock" : "Purchase Vehicle"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
