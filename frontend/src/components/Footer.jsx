import React from "react";
import logo2 from "../assets/logo2.png"; // Import logo2.png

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

          {/* Far Right Badge Logo */}
          <div className="col-md-3 text-center text-md-end">
            <img
              src={logo2}
              alt="Family Owned Business"
              className="footer-badge-logo"
            />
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
