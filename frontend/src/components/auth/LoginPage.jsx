import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import UserRegitration from "./UserRegitration";
import { Turnstile } from "@marsidev/react-turnstile";

export default function LoginPage() {
  const [isRegistering, setIsRegistering] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaWidgetKey, setCaptchaWidgetKey] = useState(0);

  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;

  const location = useLocation();

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (isRegistering) return;
    if (!captchaToken) {
      return setMessage("Please complete the CAPTCHA verification.");
    }

    // Existing login logic
    const res = await fetch(`${API_URL}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, captchaToken }),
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
      setCaptchaToken("");
      setCaptchaWidgetKey((key) => key + 1);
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

            <div className="login-form-group" style={{ marginTop: 20 }}>
              {siteKey ? (
                <Turnstile
                  key={captchaWidgetKey}
                  siteKey={siteKey}
                  onSuccess={(token) => {
                    setCaptchaToken(token);
                    setMessage("");
                  }}
                  onExpire={() => setCaptchaToken("")}
                  onError={() => {
                    setCaptchaToken("");
                    setMessage(
                      "CAPTCHA could not load. Please refresh and try again.",
                    );
                  }}
                  options={{ theme: "dark" }}
                />
              ) : (
                <p className="login-error-msg">
                  CAPTCHA is not configured. Please contact the cinema.
                </p>
              )}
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

            <button
              type="submit"
              className="login-submit-btn"
              disabled={!captchaToken || !siteKey}
            >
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
          <div style={{ marginTop: "10px", textAlign: "center" }}>
            <button
              type="button"
              onClick={() => setShowForgotPassword(!showForgotPassword)}
              style={{ background: "none", border: "none", color: "#ffc700", cursor: "pointer", textDecoration: "underline" }}
            >
              Forgot password?
            </button>
            {showForgotPassword && (
              <form onSubmit={(e) => { e.preventDefault(); setMessage("Password reset is ready for backend connection."); }}>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="login-input" placeholder="Registered email" required />
                <button type="submit" className="login-submit-btn">Send reset link</button>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
}
