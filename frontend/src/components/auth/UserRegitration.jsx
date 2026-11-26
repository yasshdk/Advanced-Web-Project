import React, { useState } from "react";
import { registerUser } from "../../../services/api";

function PasswordEye({ visible }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      {visible ? <circle cx="12" cy="12" r="3" /> : <path d="m3 3 18 18" />}
    </svg>
  );
}

export default function UserRegitration({ onLogin }) {
  const [form, setForm] = useState({
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setMessage("");

    if (form.password !== form.confirmPassword) {
      return setMessage("Passwords do not match.");
    }

    setLoading(true);
    try {
      const { confirmPassword, ...registrationData } = form;
      await registerUser(registrationData);

      // Hide form and show the curtain success state
      setSuccess(true);
    } catch (err) {
      setMessage(err.message || "Registration failed.");
    } finally {
      setLoading(false);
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
          <label htmlFor="register-password">
            Password{" "}
            <span aria-hidden="true" style={{ color: "#ffc700" }}>
              *
            </span>
            :
          </label>
          <div style={{ position: "relative" }}>
            <input
              id="register-password"
              type={showPassword ? "text" : "password"}
              className="login-input"
              required
              minLength={8}
              pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}"
              title="At least 8 characters, including uppercase, lowercase, and a special character."
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              style={{ paddingRight: 36 }}
            />
            <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password visibility" style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: 0, background: "none", color: "#ffc700", cursor: "pointer" }}>
              <PasswordEye visible={showPassword} />
            </button>
          </div>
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
          <div style={{ position: "relative" }}>
            <input
              id="register-confirm"
              type={showConfirmPassword ? "text" : "password"}
              className="login-input"
              required
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              style={{ paddingRight: 36 }}
            />
            <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} aria-label="Toggle confirm password visibility" style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: 0, background: "none", color: "#ffc700", cursor: "pointer" }}>
              <PasswordEye visible={showConfirmPassword} />
            </button>
          </div>
        </div>
        {message && <p className="login-error-msg">{message}</p>}
        <button className="login-submit-btn" disabled={loading}>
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
