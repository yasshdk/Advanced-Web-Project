import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import UserRegitration from "./UserRegitration";

export default function LoginPage() {
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const location = useLocation();

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (isRegistering) return;

    // Existing login logic
    const res = await fetch(`${API_URL}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      credentials: "include",
    });

    const data = await res.json();
    if (res.ok) {
      // 1. Check URL query parameter (?redirect=...)
      const queryParams = new URLSearchParams(location.search);
      let redirectTo = queryParams.get("redirect");

      // 2. Fallback to sessionStorage if query param wasn't passed
      if (!redirectTo) {
        redirectTo = sessionStorage.getItem("redirectAfterLogin");
      }

      // Clear the sessionStorage backup
      sessionStorage.removeItem("redirectAfterLogin");

      // 3. Perform a clean full-page redirect to the exact previous page
      const targetUrl = redirectTo ? decodeURIComponent(redirectTo) : "/";
      window.location.href = targetUrl;
    } else {
      setError(data.message || "Login failed");
    }
  };

  return (
    <div className="login-page-container">
      {isRegistering ? (
        <UserRegitration onLogin={() => setIsRegistering(false)} />
      ) : (
        <>
          <h2>Login to Rio Cinema</h2>
          <form onSubmit={handleSubmit}>
            <div className="login-form-group">
              <label>Email:</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="login-input"
                required
              />
            </div>
            <div className="login-form-group">
              <label>Password:</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="login-input"
                required
              />
            </div>
            {error && <p className="login-error-msg">{error}</p>}
            {message && (
              <p
                style={{
                  color: "#ffc700",
                  fontSize: "0.9rem",
                  marginBottom: "15px",
                }}
              >
                {message}
              </p>
            )}

            <button type="submit" className="login-submit-btn">
              Login
            </button>
          </form>

          <div style={{ marginTop: "20px", textAlign: "center" }}>
            <button
              onClick={() => {
                setIsRegistering(!isRegistering);
                setError("");
                setMessage("");
              }}
              style={{
                background: "none",
                border: "none",
                color: "#ffc700",
                cursor: "pointer",
                fontSize: "0.9rem",
                textDecoration: "underline",
              }}
            >
              Don't have an account? Register
            </button>
          </div>
        </>
      )}
    </div>
  );
}
