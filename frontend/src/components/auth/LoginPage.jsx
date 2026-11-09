import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function LoginPage() {
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const navigate = useNavigate();

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (isRegistering) {
      // Placeholder action for registration since it's not working yet
      setMessage("Registration feature is coming soon!");
      return;
    }

    // Existing login logic
    const res = await fetch(`${API_URL}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      credentials: "include",
    });

    const data = await res.json();
    if (res.ok) {
      navigate("/");
      window.location.reload();
    } else {
      setError(data.message || "Login failed");
    }
  };

  return (
    <div className="login-page-container">
      <h2>
        {isRegistering ? "Register for Rio Cinema" : "Login to Rio Cinema"}
      </h2>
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
          {isRegistering ? "Register (Coming Soon)" : "Login"}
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
          {isRegistering
            ? "Already have an account? Login"
            : "Don't have an account? Register"}
        </button>
      </div>
    </div>
  );
}
