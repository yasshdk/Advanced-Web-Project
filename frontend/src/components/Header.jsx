import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/logo.png";
import UserMenu from "./auth/UserMenu";

export default function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moviesOpen, setMoviesOpen] = useState(false);
  const headerRef = useRef(null);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setMobileMenuOpen(false);
        setMoviesOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        setMoviesOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const closeMenus = () => {
    setMobileMenuOpen(false);
    setMoviesOpen(false);
  };

  return (
    <header className="cinema-header" ref={headerRef}>
      <Link
        to="/"
        className="header-brand d-flex align-items-center gap-2 text-decoration-none"
        onClick={closeMenus}
      >
        <img src={logo} alt="Rio Cinema Logo" className="header-logo-image" />
        <span className="cinema-logo">RIO CINEMA THEATERS</span>
      </Link>

      <button
        type="button"
        className="mobile-menu-toggle"
        aria-label={
          mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
        }
        aria-expanded={mobileMenuOpen}
        aria-controls="cinema-navigation"
        onClick={() => setMobileMenuOpen((open) => !open)}
      >
        <span />
        <span />
        <span />
      </button>

      <nav
        id="cinema-navigation"
        className={`cinema-navigation ${mobileMenuOpen ? "mobile-menu-open" : ""}`}
      >
        <div className="movies-menu">
          <button
            type="button"
            className="gold-nav-link movies-menu-toggle"
            aria-expanded={moviesOpen}
            onClick={() => setMoviesOpen((open) => !open)}
          >
            Movies <span aria-hidden="true">▾</span>
          </button>

          <div
            className={`movies-dropdown ${moviesOpen ? "movies-dropdown-open" : ""}`}
          >
            <Link
              to="/movies/on-screen"
              className="movies-dropdown-link"
              onClick={closeMenus}
            >
              On Screen
            </Link>
            <Link
              to="/movies/upcoming"
              className="movies-dropdown-link"
              onClick={closeMenus}
            >
              Upcoming
            </Link>
          </div>
        </div>

        <Link to="/rio" className="gold-nav-link" onClick={closeMenus}>
          Rio
        </Link>

        <Link to="/pricing" className="gold-nav-link" onClick={closeMenus}>
          Pricing
        </Link>

        <Link to="/tickets" className="gold-nav-link" onClick={closeMenus}>
          Private screening
        </Link>
      </nav>

      <div className="header-usermenu-wrapper">
        <UserMenu />
      </div>
    </header>
  );
}
