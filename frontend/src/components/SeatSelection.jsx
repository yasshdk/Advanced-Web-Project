// src/components/SeatSelection.jsx
import React, { useState, useEffect } from "react";
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function SeatSelection({ showtime, onBack }) {
  if (!showtime) return null;

  const [bookedSeats, setBookedSeats] = useState([]);
  const [selectedSeat, setSelectedSeat] = useState(null);
  const [loading, setLoading] = useState(true);
  const [successMessage, setSuccessMessage] = useState("");

  // Determine total rows based on capacity (100 capacity = 10 rows, 200 capacity = 20 rows)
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
        setBookedSeats(data);
      } catch (err) {
        console.error("Failed to load booked seats", err);
      } finally {
        setLoading(false);
      }
    }
    fetchBookings();
  }, [showtime.id]);

  // Handle seat click & instant purchase simulation
  const handleSeatClick = async (seatNumber, isBooked) => {
    if (isBooked) return;

    // Toggle selection if clicking the same seat
    if (selectedSeat === seatNumber) {
      setSelectedSeat(null);
      return;
    }

    setSelectedSeat(seatNumber);
  };

  const confirmBooking = async () => {
    if (!selectedSeat) return;

    try {
      const response = await fetch(`${API_BASE_URL}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          showtimeId: showtime.id,
          seatNumber: selectedSeat,
          customeremail: "user@riocinema.fi",
        }),
      });

      const data = await response.json();
      if (response.ok) {
        setBookedSeats([...bookedSeats, selectedSeat]);
        setSuccessMessage(`Successfully booked seat #${selectedSeat}! 🎉`);
        setSelectedSeat(null);
      } else {
        alert(data.error || "Booking failed.");
      }
    } catch (err) {
      console.error("Booking error:", err);
    }
  };

  return (
    <div
      className="p-4 rounded shadow border border-danger my-4 text-light animate-fade-in"
      style={{
        background: "linear-gradient(135deg, #2a0000 0%, #0d0000 100%)",
        boxShadow: "0 8px 25px rgba(139, 0, 0, 0.4)",
      }}
    >
      <div className="d-flex justify-content-between align-items-center mb-3 border-bottom border-danger pb-2">
        <h4 className="m-0">
          🎟️ Seat Reservation:{" "}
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
      </p>

      {successMessage && (
        <div className="alert alert-success py-2" role="alert">
          {successMessage}
        </div>
      )}

      {/* Screen (Valkokangas removed) */}
      <div className="text-center mb-5">
        <div
          className="mx-auto py-1 text-dark fw-bold rounded shadow-sm"
          style={{
            width: "70%",
            backgroundColor: "#d1d5db",
            letterSpacing: "3px",
            fontSize: "0.85rem",
            boxShadow: "0 0 15px rgba(255,255,255,0.3)",
          }}
        >
          SCREEN
        </div>
      </div>

      {loading ? (
        <p className="text-center text-muted">Loading auditorium layout...</p>
      ) : (
        <div className="d-flex flex-column align-items-center overflow-auto pb-3">
          {/* TOP HANDICAP ROW (10 Independent Seats: H-1 to H-10) */}
          <div className="w-100 mb-4 pb-3 border-bottom border-secondary">
            <div className="text-warning small fw-bold mb-2 text-center">
              ♿ Handicap Accessible Section (Top Row - 10 Seats)
            </div>
            <div className="d-flex justify-content-center align-items-center gap-2">
              <span
                className="text-warning small fw-bold"
                style={{ width: "25px", textAlign: "right" }}
              >
                H
              </span>
              <div className="d-flex gap-2">
                {Array.from({ length: 10 }).map((_, hIndex) => {
                  const seatNum = hIndex + 1;
                  const seatId = `H-${seatNum}`;
                  const isBooked = bookedSeats.includes(seatId);
                  const isSelected = selectedSeat === seatId;

                  let bgClass = "bg-info text-dark"; // Handicap cyan
                  if (isBooked) bgClass = "bg-danger";
                  if (isSelected) bgClass = "bg-warning text-dark";

                  return (
                    <button
                      key={`handicap-seat-${seatNum}`}
                      disabled={isBooked}
                      onClick={() => handleSeatClick(seatId, isBooked)}
                      className={`btn btn-sm p-1 rounded fw-bold text-center ${bgClass}`}
                      style={{
                        width: "36px",
                        height: "32px",
                        fontSize: "0.75rem",
                        border: isSelected ? "2px solid #fff" : "none",
                        cursor: isBooked ? "not-allowed" : "pointer",
                      }}
                      title={`Handicap Seat H-${seatNum} (♿)`}
                    >
                      ♿{seatNum}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* REGULAR AUDITORIUM SEATS */}
          {Array.from({ length: totalRows }).map((_, rIndex) => {
            const rowIndex = rIndex + 1;

            // SKIP ROW 13 COMPLETELY
            if (rowIndex === 13) return null;

            return (
              <div
                key={`row-${rowIndex}`}
                className="d-flex align-items-center mb-2 gap-2"
              >
                <span
                  className="text-muted small fw-bold"
                  style={{ width: "25px", textAlign: "right" }}
                >
                  {rowIndex}
                </span>

                <div className="d-flex gap-2">
                  {Array.from({ length: seatsPerRow }).map((_, sIndex) => {
                    const seatIndex = sIndex + 1;
                    let currentSeatNum =
                      (rowIndex - 1) * seatsPerRow + seatIndex;

                    // SKIP NUMBER 13: Shift numbers after 12 up by 1
                    // to keep the row shape full while bypassing #13
                    if (currentSeatNum >= 13) {
                      currentSeatNum += 1;
                    }

                    if (currentSeatNum > capacity + 1) return null;

                    const isReservedSeat = currentSeatNum === 1;
                    const isBooked = bookedSeats.includes(currentSeatNum);
                    const isSelected = selectedSeat === currentSeatNum;

                    let bgClass = "bg-success";
                    if (isReservedSeat) bgClass = "bg-secondary text-white";
                    else if (isBooked) bgClass = "bg-danger";
                    if (isSelected) bgClass = "bg-warning text-dark";

                    return (
                      <button
                        key={`seat-${currentSeatNum}`}
                        disabled={isBooked}
                        onClick={() =>
                          handleSeatClick(currentSeatNum, isBooked)
                        }
                        className={`btn btn-sm p-1 rounded fw-bold text-center ${bgClass}`}
                        style={{
                          width: "32px",
                          height: "32px",
                          fontSize: "0.75rem",
                          border: isSelected ? "2px solid #fff" : "none",
                          cursor: isBooked ? "not-allowed" : "pointer",
                        }}
                        title={
                          isReservedSeat
                            ? "Reserved Staff Seat (#1)"
                            : `Row ${rowIndex}, Seat ${currentSeatNum}`
                        }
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

      {/* Legend & Action Footer */}
      <div className="d-flex flex-wrap justify-content-between align-items-center mt-4 pt-3 border-top border-secondary">
        <div className="d-flex gap-3 small text-muted align-items-center">
          <span>
            <span className="badge bg-success p-1 me-1"> </span> Available
          </span>
          <span>
            <span className="badge bg-secondary p-1 me-1"> </span> Reserved (#1)
          </span>
          <span>
            <span className="badge bg-danger p-1 me-1"> </span> Booked
          </span>
          <span>
            <span className="badge bg-warning p-1 me-1 text-dark"> </span>{" "}
            Selected
          </span>
          <span>
            <span className="badge bg-info p-1 me-1 text-dark">♿</span>{" "}
            Handicap (H1-H10)
          </span>
        </div>

        <div>
          {selectedSeat && (
            <button
              className="btn btn-warning fw-bold px-4"
              onClick={confirmBooking}
            >
              Confirm & Buy Seat #{selectedSeat}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
