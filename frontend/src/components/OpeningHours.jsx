import React from "react";

export default function OpeningHours() {
  const hours = [
    { day: "Monday – Friday", time: "12:00 – 00:00" },
    { day: "Saturday", time: "12:00 – 01:00" },
    { day: "Sunday", time: "12:00 – 01:00" },
  ];

  return (
    <section className="my-3">
      <div className="card bg-dark text-light border-secondary rounded-4 shadow">
        <div className="card-body p-3">
          <div className="text-center mb-2">
            <span className="text-warning small fw-bold text-uppercase">
              Visit Us
            </span>
            <h4 className="fw-bold mt-1 mb-1">Opening Hours</h4>
          </div>

          <ul className="list-group list-group-flush">
            {hours.map((item) => (
              <li
                key={item.day}
                className="list-group-item bg-transparent text-light border-secondary d-flex justify-content-between opening-hours-row py-2"
              >
                <span>{item.day}</span>
                <span className="text-warning fw-semibold">{item.time}</span>
              </li>
            ))}
          </ul>

          <p className="text-center text-secondary small mt-3 mb-0">
            Enjoy the show at RIO CINEMA
          </p>
        </div>
      </div>
    </section>
  );
}
