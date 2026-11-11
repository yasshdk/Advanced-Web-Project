import React, { useState, useEffect } from "react";
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function SeatSelection({ showtime, onBack, onSelectSeat }) {
  if (!showtime) return null;

  const [bookedSeats, setBookedSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]); // Changed from single selectedSeat to array
  const [loading, setLoading] = useState(true);

  const capacity = showtime.capacity || 100;
  const seatsPerRow = 10;
  const totalRows = Math.ceil(capacity / seatsPerRow);

  useEffect(() => {
    async function fetchBookings() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/bookings/showtime/${showtime.id}`,
        );
        const data = await response.json();
        setBookedSeats(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to load booked seats", err);
      } finally {
        setLoading(false);
      }
    }
    fetchBookings();
  }, [showtime.id]);

  const handleSeatClick = (seatNumber, isBooked) => {
    if (isBooked) return;

    if (selectedSeats.includes(seatNumber)) {
      // Deselect seat if already clicked
      setSelectedSeats(selectedSeats.filter((s) => s !== seatNumber));
    } else {
      // Restrict up to a maximum of 6 seats
      if (selectedSeats.length >= 6) {
        alert("You can select a maximum of 6 seats per transaction.");
        return;
      }
      // Add seat to selection array
      setSelectedSeats([...selectedSeats, seatNumber]);
    }
  };

  const confirmBooking = () => {
    if (selectedSeats.length === 0) return;
    if (onSelectSeat) {
      // Pass the array of selected seats upwards
      onSelectSeat(selectedSeats);
    }
  };

  const getSeatLabel = (seatNum) => {
    if (seatNum <= 10) return `Handicap Seat ♿${seatNum}`;
    if (seatNum === 11) return "Reserved Staff Seat (#11)";
    return `Seat ${seatNum}`;
  };

  return (
    <div className="p-4 rounded shadow border border-danger my-4 text-light animate-fade-in seat-selection-container">
      <div className="d-flex justify-content-between align-items-center mb-3 border-bottom border-danger pb-2">
        <h4 className="m-0">
          🎟️ Seat Reservation (Up to 6):{" "}
          <span className="text-warning">{showtime.auditorium_name}</span>
        </h4>
        <button className="btn btn-outline-light btn-sm" onClick={onBack}>
          ✕ Close
        </button>
      </div>

      <p className="small text-muted mb-4">
        Showing for <strong>{showtime.show_date}</strong> at{" "}
        <strong>
          {showtime.start_time ? showtime.start_time.slice(0, 5) : ""}
        </strong>
        <span className="ms-3 badge bg-secondary">
          Selected: {selectedSeats.length} / 6
        </span>
      </p>

      <div className="text-center mb-5">
        <div className="mx-auto py-1 text-dark fw-bold rounded shadow-sm screen-banner-box">
          SCREEN
        </div>
      </div>

      {loading ? (
        <p className="text-center text-muted">Loading auditorium layout...</p>
      ) : (
        <div className="d-flex flex-column align-items-center overflow-auto pb-3">
          <div className="w-100 mb-4 pb-3 border-bottom border-secondary">
            <div className="text-warning small fw-bold mb-2 text-center">
              ♿ Handicap Accessible Section (Top Row - Seats 1 to 10)
            </div>
            <div className="d-flex justify-content-center align-items-center gap-2">
              <span className="text-warning small fw-bold seat-row-label">
                H
              </span>
              <div className="d-flex gap-2">
                {Array.from({ length: 10 }).map((_, hIndex) => {
                  const handicapSeatNum = hIndex + 1;
                  const isBooked = bookedSeats.includes(handicapSeatNum);
                  const isSelected = selectedSeats.includes(handicapSeatNum);

                  let bgClass = "bg-info text-dark";
                  if (isBooked) bgClass = "bg-danger text-light";
                  if (isSelected) bgClass = "bg-warning text-dark";

                  return (
                    <button
                      key={`handicap-${handicapSeatNum}`}
                      disabled={isBooked}
                      onClick={() => handleSeatClick(handicapSeatNum, isBooked)}
                      className={`btn btn-sm p-1 rounded fw-bold text-center seat-btn ${bgClass}`}
                      style={{
                        border: isSelected ? "2px solid #fff" : "none",
                        cursor: isBooked ? "not-allowed" : "pointer",
                      }}
                      title={getSeatLabel(handicapSeatNum)}
                    >
                      {handicapSeatNum}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {Array.from({ length: totalRows }).map((_, rIndex) => {
            const rowIndex = rIndex + 1;
            if (rowIndex === 13) return null;

            return (
              <div
                key={`row-${rowIndex}`}
                className="d-flex align-items-center mb-2 gap-2"
              >
                <span className="text-muted small fw-bold seat-row-label">
                  {rowIndex}
                </span>

                <div className="d-flex gap-2">
                  {Array.from({ length: seatsPerRow }).map((_, sIndex) => {
                    const seatIndex = sIndex + 1;
                    let currentSeatNum =
                      (rowIndex - 1) * seatsPerRow + seatIndex + 10;

                    if (currentSeatNum >= 13) {
                      currentSeatNum += 1;
                    }

                    if (currentSeatNum > capacity + 10 + 1) return null;

                    const isReservedSeat = currentSeatNum === 11;
                    const isBooked = bookedSeats.includes(currentSeatNum);
                    const isSelected = selectedSeats.includes(currentSeatNum);

                    let bgClass = "bg-success text-light";
                    if (isReservedSeat) bgClass = "bg-secondary text-white";
                    else if (isBooked) bgClass = "bg-danger text-light";
                    if (isSelected) bgClass = "bg-warning text-dark";

                    return (
                      <button
                        key={`seat-${currentSeatNum}`}
                        disabled={isBooked || isReservedSeat}
                        onClick={() =>
                          handleSeatClick(currentSeatNum, isBooked)
                        }
                        className={`btn btn-sm p-1 rounded fw-bold text-center seat-btn ${bgClass}`}
                        style={{
                          border: isSelected ? "2px solid #fff" : "none",
                          cursor:
                            isBooked || isReservedSeat
                              ? "not-allowed"
                              : "pointer",
                        }}
                        title={getSeatLabel(currentSeatNum)}
                      >
                        {isReservedSeat ? "RES" : currentSeatNum}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="d-flex flex-wrap justify-content-between align-items-center mt-4 pt-3 border-top border-secondary">
        <div className="d-flex flex-wrap gap-3 small text-muted align-items-center">
          <span>
            <span className="badge bg-success p-1 me-1"> </span> Available
          </span>
          <span>
            <span className="badge bg-secondary p-1 me-1"> </span> Reserved
            (#11)
          </span>
          <span>
            <span className="badge bg-danger p-1 me-1"> </span> Booked
          </span>
          <span>
            <span className="badge bg-warning p-1 me-1 text-dark"> </span>{" "}
            Selected ({selectedSeats.length}/6)
          </span>
          <span>
            <span className="badge bg-info p-1 me-1 text-dark">♿</span>{" "}
            Handicap (1-10)
          </span>
        </div>

        <div>
          {selectedSeats.length > 0 && (
            <button
              className="btn btn-warning fw-bold px-4"
              onClick={confirmBooking}
            >
              Confirm & Book ({selectedSeats.length} Seat
              {selectedSeats.length > 1 ? "s" : ""})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
