import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/logo.png";
import UserMenu from "./auth/UserMenu";

export default function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moviesOpen, setMoviesOpen] = useState(false);
  const headerRef = useRef(null);
  const [language, setLanguage] = useState("EN");
  const [languageOpen, setLanguageOpen] = useState(false);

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
    setLanguageOpen(false);
  };

  const translations = {
    EN: {
      movies: "Movies",
      onScreen: "On Screen",
      upcoming: "Upcoming",
      rio: "Rio",
      pricing: "Pricing",
      privateScreening: "Private screening",
    },
    FI: {
      movies: "Elokuvat",
      onScreen: "Nyt ohjelmistossa",
      upcoming: "Tulossa",
      rio: "Rio",
      pricing: "Hinnasto",
      privateScreening: "Yksityisnäytös",
    },
  };

  const t = translations[language];

  return (
    <header className="cinema-header" ref={headerRef}>
      <style>{`
  @media (max-width: 900px) {
    header.cinema-header {
      display: flex !important;
      flex-wrap: wrap !important;
      align-items: center !important;
    }

    header.cinema-header .header-usermenu-wrapper {
      order: 4 !important;
      flex: 0 0 100% !important;
      width: 100% !important;
      display: flex !important;
      justify-content: center !important;
      align-items: center !important;
      margin: 15px auto 0 !important;
      padding: 0 !important;
      position: relative !important;
      left: auto !important;
      right: auto !important;
      transform: none !important;
      text-align: center !important;
    }

    header.cinema-header .language-dropdown {
      margin: 0 !important;
    }
  }

  @media (max-width: 768px) {
    header.cinema-header .header-usermenu-wrapper {
      justify-content: center !important;
      margin: 12px auto 0 !important;
      gap: 18px !important;
    }
  }
`}</style>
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
            {t.movies} <span aria-hidden="true">▾</span>
          </button>

          <div
            className={`movies-dropdown ${moviesOpen ? "movies-dropdown-open" : ""}`}
          >
            <Link
              to="/movies/on-screen"
              className="movies-dropdown-link"
              onClick={closeMenus}
            >
              {t.onScreen}
            </Link>

            <Link
              to="/movies/upcoming"
              className="movies-dropdown-link"
              onClick={closeMenus}
            >
              {t.upcoming}
            </Link>
          </div>
        </div>

        <Link to="/rio" className="gold-nav-link" onClick={closeMenus}>
          {t.rio}
        </Link>

        <Link to="/pricing" className="gold-nav-link" onClick={closeMenus}>
          {t.pricing}
        </Link>

        <Link to="/tickets" className="gold-nav-link" onClick={closeMenus}>
          {t.privateScreening}
        </Link>
      </nav>

      <div className="header-usermenu-wrapper d-flex align-items-center gap-2">
        <div className="language-dropdown">
          <button
            type="button"
            className="header-language-button"
            aria-expanded={languageOpen}
            onClick={() => setLanguageOpen((open) => !open)}
          >
            <span>{language}</span>
            <span>▾</span>
          </button>

          {languageOpen && (
            <div className="header-language-menu">
              <button
                type="button"
                onClick={() => {
                  setLanguage("EN");
                  setLanguageOpen(false);
                }}
              >
                EN
              </button>

              <button
                type="button"
                onClick={() => {
                  setLanguage("FI");
                  setLanguageOpen(false);
                }}
              >
                FI
              </button>
            </div>
          )}
        </div>

        <UserMenu />
      </div>
    </header>
  );
}
