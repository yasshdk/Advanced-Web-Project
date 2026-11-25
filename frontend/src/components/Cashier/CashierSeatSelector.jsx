import React, { useEffect, useMemo, useState } from "react";
import { fetchBookedSeats } from "../../../services/api";

import { cancelCashierReservation } from "../../../services/cashierApi";

function CinemaSeatIcon({
  label,
  colorHex,
  textColorHex = "#ffffff",
  isSelected = false,
  isConfirmed = false,
}) {
  return (
    <div
      className={`position-relative cinema-seat-wrapper ${
        isSelected ? "is-selected" : ""
      }`}
      style={{
        width: "40px",
        height: "40px",
      }}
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
          stroke={isSelected ? "#ffffff" : "rgba(0,0,0,0.4)"}
          strokeWidth={isSelected ? "2" : "1"}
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
          stroke={isSelected ? "#ffffff" : "rgba(0,0,0,0.35)"}
          strokeWidth={isSelected ? "2" : "1"}
        />

        {/* Confirmed Seat X */}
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

      {/* Seat number displayed inside the chair */}
      {!isConfirmed && label !== "" && (
        <span
          className="cinema-seat-label-text"
          style={{
            position: "absolute",
            left: "0",
            right: "0",
            top: "19px",
            textAlign: "center",
            color: textColorHex,
            fontSize: "11px",
            fontWeight: "bold",
            lineHeight: "14px",
            zIndex: 2,
            pointerEvents: "none",
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}

function formatShowtimeDateTime(showDate, startTime) {
  if (!showDate) return "";

  const datePart = String(showDate).slice(0, 10);
  const [year, month, day] = datePart.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  const formattedDate = Number.isNaN(date.getTime())
    ? datePart
    : date.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });

  const time = startTime ? String(startTime).slice(0, 5) : "";
  return time ? `${formattedDate} at ${time}` : formattedDate;
}

function normalizeBookingResponse(response) {
  if (Array.isArray(response)) return response;

  return (
    response?.seats ||
    response?.bookedSeats ||
    response?.bookings ||
    response?.data ||
    []
  );
}

export default function CashierSeatSelector({
  showtime,
  onBack,
  onSelectSeat,
}) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [emailInput, setEmailInput] = useState("");
  const [searchedEmail, setSearchedEmail] = useState("");
  const [matchingGroups, setMatchingGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");

  const [selectedSeats, setSelectedSeats] = useState([]);
  const [validationError, setValidationError] = useState("");

  // TODO: Keep deletion selection separate from seat reassignment selection.
  const [deleteSelectedSeats, setDeleteSelectedSeats] = useState([]);
  const [cancellationReason, setCancellationReason] =
    useState("CUSTOMER_REQUEST");
  const [deleting, setDeleting] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState("");

  const capacity = Number(showtime?.capacity) || 100;
  const seatsPerRow = 10;
  const totalRows = Math.ceil(capacity / seatsPerRow);

  useEffect(() => {
    let active = true;

    async function loadBookings() {
      if (!showtime?.id && !showtime?.showtime_id) {
        setLoading(false);
        setLoadError("A valid showtime is required.");
        return;
      }

      try {
        setLoading(true);
        setLoadError("");

        const showtimeId = showtime.id ?? showtime.showtime_id;
        const response = await fetchBookedSeats(showtimeId);
        const data = normalizeBookingResponse(response);

        if (active) {
          setBookings(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (active) {
          setLoadError(error.message || "Failed to load showtime bookings.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadBookings();

    return () => {
      active = false;
    };
  }, [showtime?.id, showtime?.showtime_id]);

  const selectedGroup = useMemo(
    () =>
      matchingGroups.find(
        (group) => String(group.reservationGroupId) === String(selectedGroupId),
      ) || null,
    [matchingGroups, selectedGroupId],
  );

  const ownSeatNumbers = selectedGroup?.seatNumbers || [];

  const confirmedSeats = useMemo(
    () =>
      bookings
        .filter((booking) => {
          const status = String(booking.status || "").toLowerCase();
          return (
            status === "confirmed" || status === "paid" || status === "booked"
          );
        })
        .map((booking) => Number(booking.seat_number ?? booking.seatNumber))
        .filter(Number.isFinite),
    [bookings],
  );

  const otherReservedSeats = useMemo(
    () =>
      bookings
        .filter((booking) => {
          const status = String(booking.status || "").toLowerCase();
          const isReserved = status === "reserved";
          const isSelectedGroup =
            selectedGroup &&
            String(booking.reservation_group_id) ===
              String(selectedGroup.reservationGroupId);

          return isReserved && !isSelectedGroup;
        })
        .map((booking) => Number(booking.seat_number ?? booking.seatNumber))
        .filter(Number.isFinite),
    [bookings, selectedGroup],
  );

  function searchCustomer(event) {
    event.preventDefault();

    const email = emailInput.trim().toLowerCase();

    setValidationError("");
    setDeleteSuccess("");
    setMatchingGroups([]);
    setSelectedGroupId("");
    setSelectedSeats([]);
    setDeleteSelectedSeats([]);
    setSearchedEmail(email);

    if (!email || !email.includes("@")) {
      setValidationError("Enter a valid customer email address.");
      return;
    }

    const customerBookings = bookings.filter((booking) => {
      const bookingEmail = String(
        booking.customer_email ?? booking.customerEmail ?? "",
      )
        .trim()
        .toLowerCase();

      const status = String(booking.status || "").toLowerCase();

      return bookingEmail === email && status === "reserved";
    });

    const groupsMap = new Map();

    customerBookings.forEach((booking) => {
      const groupId =
        booking.reservation_group_id ?? booking.reservationGroupId;

      if (!groupId) return;

      const key = String(groupId);

      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          reservationGroupId: key,
          customerEmail: email,
          seatNumbers: [],
        });
      }

      const seatNumber = Number(booking.seat_number ?? booking.seatNumber);

      if (
        Number.isFinite(seatNumber) &&
        !groupsMap.get(key).seatNumbers.includes(seatNumber)
      ) {
        groupsMap.get(key).seatNumbers.push(seatNumber);
      }
    });

    const groups = Array.from(groupsMap.values()).filter(
      (group) => group.seatNumbers.length > 0,
    );

    groups.forEach((group) => group.seatNumbers.sort((a, b) => a - b));

    if (groups.length === 0) {
      setValidationError(
        "No active pending reservation was found for this email and showtime.",
      );
      return;
    }

    setMatchingGroups(groups);

    if (groups.length === 1) {
      setSelectedGroupId(groups[0].reservationGroupId);
      setSelectedSeats(groups[0].seatNumbers);
    }
  }

  function handleGroupChange(event) {
    const groupId = event.target.value;
    const group = matchingGroups.find(
      (item) => item.reservationGroupId === groupId,
    );

    setSelectedGroupId(groupId);
    setSelectedSeats(group ? [...group.seatNumbers] : []);
    setDeleteSelectedSeats([]);
    setDeleteSuccess("");
    setValidationError("");
  }

  // TODO: Select or deselect original customer seats for deletion.
  function handleDeleteSeatToggle(seatNumber) {
    setDeleteSuccess("");
    setDeleteSelectedSeats((previous) =>
      previous.includes(seatNumber)
        ? previous.filter((seat) => seat !== seatNumber)
        : [...previous, seatNumber].sort((a, b) => a - b),
    );
  }

  // TODO: Delete selected seats or the entire unpaid reservation group.
  async function handleDeleteReservation(deleteAll = false) {
    if (!selectedGroup) {
      setValidationError("Select a customer reservation first.");
      return;
    }

    if (!deleteAll && deleteSelectedSeats.length === 0) {
      setValidationError("Select at least one original seat to delete.");
      return;
    }

    const seatsToDelete = deleteAll ? ownSeatNumbers : deleteSelectedSeats;

    const confirmationMessage = deleteAll
      ? `Are you sure you want to delete the entire reservation (${ownSeatNumbers.join(", ")})?`
      : `Are you sure you want to delete seat(s) ${seatsToDelete.join(", ")}?`;

    if (!window.confirm(confirmationMessage)) return;

    try {
      setDeleting(true);
      setValidationError("");
      setDeleteSuccess("");

      await cancelCashierReservation(selectedGroup.reservationGroupId, {
        reason: cancellationReason,
        cancelAll: deleteAll,
        ...(deleteAll ? {} : { seatNumbers: seatsToDelete }),
      });

      // Refresh the auditorium seats after the deletion.
      const showtimeId = showtime.id ?? showtime.showtime_id;
      const response = await fetchBookedSeats(showtimeId);
      const data = normalizeBookingResponse(response);

      setBookings(Array.isArray(data) ? data : []);

      setDeleteSuccess(
        deleteAll
          ? "The entire reservation was deleted successfully."
          : `Seat(s) ${seatsToDelete.join(", ")} deleted successfully.`,
      );

      // Clear the current selection so the cashier can search again.
      setMatchingGroups([]);
      setSelectedGroupId("");
      setSelectedSeats([]);
      setDeleteSelectedSeats([]);
    } catch (error) {
      setValidationError(error.message || "Failed to delete the reservation.");
    } finally {
      setDeleting(false);
    }
  }

  function getRowSeats(rowIndex) {
    if (rowIndex === -1) {
      return Array.from({ length: 10 }, (_, index) => index + 1);
    }

    const seats = [];

    for (let index = 0; index < seatsPerRow; index++) {
      let seatNumber = rowIndex * seatsPerRow + index + 11;

      if (seatNumber >= 13) seatNumber += 1;
      if (seatNumber <= capacity + 11) seats.push(seatNumber);
    }

    return seats;
  }

  function isUnavailable(seatNumber) {
    if (seatNumber === 11) return true;

    if (ownSeatNumbers.includes(seatNumber)) return false;

    return (
      confirmedSeats.includes(seatNumber) ||
      otherReservedSeats.includes(seatNumber)
    );
  }

  function handleSeatClick(seatNumber) {
    if (!selectedGroup || isUnavailable(seatNumber)) return;

    setValidationError("");

    setSelectedSeats((previous) => {
      if (previous.includes(seatNumber)) {
        return previous.filter((seat) => seat !== seatNumber);
      }

      if (previous.length >= 6) {
        setValidationError("A maximum of 6 seats is allowed.");
        return previous;
      }

      return [...previous, seatNumber].sort((a, b) => a - b);
    });
  }

  function confirmSelection() {
    if (!selectedGroup) {
      setValidationError("Search for and select a customer reservation first.");
      return;
    }

    if (selectedSeats.length === 0) {
      setValidationError("Select at least one seat.");
      return;
    }

    // Keep the reservation's original ticket count unchanged.
    if (selectedSeats.length !== ownSeatNumbers.length) {
      setValidationError(
        `This reservation contains ${ownSeatNumbers.length} seat(s). Select exactly ${ownSeatNumbers.length} seat(s) to change the seating.`,
      );
      return;
    }

    if (selectedSeats.includes(11)) {
      setValidationError("Seat #11 is permanently reserved for staff.");
      return;
    }

    const takenByOthers = selectedSeats.filter(
      (seat) => !ownSeatNumbers.includes(seat) && isUnavailable(seat),
    );

    if (takenByOthers.length > 0) {
      setValidationError(
        `Seat(s) ${takenByOthers.join(", ")} are no longer available.`,
      );
      return;
    }

    onSelectSeat?.({
      reservationGroupId: selectedGroup.reservationGroupId,
      customerEmail: selectedGroup.customerEmail,
      originalSeatNumbers: [...ownSeatNumbers],
      seatNumbers: [...selectedSeats].sort((a, b) => a - b),
    });
  }

  function renderSeat(seatNumber, accessible = false) {
    const isOwn = ownSeatNumbers.includes(seatNumber);
    const unavailable = isUnavailable(seatNumber);
    const isSelected = selectedSeats.includes(seatNumber);

    let color = accessible ? "#0dcaf0" : "#198754";
    let textColor = accessible ? "#000000" : "#ffffff";
    let confirmed = false;

    if (confirmedSeats.includes(seatNumber)) {
      color = "#dc3545";
      textColor = "#ffffff";
      confirmed = true;
    } else if (isOwn) {
      color = "#495057";
      textColor = "#ffffff";
    } else if (otherReservedSeats.includes(seatNumber)) {
      color = "#6c757d";
      textColor = "#ffffff";
    } else if (isSelected) {
      color = "#ffc107";
      textColor = "#000000";
    }

    if (isOwn && isSelected) {
      color = "#ffc107";
      textColor = "#000000";
    }

    return (
      <div
        key={seatNumber}
        className="d-flex flex-column align-items-center mx-1"
      >
        <button
          type="button"
          className="btn seat-action-btn p-0 border-0"
          disabled={unavailable}
          onClick={() => handleSeatClick(seatNumber)}
          title={
            seatNumber === 11
              ? "Staff seat"
              : isOwn
                ? `Customer's original seat ${seatNumber}`
                : unavailable
                  ? `Unavailable seat ${seatNumber}`
                  : `Seat ${seatNumber}`
          }
          style={{ cursor: unavailable ? "not-allowed" : "pointer" }}
        >
          <CinemaSeatIcon
            label={seatNumber}
            colorHex={color}
            textColorHex={textColor}
            isSelected={isSelected}
            isConfirmed={confirmed}
          />
        </button>
        {isOwn && (
          <span
            className="badge bg-dark text-warning border border-warning"
            style={{ fontSize: "9px", padding: "1px 4px" }}
          >
            CUSTOMER
          </span>
        )}
      </div>
    );
  }

  if (!showtime) return null;

  return (
    <div className="p-4 rounded shadow border border-danger my-4 text-light animate-fade-in seat-selection-container">
      <div className="d-flex justify-content-between align-items-center mb-3 border-bottom border-danger pb-2">
        <h4 className="m-0">
          🎟️ Manage Reservation:{" "}
          <span className="text-warning">{showtime.auditorium_name}</span>
        </h4>

        <button
          type="button"
          className="btn btn-outline-light btn-sm"
          onClick={onBack}
        >
          ✕ Close
        </button>
      </div>

      <p className="text-white fw-bold mb-3">
        📅 {formatShowtimeDateTime(showtime.show_date, showtime.start_time)}
      </p>

      <form onSubmit={searchCustomer} className="mb-4">
        <label htmlFor="reservation-customer-email" className="form-label">
          Search pending reservation by customer email
        </label>

        <div className="input-group">
          <input
            id="reservation-customer-email"
            type="email"
            className="form-control"
            placeholder="customer@example.com"
            value={emailInput}
            onChange={(event) => setEmailInput(event.target.value)}
            disabled={loading}
            required
          />

          <button
            type="submit"
            className="btn btn-warning fw-bold"
            disabled={loading}
          >
            Search reservation
          </button>
        </div>
      </form>

      {loading && (
        <p className="text-center text-muted">Loading auditorium bookings...</p>
      )}

      {loadError && <div className="alert alert-danger">{loadError}</div>}

      {validationError && (
        <div className="alert alert-warning py-2 small fw-bold">
          {validationError}
        </div>
      )}

      {deleteSuccess && (
        <div className="alert alert-success py-2 small fw-bold">
          {deleteSuccess}
        </div>
      )}

      {matchingGroups.length > 1 && (
        <div className="mb-4">
          <label htmlFor="reservation-group-select" className="form-label">
            More than one pending reservation was found. Select one:
          </label>

          <select
            id="reservation-group-select"
            className="form-select"
            value={selectedGroupId}
            onChange={handleGroupChange}
          >
            <option value="">Select reservation</option>
            {matchingGroups.map((group) => (
              <option
                key={group.reservationGroupId}
                value={group.reservationGroupId}
              >
                Reservation {group.reservationGroupId.slice(0, 8)} — Seats{" "}
                {group.seatNumbers.join(", ")}
              </option>
            ))}
          </select>
        </div>
      )}

      {selectedGroup && (
        <div className="alert alert-info">
          <strong>Reservation found:</strong> {selectedGroup.customerEmail}
          <br />
          <strong>Original seats:</strong> {ownSeatNumbers.join(", ")}
          <br />
          <strong>Selected seats:</strong>{" "}
          {selectedSeats.length ? selectedSeats.join(", ") : "None"}
          <br />
          <small>
            Select different available seats if the customer wants to change
            their seating. The number of seats must remain unchanged.
          </small>
        </div>
      )}

      {/* TODO: Allow the cashier to delete selected original seats or the entire reservation. */}
      {selectedGroup && (
        <div className="card bg-dark border-danger mb-4">
          <div className="card-body">
            <h6 className="text-danger fw-bold">Delete reservation seats</h6>

            <p className="text-light small mb-2">
              Select the original customer seats you want to delete. This
              selection does not affect seat reassignment.
            </p>

            <div className="d-flex flex-wrap gap-3 mb-3">
              {ownSeatNumbers.map((seatNumber) => (
                <label key={seatNumber} className="form-check text-light">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    checked={deleteSelectedSeats.includes(seatNumber)}
                    onChange={() => handleDeleteSeatToggle(seatNumber)}
                    disabled={deleting}
                  />
                  <span className="form-check-label">Seat {seatNumber}</span>
                </label>
              ))}
            </div>

            <div className="mb-3">
              <label
                htmlFor="cancellation-reason"
                className="form-label text-light"
              >
                Cancellation reason
              </label>

              <select
                id="cancellation-reason"
                className="form-select"
                value={cancellationReason}
                onChange={(event) => setCancellationReason(event.target.value)}
                disabled={deleting}
              >
                <option value="CUSTOMER_REQUEST">Customer request</option>
                <option value="NO_SHOW">No show</option>
              </select>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-danger fw-bold"
                onClick={() => handleDeleteReservation(false)}
                disabled={deleting || deleteSelectedSeats.length === 0}
              >
                {deleting ? "Deleting..." : "Delete selected seats"}
              </button>

              <button
                type="button"
                className="btn btn-outline-danger fw-bold"
                onClick={() => handleDeleteReservation(true)}
                disabled={deleting || ownSeatNumbers.length === 0}
              >
                Delete entire reservation
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="text-center mb-5">
        <div className="mx-auto py-1 text-dark fw-bold rounded shadow-sm screen-banner-box">
          SCREEN
        </div>
      </div>

      {!loading && (
        <div className="d-flex flex-column align-items-center overflow-auto pb-2">
          <div className="w-100 mb-4 pb-3 border-bottom border-secondary">
            <div className="text-warning small fw-bold mb-2 text-center">
              ♿ Handicap Accessible Section (Seats 1 to 10)
            </div>

            <div className="d-flex justify-content-center align-items-center">
              <span className="text-white fw-bold me-2">H</span>
              <div className="d-flex">
                {getRowSeats(-1).map((seat) => renderSeat(seat, true))}
              </div>
            </div>
          </div>

          {Array.from({ length: totalRows }).map((_, rowIndex) => {
            const displayRow = rowIndex + 1 >= 13 ? rowIndex + 2 : rowIndex + 1;

            return (
              <div
                key={`row-${displayRow}`}
                className="d-flex align-items-center mb-2"
              >
                <span className="text-white fw-bold text-end row-label-num me-2">
                  {displayRow}
                </span>

                <div className="d-flex">
                  {getRowSeats(rowIndex).map((seat) => renderSeat(seat))}
                </div>
              </div>
            );
          })}

          <div className="w-100 d-flex justify-content-between align-items-center mt-4 px-2">
            <span className="badge bg-success border border-light px-3 py-2">
              🚪 EXIT
            </span>
            <span className="badge bg-success border border-light px-3 py-2">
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
            <CinemaSeatIcon label="" colorHex="#dc3545" isConfirmed /> Confirmed
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#6c757d" /> Other reservation
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#495057" /> Customer's original
            seat
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="" colorHex="#ffc107" /> Selected
          </span>
          <span className="d-flex align-items-center gap-1">
            <CinemaSeatIcon label="♿" colorHex="#0dcaf0" textColorHex="#000" />{" "}
            Accessible
          </span>
        </div>

        <button
          type="button"
          className="btn btn-warning fw-bold px-4 mt-3"
          onClick={confirmSelection}
          disabled={
            !selectedGroup ||
            selectedSeats.length !== ownSeatNumbers.length ||
            selectedSeats.length === 0
          }
        >
          Confirm seats and proceed to payment
        </button>
      </div>
    </div>
  );
}
