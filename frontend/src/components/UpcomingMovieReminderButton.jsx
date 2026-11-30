import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  checkAuthStatus,
  checkMovieNotification,
  subscribeToMovieNotifications,
} from "../../services/api";

export default function UpcomingMovieReminderButton({ movieId, className }) {
  const [status, setStatus] = useState("");
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!["guest", "success", "alreadyRegistered"].includes(status)) return;
    const dismissOutside = (event) => {
      if (!buttonRef.current?.contains(event.target)) setStatus("");
    };
    document.addEventListener("mousedown", dismissOutside);
    return () => document.removeEventListener("mousedown", dismissOutside);
  }, [status]);

  const handleReminder = async () => {
    if (status === "loading") return;
    setStatus("loading");

    try {
      const auth = await checkAuthStatus();
      if (!auth?.isAuthenticated || auth.user?.role !== "registered_user") {
        setStatus("guest");
        return;
      }
      const existing = await checkMovieNotification(movieId);
      if (existing.subscribed) {
        setStatus("alreadyRegistered");
        return;
      }
      await subscribeToMovieNotifications(movieId);
      setStatus("success");
    } catch (error) {
      console.error("Could not register movie reminder:", error);
      setStatus("error");
    }
  };

  const close = () => setStatus("");
  const copy = {
    loading: ["Checking your account", "Please wait a moment."],
    guest: ["Register to get reminders", "Please register to use this facility."],
    success: ["Reminder registered", "We’ll remind you when this movie is available."],
    alreadyRegistered: ["Reminder already registered", "You’re already signed up to be reminded about this movie."],
    error: ["Reminder not saved", "Please try again in a moment."],
  }[status];

  return (
    <div className="reminder-button-container" ref={buttonRef}>
      <button
        type="button"
        className={className}
        onClick={handleReminder}
        disabled={status === "loading"}
      >
        REMIND ME
        <svg className={`reminder-button-bell${status === "success" || status === "alreadyRegistered" ? " is-ringing" : ""}`} aria-hidden="true" viewBox="0 0 24 24">
          <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
      </button>
      {status === "guest" && (
        <div className="reminder-inline-message" role="status">
          <span>Please register to use this facility.</span>
          <button type="button" onClick={close} aria-label="Dismiss message">×</button>
        </div>
      )}
      {status === "success" && (
        <div className="reminder-inline-message reminder-set-message" role="status">
          <span>Reminder set</span>
        </div>
      )}
      {status === "alreadyRegistered" && (
        <div className="reminder-inline-message reminder-set-message" role="status">
          <span>Reminder already registered</span>
        </div>
      )}
      {status && !["guest", "success", "alreadyRegistered"].includes(status) && createPortal(
        <div className="reminder-popup-backdrop" onClick={close}>
          <div
            className="reminder-popup-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reminder-popup-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="reminder-popup-x" type="button" onClick={close} aria-label="Close">×</button>
            <div className={`reminder-popup-icon ${status === "success" || status === "alreadyRegistered" ? "reminder-popup-bell" : ""}`} aria-hidden="true">
              {status === "success" || status === "alreadyRegistered" ? "🔔" : "🎬"}
            </div>
            <h2 id="reminder-popup-title">{copy[0]}</h2>
            <p>{copy[1]}</p>
            {status !== "loading" && (
              <button className="reminder-popup-close" type="button" onClick={close}>Got it</button>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
