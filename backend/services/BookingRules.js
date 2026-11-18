/**
 * Applies permanent business rules to booked seats (e.g., staff reservations).
 *
 * @param {Array<number|string>} bookedSeats - Array of seat numbers currently booked.
 * @returns {Array<number|string>} The updated array including permanently reserved seats.
 */
function applyBookingRules(bookedSeats) {
  const staffSeat = 11;
  const staffSeatStr = "11";

  if (!bookedSeats.includes(staffSeat) && !bookedSeats.includes(staffSeatStr)) {
    bookedSeats.push(staffSeat);
  }

  return bookedSeats;
}

/**
 * Validates if a single seat is allowed to be booked.
 *
 * @param {number|string} seatNumber - The seat being requested.
 * @throws {Error} Throws a 403 error if Seat #11 is requested.
 */
function validateSeatSelection(seatNumber) {
  if (Number(seatNumber) === 11) {
    const error = new Error("Seat #11 is permanently reserved for staff.");
    error.statusCode = 403;
    throw error;
  }
}

/**
 * Calculates ticket pricing enforcing a 50% discount for children.
 *
 * @param {number} basePrice - Normal ticket price.
 * @param {number} totalSeats - Total number of seats selected.
 * @param {number} childCount - Number of child tickets (age 12 and under).
 * @returns {Object} Breakdown of adult count, child count, and calculated total price.
 */
function calculateTicketPricing(basePrice, totalSeats, childCount = 0) {
  const normalizedTotalSeats = Math.max(1, totalSeats);
  const normalizedChildCount = Math.max(
    0,
    Math.min(childCount, normalizedTotalSeats),
  );
  const adultCount = normalizedTotalSeats - normalizedChildCount;

  const adultTotal = adultCount * basePrice;
  const childTotal = normalizedChildCount * (basePrice * 0.5); // 50% off normal price
  const totalPrice = Number((adultTotal + childTotal).toFixed(2));

  return {
    adultCount,
    childCount: normalizedChildCount,
    totalPrice,
  };
}

/**
 * Validates whether a reservation can be made based on the time remaining until showtime.
 * Enforces the rule that reservations close 4 hours before showtime.
 *
 * @param {Date} showtimeDateTime - JavaScript Date object of the movie start time.
 * @throws {Error} Throws a 400 error if it is less than 4 hours before showtime.
 */
function validateReservationTiming(showtimeDateTime) {
  const now = new Date();
  const hoursUntilShowtime = (showtimeDateTime - now) / (1000 * 60 * 60);

  if (hoursUntilShowtime < 4) {
    const error = new Error(
      "Reservations are closed less than 4 hours before showtime. Please proceed with direct payment.",
    );
    error.statusCode = 400;
    throw error;
  }
}

/**
 * Builds an ordered array of valid seat numbers belonging to a specific row index
 * (matching the frontend layout: Handicap 1-10, skipped Seat #13).
 *
 * @param {number} rowIdx - Row index (-1 for Handicap row, 0+ for regular rows).
 * @param {number} capacity - Regular seat capacity of the auditorium.
 * @param {number} [seatsPerRow=10] - Fixed number of seats per horizontal row.
 * @returns {number[]} Ordered array of seat numbers from left aisle to right aisle.
 */
function getRowSeats(rowIdx, capacity, seatsPerRow = 10) {
  if (rowIdx === -1) {
    return Array.from({ length: 10 }, (_, i) => i + 1); // Handicap row [1..10]
  }

  const rowSeats = [];
  for (let sIndex = 0; sIndex < seatsPerRow; sIndex++) {
    let seatNum = rowIdx * seatsPerRow + (sIndex + 1) + 10;

    // Skip seat/row 13 offset logic matching frontend layout
    if (seatNum >= 13) {
      seatNum += 1;
    }

    if (seatNum <= capacity + 11) {
      rowSeats.push(seatNum);
    }
  }

  return rowSeats;
}

/**
 * Checks whether a proposed selection leaves an isolated single empty seat ("orphan seat")
 * stranded between booked/reserved/selected seats or the left/right aisles.
 * Automatically bypasses the check once theater occupancy reaches 85% or higher.
 *
 * @param {number} capacity - Regular seat capacity of the auditorium.
 * @param {number[]} bookedSeats - Seat numbers already booked in the database.
 * @param {number[]} candidateSelectedSeats - Seat numbers requested by the user.
 * @returns {boolean} True if an orphan single seat would be stranded; false if valid.
 */
function hasOrphanSeatViolation(capacity, bookedSeats, candidateSelectedSeats) {
  const seatsPerRow = 10;
  const totalRows = Math.ceil(capacity / seatsPerRow);
  const totalTheaterSeats = capacity + 10;

  // Account for staff seat reservations
  const hasStaffSeat = bookedSeats.includes(11);
  const totalOccupied =
    bookedSeats.length + (hasStaffSeat ? 0 : 1) + candidateSelectedSeats.length;

  // High Occupancy Bypass Rule (>= 85% full)
  if (totalOccupied / totalTheaterSeats >= 0.85) {
    return false;
  }

  const allRowIndices = [-1, ...Array.from({ length: totalRows }, (_, i) => i)];

  for (const rIdx of allRowIndices) {
    const rowSeats = getRowSeats(rIdx, capacity, seatsPerRow);

    // Only inspect rows touched by the user's selection
    const userTouchedThisRow = rowSeats.some((s) =>
      candidateSelectedSeats.includes(s),
    );
    if (!userTouchedThisRow) continue;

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
        if (emptyStreak === 1) return true;
        emptyStreak = 0;
      }
    }

    if (emptyStreak === 1) return true;
  }

  return false;
}

/**
 * Master validation entry point for multi-seat bookings/reservations.
 *
 * @param {Object} params
 * @param {number[]} params.seatNumbers - Normalized array of requested seat integers.
 * @param {number[]} params.bookedSeats - Array of seat integers already booked for the showtime.
 * @param {number} params.capacity - Regular seat capacity of the auditorium.
 * @param {number} [params.existingEmailBookingsCount=0] - Number of seats already booked by this email for this showtime.
 * @param {number} [params.childCount=0] - Number of child tickets requested.
 * @throws {Error} Throws an Error with `statusCode` (400, 403, or 409) if any rule is violated.
 */
function validateBookingRequest({
  seatNumbers,
  bookedSeats,
  capacity,
  existingEmailBookingsCount = 0,
  childCount = 0,
}) {
  // 1. Enforce cumulative 6-seat maximum limit per email/account for this showtime
  const totalSeatsForEmail = existingEmailBookingsCount + seatNumbers.length;
  if (totalSeatsForEmail > 6) {
    const remaining = Math.max(0, 6 - existingEmailBookingsCount);
    const error = new Error(
      existingEmailBookingsCount > 0
        ? `Maximum 6 seats allowed per account for this showtime. You already booked ${existingEmailBookingsCount} seat(s) and can book up to ${remaining} more.`
        : "You can book a maximum of 6 seats per transaction.",
    );
    error.statusCode = 400;
    throw error;
  }

  // 2. Validate child count logic (cannot exceed total selected seats)
  if (childCount < 0 || childCount > seatNumbers.length) {
    const error = new Error(
      `Number of child tickets cannot exceed total selected seats (${seatNumbers.length}).`,
    );
    error.statusCode = 400;
    throw error;
  }

  // 3. Enforce staff reservation on Seat #11 (throws 403)
  for (const seat of seatNumbers) {
    validateSeatSelection(seat);
  }

  // 4. Enforce no double-booking against live DB seats (excluding staff seat #11)
  const numericBooked = bookedSeats.map(Number);
  const alreadyTaken = seatNumbers.filter(
    (seat) => Number(seat) !== 11 && numericBooked.includes(Number(seat)),
  );
  if (alreadyTaken.length > 0) {
    const error = new Error(
      `Seat(s) ${alreadyTaken.join(", ")} are already booked. Please select different seats.`,
    );
    error.statusCode = 409;
    throw error;
  }

  // 5. Enforce orphan-seat prevention below 85% occupancy
  if (hasOrphanSeatViolation(capacity, numericBooked, seatNumbers)) {
    const error = new Error(
      "Please do not leave a single empty seat between your selection and another seat or the aisle.",
    );
    error.statusCode = 400;
    throw error;
  }
}

module.exports = {
  applyBookingRules,
  validateSeatSelection,
  calculateTicketPricing,
  validateReservationTiming,
  getRowSeats,
  hasOrphanSeatViolation,
  validateBookingRequest,
};
