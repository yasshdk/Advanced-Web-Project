import React from "react";
import { Link } from "react-router-dom";

export default function Header() {
  return (
    <header className="cinema-header">
      {/* Rio Cinema Logo */}
      <Link to="/" className="cinema-logo">
        🎬 Rio Cinema
      </Link>

      {/* Theater & Auditorium Dropdown Selector */}
      <div>
        <select className="theater-select" defaultValue="oulu-pohjola">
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
        <details className="movies-menu">
          <summary className="nav-link">Movies <span aria-hidden="true">▾</span></summary>
          <div className="movies-dropdown">
            <Link to="/movies/on-screen" className="movies-dropdown-link">On Screen</Link>
            <Link to="/movies/upcoming" className="movies-dropdown-link">Upcoming</Link>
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
