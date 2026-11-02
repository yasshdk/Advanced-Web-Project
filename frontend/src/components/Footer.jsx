import React from "react";

export default function Footer() {
  return (
    <footer className="cinema-footer">
      <div className="container py-4">
        <div className="row g-4 text-start">
          {/* Oulu Location */}
          <div className="col-md-4">
            <h5 className="text-warning mb-3">Rio Cinema Oulu</h5>
            <p className="mb-1">Pohjola Sali & Revontuli Studio</p>
            <p className="mb-1">Kirkkokatu 12, 90100 Oulu</p>
            <p className="mb-0">Phone: +358 8 555 0192</p>
          </div>

          {/* Tampere Location */}
          <div className="col-md-4">
            <h5 className="text-warning mb-3">Rio Cinema Tampere</h5>
            <p className="mb-1">Hervanta Arena & Koski Studio</p>
            <p className="mb-1">Hämeenkatu 45, 33200 Tampere</p>
            <p className="mb-0">Phone: +358 3 444 0183</p>
          </div>

          {/* Quick Links */}
          <div className="col-md-4">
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
