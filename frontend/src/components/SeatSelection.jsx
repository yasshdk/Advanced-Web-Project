import React, { useState, useEffect } from "react";
// Adjust the relative import path based on where SeatSelection.jsx is located in src/components/
import { fetchBookedSeats, holdSeats, releaseSeats } from "../../services/api";

/**
 * CinemaSeatIcon
 * Renders an inline SVG cinema armchair facing UPWARD toward the SCREEN
 */
function CinemaSeatIcon({
  label,
  colorHex,
  textColorHex = "#ffffff",
  isSelected = false,
  isUserOwned = false,
  isConfirmed = false,
}) {
  return (
    <div
      className={`d-flex flex-column align-items-center justify-content-center position-relative cinema-seat-wrapper ${
        isSelected ? "is-selected" : ""
      } ${isUserOwned ? "user-owned-seat" : ""}`}
    >
      <svg
        viewBox="0 0 40 40"
        width="40"
        height="40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Seat Backrest */}
        <rect
          x="7"
          y="6"
          width="26"
          height="11"
          rx="3"
          fill={colorHex}
          stroke={isSelected || isUserOwned ? "#ffffff" : "rgba(0,0,0,0.4)"}
          strokeWidth={isSelected || isUserOwned ? "2" : "1"}
        />
        {/* Left Armrest */}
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
        {/* Right Armrest */}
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
        {/* Seat Cushion */}
        <rect
          x="7"
          y="16"
          width="26"
          height="20"
          rx="5"
          fill={colorHex}
          stroke={isSelected || isUserOwned ? "#ffffff" : "rgba(0,0,0,0.35)"}
          strokeWidth={isSelected || isUserOwned ? "2" : "1"}
        />

        {/* If confirmed/sold, render the bold white X across the seat */}
        {isConfirmed && (
          <>
            <line
              x1="10"
              y1="10"
              x2="30"
              y2="32"
              stroke="#ffffff"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="30"
              y1="10"
              x2="10"
              y2="32"
              stroke="#ffffff"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>

      {/* Show label (like seat number or YOU) underneath if not a confirmed X, 
          OR show a small badge if it's both your seat and confirmed */}
      {!isConfirmed || isUserOwned ? (
        <span
          className="cinema-seat-label-text"
          style={{ color: textColorHex }}
        >
          {label}
        </span>
      ) : null}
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

export default function SeatSelection({
  showtime,
  onBack,
  onSelectSeat,
  currentUserEmail,
  isCashier = false,
}) {
  const [confirmedSeats, setConfirmedSeats] = useState([]);
  const [reservedSeats, setReservedSeats] = useState([]);
  const [userOwnedSeats, setUserOwnedSeats] = useState([]);
  const [temporaryHeldSeats, setTemporaryHeldSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [validationError, setValidationError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [activePopupSeat, setActivePopupSeat] = useState(null);
  const [seatHoldDuration, setSeatHoldDuration] = useState(3);

  const capacity = showtime.capacity || 100;
  const seatsPerRow = 10;
  const totalRows = Math.ceil(capacity / seatsPerRow);

  useEffect(() => {
    console.log("Current Logged-in User Email:", currentUserEmail);
    if (!showtime?.id) return;

    async function loadBookings() {
      try {
        const response = await fetchBookedSeats(showtime.id);

        console.log("Bookings fetched from API:", response);

        // Read the new backend response format.
        const data = response?.bookings || [];

        // Read the configured duration from business_rules.
        if (
          Number.isInteger(Number(response?.seatHoldDuration)) &&
          Number(response.seatHoldDuration) >= 1
        ) {
          setSeatHoldDuration(Number(response.seatHoldDuration));
        }

        const confirmed = [];
        const reserved = [];
        const mine = [];
        const temporaryHolds = [];

        const normalizedUserEmail = currentUserEmail
          ? String(currentUserEmail).trim().toLowerCase()
          : "";

        data.forEach((item) => {
          if (!item) return;

          const seatNum = Number(item.seat_number || item.seatNumber);
          if (isNaN(seatNum)) return;

          const status = String(item.status || "").toLowerCase();

          const email = String(item.customer_email || item.customerEmail || "")
            .trim()
            .toLowerCase();

          // Prefer the backend's is_mine value because it also supports guest sessions.
          const isMine =
            item.is_mine === true ||
            (item.is_mine == null &&
              normalizedUserEmail &&
              email === normalizedUserEmail);

          const isTemporaryHold =
            isMine &&
            status === "reserved" &&
            item.reservation_group_id == null &&
            !item.payment_id;

          if (isTemporaryHold) {
            temporaryHolds.push(seatNum);
          } else if (isMine) {
            mine.push(seatNum);
          }

          if (
            seatNum === 11 ||
            status === "confirmed" ||
            status === "booked" ||
            status === "paid" ||
            !item.status
          ) {
            confirmed.push(seatNum);
          } else if (status === "reserved") {
            reserved.push(seatNum);
          } else {
            reserved.push(seatNum);
          }
        });

        setConfirmedSeats(confirmed);
        setReservedSeats(reserved);
        setUserOwnedSeats(mine);
        setTemporaryHeldSeats(temporaryHolds);
        setSelectedSeats(temporaryHolds);
      } catch (err) {
        console.error("Failed to load booked seats", err);
      } finally {
        setLoading(false);
      }
    }
    loadBookings();
  }, [showtime?.id, currentUserEmail]);

  if (!showtime) return null;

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

  const isSeatTaken = (seatNum) => {
    return (
      confirmedSeats.includes(seatNum) ||
      reservedSeats.includes(seatNum) ||
      userOwnedSeats.includes(seatNum)
    );
  };

  const hasOrphanSeatViolation = (candidateSelectedSeats, rowsToCheck = []) => {
    const totalTheaterSeats = capacity + 10;
    const allTakenCount =
      confirmedSeats.length + reservedSeats.length + userOwnedSeats.length;
    const totalOccupied = allTakenCount + candidateSelectedSeats.length;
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
      if (
        !rowSeats.some((s) => candidateSelectedSeats.includes(s)) &&
        !rowsToCheck.includes(rIdx)
      )
        continue;

      const occupancyMap = rowSeats.map(
        (seatNum) =>
          isSeatTaken(seatNum) ||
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

  const handleSeatClick = async (seatNumber, isDisabled) => {
    if (isDisabled || seatNumber === 11) return;

    setValidationError("");
    setSuccessMessage("");

    const isAlreadySelected = selectedSeats.includes(seatNumber);

    try {
      // Clicking your own temporary hold releases it
      if (isAlreadySelected) {
        const updatedSelectedSeats = selectedSeats.filter(
          (seat) => seat !== seatNumber,
        );
        const affectedRowIndex = [
          -1,
          ...Array.from({ length: totalRows }, (_, i) => i),
        ].find((rIdx) => getRowSeats(rIdx).includes(seatNumber));

        if (
          !isCashier &&
          hasOrphanSeatViolation(updatedSelectedSeats, [affectedRowIndex])
        ) {
          setValidationError(
            "Please do not leave a single empty seat between your selection and another seat or the aisle.",
          );
          return;
        }

        if (temporaryHeldSeats.includes(seatNumber)) {
          await releaseSeats(showtime.id, [seatNumber]);

          setTemporaryHeldSeats((previous) =>
            previous.filter((seat) => seat !== seatNumber),
          );
        }

        setSelectedSeats((previous) =>
          previous.filter((seat) => seat !== seatNumber),
        );

        // Close popup when seat is deselected
        if (activePopupSeat === seatNumber) {
          setActivePopupSeat(null);
        }

        return;
      }

      if (!isCashier && selectedSeats.length >= 6) {
        setValidationError(
          "You can select a maximum of 6 seats per transaction.",
        );
        return;
      }

      const updatedSelectedSeats = [...selectedSeats, seatNumber];

      if (!isCashier && hasOrphanSeatViolation(updatedSelectedSeats)) {
        setValidationError(
          "Please do not leave a single empty seat between your selection and another seat or the aisle.",
        );
        return;
      }

      // Create a server-side hold for both registered users and guests
      await holdSeats(showtime.id, [seatNumber]);

      setTemporaryHeldSeats((previous) => [...previous, seatNumber]);

      const isFirstSeat = selectedSeats.length === 0;

      setSelectedSeats((previous) => [...previous, seatNumber]);

      if (isFirstSeat) {
        setActivePopupSeat(seatNumber);
      } else {
        setActivePopupSeat(null);
      }
    } catch (error) {
      setValidationError(
        error.message || "Unable to reserve this seat. Please try again.",
      );
    }
  };

  const confirmBooking = async () => {
    if (selectedSeats.length === 0) return;

    if (!isCashier && hasOrphanSeatViolation(selectedSeats)) {
      setValidationError(
        "Please do not leave a single empty seat between your selection and another seat or the aisle.",
      );
      return;
    }

    setValidationError("");
    setSuccessMessage("");

    try {
      const latestResponse = await fetchBookedSeats(showtime.id);
      const data = latestResponse?.bookings || [];
      const allTaken = Array.isArray(data)
        ? data
            .map((b) =>
              typeof b === "object" && b !== null
                ? Number(b.seat_number || b.seatNumber)
                : Number(b),
            )
            .filter((n) => !isNaN(n))
        : [];

      const alreadyTaken = selectedSeats.filter((seat) => {
        const seatNumber = Number(seat);

        if (seatNumber === 11) return false;

        // Your own temporary holds are allowed
        if (temporaryHeldSeats.includes(seatNumber)) return false;

        return allTaken.includes(seatNumber);
      });

      if (alreadyTaken.length > 0) {
        setValidationError(
          `Seat(s) ${alreadyTaken.join(", ")} were just booked by someone else. Please select different seats.`,
        );
        return;
      }

      if (onSelectSeat) {
        onSelectSeat(selectedSeats);
      }
    } catch (err) {
      setValidationError(
        err.message || "Failed to verify seat availability. Please try again.",
      );
    }
  };

  const getSeatLabel = (seatNum, isUserOwned, isConfirmed, isReserved) => {
    if (isUserOwned && isConfirmed) return `Your Paid Seat ${seatNum} (YOU)`;
    if (isUserOwned) return `Your Reservation ${seatNum} (YOU)`;
    if (isConfirmed || seatNum === 11)
      return `Sold / Confirmed Seat ${seatNum}`;
    if (isReserved) return `Reserved Seat ${seatNum}`;
    if (seatNum <= 10) return `Handicap Seat ♿${seatNum}`;
    return `Seat ${seatNum}`;
  };

  return (
    <div className="p-4 rounded shadow my-4 text-light animate-fade-in seat-selection-container">
      <div
        className="d-flex justify-content-between align-items-center mb-3 pb-2"
        style={{ borderBottom: "1px solid #ffc700" }}
      >
        <h4 className="m-0">
          🎟️ {isCashier ? "Seat Selection" : "Seat Reservation (Up to 6)"}:{" "}
          <span className="text-warning">{showtime.auditorium_name}</span>
        </h4>
        <button className="btn btn-outline-light btn-sm" onClick={onBack}>
          ✕ Close
        </button>
      </div>

      <p className="text-white fw-bold mb-4">
        {formatShowtimeDateTime(showtime.show_date, showtime.start_time)}
        <span className="ms-3 badge bg-secondary">
          Selected: {selectedSeats.length}
          {!isCashier ? " / 6" : ""}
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
        <div
          className="d-flex flex-column align-items-center pb-2"
          style={{ overflow: "visible" }}
        >
          {/* Handicap Accessible Row */}
          <div
            className="w-100 mb-4 pb-3 border-bottom border-secondary"
            style={{ position: "relative", overflow: "visible", zIndex: 10 }}
          >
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
                  const isConfirmed = confirmedSeats.includes(handicapSeatNum);
                  const isReserved =
                    reservedSeats.includes(handicapSeatNum) &&
                    !temporaryHeldSeats.includes(handicapSeatNum);
                  const isUserOwned = userOwnedSeats.includes(handicapSeatNum);
                  const isSelected = selectedSeats.includes(handicapSeatNum);

                  let seatColor = "#0dcaf0";
                  let textColor = "#000000";

                  // Priority: Confirmed seats are bright red, user owned pay-later are slate gray
                  if (isConfirmed) {
                    seatColor = "#dc3545"; // Bright Red for Confirmed/Sold
                    textColor = "#ffffff";
                  } else if (isUserOwned) {
                    seatColor = "#495057"; // Dark slate gray for "YOU" pay-later
                    textColor = "#ffffff";
                  } else if (isReserved) {
                    seatColor = "#6c757d"; // Gray for other reserved seats
                    textColor = "#ffffff";
                  } else if (isSelected) {
                    seatColor = "#ffc107";
                    textColor = "#000000";
                  }

                  const isDisabled = isConfirmed || isReserved || isUserOwned;

                  return (
                    <div
                      key={`handicap-${handicapSeatNum}`}
                      className="d-flex flex-column align-items-center position-relative mx-1"
                    >
                      <button
                        disabled={isDisabled}
                        onClick={() =>
                          handleSeatClick(handicapSeatNum, isDisabled)
                        }
                        className="btn seat-action-btn p-0 border-0"
                        style={{
                          cursor: isDisabled ? "not-allowed" : "pointer",
                        }}
                        title={getSeatLabel(
                          handicapSeatNum,
                          isUserOwned,
                          isConfirmed,
                          isReserved,
                        )}
                      >
                        <CinemaSeatIcon
                          label={handicapSeatNum}
                          colorHex={seatColor}
                          textColorHex={textColor}
                          isSelected={isSelected}
                          isUserOwned={isUserOwned}
                          isConfirmed={isConfirmed}
                        />
                      </button>

                      {activePopupSeat === handicapSeatNum && (
                        <div
                          style={{
                            position: "absolute",
                            bottom: "100%",
                            left: "50%",
                            transform: "translateX(-50%)",
                            zIndex: 1000,
                            width: "190px",
                            background: "#212529",
                            color: "#fff",
                            border: "1px solid #ffc107",
                            borderRadius: "8px",
                            padding: "10px",
                            fontSize: "11px",
                            textAlign: "center",
                            marginBottom: "8px",
                          }}
                        >
                          <strong style={{ color: "#ffc107" }}>
                            ✓ Seat {handicapSeatNum} selected!
                          </strong>
                          <div style={{ marginTop: "5px" }}>
                            Temporarily reserved exclusively for you for{" "}
                            {seatHoldDuration}{" "}
                            {seatHoldDuration === 1 ? "minute" : "minutes"}.
                          </div>
                        </div>
                      )}

                      {/* Small floating "YOU" badge for your seats (paid or reserved) */}
                      {isUserOwned && (
                        <span
                          className="badge bg-dark text-warning border border-warning position-absolute"
                          style={{
                            fontSize: "9px",
                            bottom: "-6px",
                            padding: "1px 4px",
                            zIndex: 2,
                          }}
                        >
                          YOU
                        </span>
                      )}
                    </div>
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
                    const isConfirmed =
                      confirmedSeats.includes(currentSeatNum) || isReservedSeat;
                    const isReserved =
                      reservedSeats.includes(currentSeatNum) &&
                      !temporaryHeldSeats.includes(currentSeatNum);
                    const isUserOwned = userOwnedSeats.includes(currentSeatNum);
                    const isSelected = selectedSeats.includes(currentSeatNum);

                    let seatColor = "#718078";
                    let textColor = "#111111";

                    if (isConfirmed) {
                      seatColor = "#dc3545"; // Bright Red for Confirmed/Sold & Staff #11
                      textColor = "#ffffff";
                    } else if (isUserOwned) {
                      seatColor = "#495057"; // Dark slate gray if only reserved
                      textColor = "#ffffff";
                    } else if (isReserved) {
                      seatColor = "#6c757d"; // Gray for other reserved seats
                      textColor = "#ffffff";
                    } else if (isSelected) {
                      seatColor = "#ffc107";
                      textColor = "#000000";
                    }

                    const isDisabled =
                      isConfirmed ||
                      isReserved ||
                      isUserOwned ||
                      isReservedSeat;

                    return (
                      <div
                        key={`seat-${currentSeatNum}`}
                        className="d-flex flex-column align-items-center position-relative mx-1"
                      >
                        <button
                          disabled={isDisabled}
                          onClick={() =>
                            handleSeatClick(currentSeatNum, isDisabled)
                          }
                          className="btn seat-action-btn p-0 border-0"
                          style={{
                            cursor: isDisabled ? "not-allowed" : "pointer",
                          }}
                          title={getSeatLabel(
                            currentSeatNum,
                            isUserOwned,
                            isConfirmed,
                            isReserved,
                          )}
                        >
                          <CinemaSeatIcon
                            label={currentSeatNum}
                            colorHex={seatColor}
                            textColorHex={textColor}
                            isSelected={isSelected}
                            isUserOwned={isUserOwned}
                            isConfirmed={isConfirmed}
                          />
                        </button>

                        {activePopupSeat === currentSeatNum && (
                          <div
                            style={{
                              position: "absolute",
                              bottom: "100%",
                              left: "50%",
                              transform: "translateX(-50%)",
                              zIndex: 1000,
                              width: "190px",
                              background: "#212529",
                              color: "#fff",
                              border: "1px solid #ffc107",
                              borderRadius: "8px",
                              padding: "10px",
                              fontSize: "11px",
                              textAlign: "center",
                              marginBottom: "8px",
                            }}
                          >
                            <strong style={{ color: "#ffc107" }}>
                              ✓ Seat {currentSeatNum} selected!
                            </strong>
                            <div style={{ marginTop: "5px" }}>
                              Temporarily reserved exclusively for you for{" "}
                              {seatHoldDuration}{" "}
                              {seatHoldDuration === 1 ? "minute" : "minutes"}.
                              minutes.
                            </div>
                          </div>
                        )}
                        {/* Small floating "YOU" badge for your seats (paid red X or pay-later) */}
                        {isUserOwned && (
                          <span
                            className="badge bg-dark text-warning border border-warning position-absolute"
                            style={{
                              fontSize: "9px",
                              bottom: "-6px",
                              padding: "1px 4px",
                              zIndex: 2,
                            }}
                          >
                            YOU
                          </span>
                        )}
                      </div>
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
            <CinemaSeatIcon label="" colorHex="#dc3545" isConfirmed={true} />{" "}
            Sold (Confirmed)
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#6c757d" /> Reserved
          </span>
          <span className="d-flex align-items-center gap-1">
            <span className="badge bg-dark text-warning border border-warning px-1">
              YOU
            </span>{" "}
            Your Seat (Paid / Reserved)
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#ffc107" /> Selected (
            {selectedSeats.length}
            {!isCashier ? "/6" : ""}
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
