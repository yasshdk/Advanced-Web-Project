import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
// 1. Import the logo from the assets folder
import logo from "../assets/logo.png"; // Adjust the relative path if your Header component is in a subfolder

export default function Header({ selectedScreen, onScreenChange }) {
  const moviesMenuRef = useRef(null);

  useEffect(() => {
    const closeMenu = (event) => {
      const menu = moviesMenuRef.current;
      if (menu?.open && !menu.contains(event.target)) menu.open = false;
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && moviesMenuRef.current) moviesMenuRef.current.open = false;
    };
    document.addEventListener("click", closeMenu);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeMenu);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return (
    <header className="cinema-header">
      {/* Rio Cinema Logo Image + Text */}
      <Link
        to="/"
        className="d-flex align-items-center gap-2 text-decoration-none"
      >
        <img
          // 2. Pass the imported variable into the src attribute
          src={logo}
          alt="Rio Cinema Logo"
          style={{ height: "75px", width: "auto", objectFit: "contain" }}
        />
        <span className="cinema-logo">RIO CINEMA</span>
      </Link>
      {/* Theater & Auditorium Dropdown Selector */}
      <div>
        <select className="theater-select" value={selectedScreen} onChange={(event) => onScreenChange(event.target.value)} aria-label="Filter movies by screen">
          <option value="all">All Screens</option>
          <option value="oulu-pohjola">
            Oulu: Pohjola Sali (Large - 200 seats)
          </option>
          <option value="oulu-revontuli">
            Oulu: Revontuli Studio (Small - 100 seats)
          </option>
          <option value="tampere-hervanta">
            Tampere: Hervanta Arena (Large - 200 seats)
          </option>
          <option value="tampere-koski">
            Tampere: Koski Studio (Small - 100 seats)
          </option>
        </select>
      </div>

      {/* Navbar Links */}
      <nav style={{ display: "flex", gap: "20px" }}>
        <details className="movies-menu" ref={moviesMenuRef}>
          <summary className="nav-link">
            Movies <span aria-hidden="true">▾</span>
          </summary>
          <div className="movies-dropdown">
            <Link to="/movies/on-screen" className="movies-dropdown-link" onClick={() => { onScreenChange("all"); if (moviesMenuRef.current) moviesMenuRef.current.open = false; }}>
              On Screen
            </Link>
            <Link to="/movies/upcoming" className="movies-dropdown-link" onClick={() => { if (moviesMenuRef.current) moviesMenuRef.current.open = false; }}>
              Upcoming
            </Link>
          </div>
        </details>
        <Link to="/booking" className="nav-link">
          Booking
        </Link>
        <Link to="/status" className="nav-link">
          Status
        </Link>
        <Link to="/others" className="nav-link">
          Others
        </Link>
      </nav>

      {/* Login Icon */}
      <button
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          fontSize: "1.2rem",
        }}
        title="Login"
      >
        👤
      </button>
    </header>
  );
}
