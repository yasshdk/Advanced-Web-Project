import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/logo.png";
import UserMenu from "./auth/UserMenu";

export default function Header() {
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

      {/* Navbar Links */}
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
        <Link to="/tickets" className="gold-nav-link">
          Tickets
        </Link>
      </nav>

      {/* UserMenu Component wrapped to isolate from header global link styles */}
      <div className="header-usermenu-wrapper">
        <UserMenu />
      </div>
    </header>
  );
}
