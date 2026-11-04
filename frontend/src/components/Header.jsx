import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/logo.png";

export default function Header() {
  const [auditoriums, setAuditoriums] = useState([]);
  const [selectedTheater, setSelectedTheater] = useState("oulu-pohjola");
  const moviesMenuRef = useRef(null);

  useEffect(() => {
    const closeOnOutsidePointer = (event) => {
      const menu = moviesMenuRef.current;
      if (menu?.open && !menu.contains(event.target)) menu.open = false;
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && moviesMenuRef.current)
        moviesMenuRef.current.open = false;
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  // Fetch auditoriums from backend on component mount
  useEffect(() => {
    fetch("http://localhost:5000/api/auditoriums")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setAuditoriums(data);
          setSelectedTheater(data[0].id);
        } else {
          throw new Error("Invalid data format");
        }
      })
      .catch((err) => {
        console.error("Failed to load auditoriums, using fallback:", err);
        const fallbackAuditoriums = [
          {
            id: "oulu-1",
            name: "Cinema RIO Oulu - Auditorium 1",
            capacity: 100,
          },
          {
            id: "oulu-2",
            name: "Cinema RIO Oulu - Auditorium 2",
            capacity: 200,
          },
          {
            id: "tampere-1",
            name: "Cinema RIO Tampere - Auditorium 1",
            capacity: 100,
          },
          {
            id: "tampere-2",
            name: "Cinema RIO Tampere - Auditorium 2",
            capacity: 200,
          },
        ];
        setAuditoriums(fallbackAuditoriums);
        setSelectedTheater(fallbackAuditoriums[0].id);
      });
  }, []);

  return (
    <header className="cinema-header">
      {/* Rio Cinema Logo Image + Text */}
      <Link
        to="/"
        className="d-flex align-items-center gap-2 text-decoration-none"
      >
        <img
          src={logo}
          alt="Rio Cinema Logo"
          style={{ height: "75px", width: "auto", objectFit: "contain" }}
        />
        <span className="cinema-logo">RIO CINEMA THEATERS</span>
      </Link>

      {/* Dynamic Theater & Auditorium Dropdown Selector */}
      <div>
        <select
          className="theater-select"
          value={selectedTheater}
          onChange={(e) => setSelectedTheater(e.target.value)}
        >
          {auditoriums.length === 0 ? (
            <option value="">Loading theaters...</option>
          ) : (
            auditoriums.map((aud) => (
              <option key={aud.id} value={aud.id}>
                {aud.name} ({aud.capacity} seats)
              </option>
            ))
          )}
        </select>
      </div>

      {/* Navbar Links with Updated Names */}
      <nav style={{ display: "flex", gap: "20px" }}>
        <details className="movies-menu" ref={moviesMenuRef}>
          <summary
            className="nav-link gold-nav-link"
            style={{ cursor: "pointer" }}
          >
            Movies <span aria-hidden="true">▾</span>
          </summary>
          <div className="movies-dropdown">
            <Link
              to="/movies/on-screen"
              className="movies-dropdown-link"
              onClick={() => {
                if (moviesMenuRef.current) moviesMenuRef.current.open = false;
              }}
            >
              On Screen
            </Link>
            <Link
              to="/movies/upcoming"
              className="movies-dropdown-link"
              onClick={() => {
                if (moviesMenuRef.current) moviesMenuRef.current.open = false;
              }}
            >
              Upcoming
            </Link>
          </div>
        </details>
        <Link to="/booking" className="gold-nav-link">
          Rio
        </Link>
        <Link to="/status" className="gold-nav-link">
          Pricing
        </Link>
        <Link to="/others" className="gold-nav-link">
          Tickets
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
