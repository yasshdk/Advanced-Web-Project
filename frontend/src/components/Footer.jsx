import React from "react";
import logo2 from "../assets/logo2.png";

export default function Footer() {
  return (
    <footer className="cinema-footer">
      <div className="container py-4">
        <div className="row g-4 text-start align-items-center">
          {/* Oulu Location */}
          <div className="col-md-3">
            <h5 className="text-warning mb-3">Cinema RIO Oulu</h5>
            <p className="mb-1">
              Address: Kauppurienkatu 45, 90100 Oulu, Finland
            </p>
            <p className="mb-1">Phone: +358 8 5542 3890</p>
            <p className="mb-1 text-white fw-bold">
              Auditoriums: 2 (Auditorium 1: 100 seats, Auditorium 2: 200 seats)
            </p>
          </div>

          {/* Tampere Location */}
          <div className="col-md-3">
            <h5 className="text-warning mb-3">Cinema RIO Tampere</h5>
            <p className="mb-1">
              Address: Hämeenkatu 27, 33100 Tampere, Finland
            </p>
            <p className="mb-1">Phone: +358 2 2641 7520</p>
            <p className="mb-1 text-white fw-bold">
              Auditoriums: 4 (Auditorium 1: 100 seats, Auditorium 2: 200 seats)
            </p>
          </div>

          {/* Quick Links */}
          <div className="col-md-3">
            <h5 className="text-warning mb-3">Quick Links</h5>
            <ul className="list-unstyled d-flex flex-column gap-1">
              <li>
                <a
                  href="#"
                  onClick={(e) => e.preventDefault()}
                  className="text-white text-decoration-none"
                >
                  About Us
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={(e) => e.preventDefault()}
                  className="text-white text-decoration-none"
                >
                  Gift Cards & Passes
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={(e) => e.preventDefault()}
                  className="text-white text-decoration-none"
                >
                  Private Screenings & Events
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={(e) => e.preventDefault()}
                  className="text-white text-decoration-none"
                >
                  Privacy Policy & Terms
                </a>
              </li>
            </ul>
          </div>

          {/* Logo and Social Media */}
          <div className="col-md-3 text-center text-md-end">
            <img
              src={logo2}
              alt="Family Owned Business"
              className="footer-badge-logo"
            />

            {/* Social Media Icons */}
            <div className="footer-social-icons mt-3">
              {/* Instagram */}
              <span className="social-icon" aria-label="Instagram">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle
                    cx="18"
                    cy="6"
                    r="1"
                    fill="currentColor"
                    stroke="none"
                  />
                </svg>
              </span>

              {/* Facebook */}
              <span className="social-icon" aria-label="Facebook">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M14 21v-8h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.4C17.4 1.2 16.2 1 15 1c-3.2 0-5 1.9-5 5.4V9H7v4h3v8h4z"
                    fill="currentColor"
                    stroke="none"
                  />
                </svg>
              </span>

              {/* X */}
              <span className="social-icon" aria-label="X">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 3l16 18M20 3L4 21" />
                </svg>
              </span>

              {/* TikTok */}
              <span className="social-icon" aria-label="TikTok">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M14 3v12.2a4 4 0 1 1-3-3.9V8.2a7.5 7.5 0 1 0 6 7.3V9.2c1.2 1 2.7 1.6 4.5 1.7V7.5c-3.1-.2-5.2-2-5.5-4.5H14z"
                    fill="currentColor"
                    stroke="none"
                  />
                </svg>
              </span>

              {/* YouTube */}
              <span className="social-icon" aria-label="YouTube">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="2" y="5" width="20" height="14" rx="4" />
                  <path d="M10 9l5 3-5 3z" fill="currentColor" stroke="none" />
                </svg>
              </span>
            </div>
          </div>
        </div>

        <hr className="border-secondary my-4" />

        {/* Copyright Notice */}
        <div className="text-center">
          <p className="mb-0">
            © {new Date().getFullYear()} Rio Cinema. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
