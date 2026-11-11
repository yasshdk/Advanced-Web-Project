import React, { useState } from "react";

export default function UserRegitration({ onLogin }) {
  const [form, setForm] = useState({ email: "", phone: "", password: "", confirmPassword: "" });
  const [message, setMessage] = useState("");
  const api = import.meta.env.VITE_API_URL || "http://localhost:5000";

  async function submit(e) {
    e.preventDefault();
    if (form.password !== form.confirmPassword) return setMessage("Passwords do not match.");
    const { confirmPassword, ...registration } = form;
    const res = await fetch(`${api}/api/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(registration) });
    const data = await res.json();
    setMessage(res.ok ? "Registration complete. You can now log in." : data.message || "Registration failed.");
  }

  return <>
    <h2>Register for Rio Cinema</h2>
    <form onSubmit={submit}>
      <div className="login-form-group"><label htmlFor="register-email">Email <span aria-hidden="true" style={{ color: "#ffc700" }}>*</span>:</label><input id="register-email" type="email" className="login-input" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
      <div className="login-form-group"><label htmlFor="register-phone">Phone (optional):</label><input id="register-phone" type="tel" className="login-input" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
      <div className="login-form-group"><label htmlFor="register-password">Password <span aria-hidden="true" style={{ color: "#ffc700" }}>*</span>:</label><input id="register-password" type="password" className="login-input" required minLength={8} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}" title="At least 8 characters, including uppercase, lowercase, and a special character." value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /><small style={{ display: "block", marginTop: 6, color: "#ccc" }}>At least 8 characters, with uppercase, lowercase, and a special character.</small></div>
      <div className="login-form-group"><label htmlFor="register-confirm">Confirm password <span aria-hidden="true" style={{ color: "#ffc700" }}>*</span>:</label><input id="register-confirm" type="password" className="login-input" required value={form.confirmPassword} onChange={e => setForm({ ...form, confirmPassword: e.target.value })} /></div>
      {message && <p className="login-error-msg">{message}</p>}
      <button className="login-submit-btn">Register</button>
    </form>
    <div style={{ marginTop: 20, textAlign: "center" }}><button onClick={onLogin}>Already have an account? Login</button></div>
  </>;
}
