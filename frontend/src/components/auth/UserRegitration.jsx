import React, { useState } from "react";
import { Turnstile } from "@marsidev/react-turnstile";
import { registerUser } from "../../../services/api";

export default function UserRegitration({ onLogin }) {
  const [form, setForm] = useState({
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaWidgetKey, setCaptchaWidgetKey] = useState(0);

  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;

  async function submit(e) {
    e.preventDefault();
    setMessage("");

    if (form.password !== form.confirmPassword) {
      return setMessage("Passwords do not match.");
    }

    if (!captchaToken) {
      return setMessage("Please complete the CAPTCHA verification.");
    }

    setLoading(true);
    try {
      const { confirmPassword, ...registrationData } = form;

      await registerUser({
        ...registrationData,
        captchaToken,
      });

      // Hide form and show the curtain success state
      setSuccess(true);
    } catch (err) {
      setMessage(err.message || "Registration failed.");
    } finally {
      setLoading(false);
      setCaptchaToken("");
      setCaptchaWidgetKey((key) => key + 1);
    }
  }

  // Success view styled with the dark red curtain aesthetic
  if (success) {
    return (
      <div className="text-center p-4">
        <div
          className="p-5 mb-4"
          role="alert"
          style={{
            backgroundColor: "#610000",
            backgroundImage: `
              repeating-linear-gradient(
                90deg,
                rgba(0, 0, 0, 0.25) 0px,
                rgba(0, 0, 0, 0.25) 30px,
                transparent 30px,
                transparent 60px
              ),
              linear-gradient(to bottom, #8b0000, #400000)
            `,
            border: "2px solid #ffc700",
            borderRadius: "8px",
            color: "#ffffff",
            boxShadow:
              "inset 0 10px 15px rgba(0, 0, 0, 0.6), 0 4px 15px rgba(0, 0, 0, 0.7)",
          }}
        >
          <h4
            className="mb-3"
            style={{ color: "#ffc700", fontWeight: "800", fontSize: "1.5rem" }}
          >
            🎉 Registration Complete!
          </h4>
          <p
            className="mb-0"
            style={{
              fontWeight: "bold",
              fontSize: "1.05rem",
              color: "#ffffff",
            }}
          >
            Your account has been successfully created. You can now log in using
            your credentials.
          </p>
        </div>
        <button
          onClick={onLogin}
          style={{
            background: "#ffc700",
            color: "#000000",
            border: "none",
            fontWeight: "bold",
            padding: "10px 24px",
            borderRadius: "4px",
            cursor: "pointer",
            fontSize: "1rem",
          }}
        >
          Go to Login
        </button>
      </div>
    );
  }

  return (
    <>
      <h2>Register for Rio Cinema</h2>
      <form onSubmit={submit}>
        <div className="login-form-group">
          <label htmlFor="register-email">
            Email{" "}
            <span aria-hidden="true" style={{ color: "#ffc700" }}>
              *
            </span>
            :
          </label>
          <input
            id="register-email"
            type="email"
            className="login-input"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>

        <div className="login-form-group">
          <label htmlFor="register-phone">Phone (optional):</label>
          <input
            id="register-phone"
            type="tel"
            className="login-input"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>

        <div className="login-form-group">
          <label htmlFor="register-password">
            Password{" "}
            <span aria-hidden="true" style={{ color: "#ffc700" }}>
              *
            </span>
            :
          </label>
          <input
            id="register-password"
            type="password"
            className="login-input"
            required
            minLength={8}
            pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}"
            title="At least 8 characters, including uppercase, lowercase, and a special character."
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <small style={{ display: "block", marginTop: 6, color: "#ccc" }}>
            At least 8 characters, with uppercase, lowercase, and a special
            character.
          </small>
        </div>

        <div className="login-form-group">
          <label htmlFor="register-confirm">
            Confirm password{" "}
            <span aria-hidden="true" style={{ color: "#ffc700" }}>
              *
            </span>
            :
          </label>
          <input
            id="register-confirm"
            type="password"
            className="login-input"
            required
            value={form.confirmPassword}
            onChange={(e) =>
              setForm({ ...form, confirmPassword: e.target.value })
            }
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

        {message && <p className="login-error-msg">{message}</p>}

        <button
          className="login-submit-btn"
          disabled={loading || !captchaToken || !siteKey}
        >
          {loading ? "Registering..." : "Register"}
        </button>
      </form>

      <div style={{ marginTop: 20, textAlign: "center" }}>
        <button
          onClick={onLogin}
          style={{
            background: "none",
            border: "none",
            color: "#ffc700",
            cursor: "pointer",
            textDecoration: "underline",
          }}
        >
          Already have an account? Login
        </button>
      </div>
    </>
  );
}
