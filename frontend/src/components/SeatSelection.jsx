import React, { useState, useEffect } from "react";
// Adjust the relative import path based on where SeatSelection.jsx is located in src/components/
import { fetchBookedSeats } from "../../services/api";

/**
 * CinemaSeatIcon
 * Renders an inline SVG cinema armchair facing UPWARD toward the SCREEN
 */
function CinemaSeatIcon({
  label,
  colorHex,
  textColorHex = "#ffffff",
  isSelected = false,
}) {
  return (
    <div
      className={`d-flex flex-column align-items-center justify-content-center position-relative cinema-seat-wrapper ${
        isSelected ? "is-selected" : ""
      }`}
    >
      <svg
        viewBox="0 0 40 40"
        width="40"
        height="40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect
          x="7"
          y="6"
          width="26"
          height="11"
          rx="3"
          fill={colorHex}
          stroke={isSelected ? "#ffffff" : "rgba(0,0,0,0.4)"}
          strokeWidth={isSelected ? "2" : "1"}
        />
        <rect
          x="3"
          y="8"
          width="5"
          height="16"
          rx="2.5"
          fill={colorHex}
          stroke="rgba(0,0,0,0.4)"
          strokeWidth="1"
        />
        <rect
          x="32"
          y="8"
          width="5"
          height="16"
          rx="2.5"
          fill={colorHex}
          stroke="rgba(0,0,0,0.4)"
          strokeWidth="1"
        />
        <rect
          x="7"
          y="16"
          width="26"
          height="20"
          rx="5"
          fill={colorHex}
          stroke={isSelected ? "#ffffff" : "rgba(0,0,0,0.35)"}
          strokeWidth={isSelected ? "2" : "1"}
        />
      </svg>

      <span className="cinema-seat-label-text" style={{ color: textColorHex }}>
        {label}
      </span>
    </div>
  );
}

function formatShowtimeDateTime(showDate, startTime) {
  if (!showDate) return "";

  const datePart = String(showDate).slice(0, 10);
  const [year, month, day] = datePart.split("-").map(Number);
  const localDate = new Date(year, month - 1, day);

  const formattedDate = isNaN(localDate.getTime())
    ? datePart
    : localDate.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });

  const formattedTime = startTime ? String(startTime).slice(0, 5) : "";

  return formattedTime ? `${formattedDate} at ${formattedTime}` : formattedDate;
}

export default function SeatSelection({ showtime, onBack, onSelectSeat }) {
  if (!showtime) return null;

  const [bookedSeats, setBookedSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [validationError, setValidationError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const capacity = showtime.capacity || 100;
  const seatsPerRow = 10;
  const totalRows = Math.ceil(capacity / seatsPerRow);

  useEffect(() => {
    async function loadBookings() {
      try {
        const data = await fetchBookedSeats(showtime.id);
        setBookedSeats(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to load booked seats", err);
      } finally {
        setLoading(false);
      }
    }
    loadBookings();
  }, [showtime.id]);

  const getRowSeats = (rowIdx) => {
    if (rowIdx === -1) {
      return Array.from({ length: 10 }, (_, i) => i + 1);
    }
    const rowSeats = [];
    for (let sIndex = 0; sIndex < seatsPerRow; sIndex++) {
      let seatNum = rowIdx * seatsPerRow + (sIndex + 1) + 10;
      if (seatNum >= 13) seatNum += 1;
      if (seatNum <= capacity + 11) rowSeats.push(seatNum);
    }
    return rowSeats;
  };

  const hasOrphanSeatViolation = (candidateSelectedSeats) => {
    const totalTheaterSeats = capacity + 10;
    const totalOccupied =
      bookedSeats.length + 1 + candidateSelectedSeats.length;
    const occupancyRatio = totalOccupied / totalTheaterSeats;

    if (occupancyRatio >= 0.85) {
      return false;
    }

    const allRowIndices = [
      -1,
      ...Array.from({ length: totalRows }, (_, i) => i),
    ];

    for (const rIdx of allRowIndices) {
      const rowSeats = getRowSeats(rIdx);
      if (!rowSeats.some((s) => candidateSelectedSeats.includes(s))) continue;

      const occupancyMap = rowSeats.map(
        (seatNum) =>
          bookedSeats.includes(seatNum) ||
          seatNum === 11 ||
          candidateSelectedSeats.includes(seatNum),
      );

      let emptyStreak = 0;
      for (let i = 0; i < occupancyMap.length; i++) {
        if (!occupancyMap[i]) {
          emptyStreak++;
        } else {
          if (emptyStreak === 1) {
            return true;
          }
          emptyStreak = 0;
        }
      }
      if (emptyStreak === 1) {
        return true;
      }
    }

    return false;
  };

  const handleSeatClick = (seatNumber, isBooked) => {
    if (isBooked || seatNumber === 11) return;

    setValidationError("");
    setSuccessMessage("");

    if (selectedSeats.includes(seatNumber)) {
      setSelectedSeats(selectedSeats.filter((s) => s !== seatNumber));
    } else {
      if (selectedSeats.length >= 6) {
        setValidationError(
          "You can select a maximum of 6 seats per transaction.",
        );
        return;
      }
      setSelectedSeats([...selectedSeats, seatNumber]);
    }
  };

  const confirmBooking = async () => {
    if (selectedSeats.length === 0) return;

    // 1. Enforce local orphan seat validation
    if (hasOrphanSeatViolation(selectedSeats)) {
      setValidationError(
        "Please do not leave a single empty seat between your selection and another seat or the aisle.",
      );
      return;
    }

    setValidationError("");
    setSuccessMessage("");

    try {
      // 2. Fetch live database booked seats to prevent race conditions / double booking
      const latestBookedSeats = await fetchBookedSeats(showtime.id);
      const numericBooked = latestBookedSeats.map(Number);

      const alreadyTaken = selectedSeats.filter(
        (seat) => Number(seat) !== 11 && numericBooked.includes(Number(seat)),
      );

      if (alreadyTaken.length > 0) {
        setValidationError(
          `Seat(s) ${alreadyTaken.join(", ")} were just booked by someone else. Please select different seats.`,
        );
        setBookedSeats(latestBookedSeats);
        return;
      }

      // 3. Validation passed! Hand selected seats up to the parent checkout flow
      if (onSelectSeat) {
        onSelectSeat(selectedSeats);
      }
    } catch (err) {
      setValidationError(
        err.message || "Failed to verify seat availability. Please try again.",
      );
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

      <p className="text-white fw-bold mb-4">
        📅 {formatShowtimeDateTime(showtime.show_date, showtime.start_time)}
        <span className="ms-3 badge bg-secondary">
          Selected: {selectedSeats.length} / 6
        </span>
      </p>

      {validationError && (
        <div className="alert alert-warning py-2 small fw-bold text-center mb-4">
          ⚠️ {validationError}
        </div>
      )}

      {successMessage && (
        <div className="alert alert-success py-2 small fw-bold text-center mb-4">
          ✅ {successMessage}
        </div>
      )}

      <div className="text-center mb-5">
        <div className="mx-auto py-1 text-dark fw-bold rounded shadow-sm screen-banner-box">
          SCREEN
        </div>
      </div>

      {loading ? (
        <p className="text-center text-muted">Loading auditorium layout...</p>
      ) : (
        <div className="d-flex flex-column align-items-center overflow-auto pb-2">
          {/* Handicap Accessible Row */}
          <div className="w-100 mb-4 pb-3 border-bottom border-secondary">
            <div className="text-warning small fw-bold mb-2 text-center">
              ♿ Handicap Accessible Section (Top Row - Seats 1 to 10)
            </div>
            <div className="d-flex justify-content-center align-items-center">
              <span className="text-white fw-bold text-end row-label-num me-2">
                H
              </span>
              <div className="d-flex">
                {Array.from({ length: 10 }).map((_, hIndex) => {
                  const handicapSeatNum = hIndex + 1;
                  const isBooked = bookedSeats.includes(handicapSeatNum);
                  const isSelected = selectedSeats.includes(handicapSeatNum);

                  let seatColor = "#0dcaf0";
                  let textColor = "#000000";
                  if (isBooked) {
                    seatColor = "#dc3545";
                    textColor = "#ffffff";
                  } else if (isSelected) {
                    seatColor = "#ffc107";
                    textColor = "#000000";
                  }

                  return (
                    <button
                      key={`handicap-${handicapSeatNum}`}
                      disabled={isBooked}
                      onClick={() => handleSeatClick(handicapSeatNum, isBooked)}
                      className="btn seat-action-btn"
                      style={{ cursor: isBooked ? "not-allowed" : "pointer" }}
                      title={getSeatLabel(handicapSeatNum)}
                    >
                      <CinemaSeatIcon
                        label={handicapSeatNum}
                        colorHex={seatColor}
                        textColorHex={textColor}
                        isSelected={isSelected}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Regular Rows */}
          {Array.from({ length: totalRows }).map((_, rIndex) => {
            const displayRowNum = rIndex + 1 >= 13 ? rIndex + 2 : rIndex + 1;

            return (
              <div
                key={`row-${displayRowNum}`}
                className="d-flex align-items-center mb-2"
              >
                <span className="text-white fw-bold text-end row-label-num me-2">
                  {displayRowNum}
                </span>

                <div className="d-flex">
                  {Array.from({ length: seatsPerRow }).map((_, sIndex) => {
                    const seatIndex = sIndex + 1;
                    let currentSeatNum = rIndex * seatsPerRow + seatIndex + 10;
                    if (currentSeatNum >= 13) currentSeatNum += 1;
                    if (currentSeatNum > capacity + 10 + 1) return null;

                    const isReservedSeat = currentSeatNum === 11;
                    const isBooked = bookedSeats.includes(currentSeatNum);
                    const isSelected = selectedSeats.includes(currentSeatNum);

                    let seatColor = "#198754";
                    let textColor = "#ffffff";
                    if (isReservedSeat) {
                      seatColor = "#6c757d";
                      textColor = "#ffffff";
                    } else if (isBooked) {
                      seatColor = "#dc3545";
                      textColor = "#ffffff";
                    } else if (isSelected) {
                      seatColor = "#ffc107";
                      textColor = "#000000";
                    }

                    return (
                      <button
                        key={`seat-${currentSeatNum}`}
                        disabled={isBooked || isReservedSeat}
                        onClick={() =>
                          handleSeatClick(currentSeatNum, isBooked)
                        }
                        className="btn seat-action-btn"
                        style={{
                          cursor:
                            isBooked || isReservedSeat
                              ? "not-allowed"
                              : "pointer",
                        }}
                        title={getSeatLabel(currentSeatNum)}
                      >
                        <CinemaSeatIcon
                          label={isReservedSeat ? "RES" : currentSeatNum}
                          colorHex={seatColor}
                          textColorHex={textColor}
                          isSelected={isSelected}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="w-100 d-flex justify-content-between align-items-center mt-4 px-2">
            <span className="badge bg-success border border-light px-3 py-2 fw-bold">
              🚪 EXIT
            </span>
            <span className="badge bg-success border border-light px-3 py-2 fw-bold">
              EXIT 🚪
            </span>
          </div>
        </div>
      )}

      <div className="d-flex flex-wrap justify-content-between align-items-center mt-4 pt-3 border-top border-secondary">
        <div className="d-flex flex-wrap gap-3 small text-light align-items-center">
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#198754" /> Available
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#6c757d" /> Reserved (#11)
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#dc3545" /> Booked
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#ffc107" /> Selected (
            {selectedSeats.length}/6)
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="♿" colorHex="#0dcaf0" textColorHex="#000" />{" "}
            Handicap (1-10)
          </span>
        </div>

        <div>
          {selectedSeats.length > 0 && (
            <button
              className="btn btn-warning fw-bold px-4"
              onClick={confirmBooking}
            >
              Confirm & Proceed ({selectedSeats.length} Seat
              {selectedSeats.length > 1 ? "s" : ""})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
