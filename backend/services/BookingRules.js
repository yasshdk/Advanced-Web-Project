// services/BookingRules.js

/**
 * Applies permanent business rules to booked seats (e.g., staff reservations).
 * @param {Array} bookedSeats - Array of seat numbers currently booked in the database.
 * @returns {Array} The updated array including permanently reserved seats.
 */
function applyBookingRules(bookedSeats) {
  // BACKEND RULE: Seat #11 is permanently reserved for staff
  const staffSeat = 11;
  const staffSeatStr = "11";

  if (!bookedSeats.includes(staffSeat) && !bookedSeats.includes(staffSeatStr)) {
    bookedSeats.push(staffSeat);
  }

  return bookedSeats;
}

/**
 * Validates if a specific seat is allowed to be booked.
 * @param {number|string} seatNumber - The seat being requested.
 */
function validateSeatSelection(seatNumber) {
  if (Number(seatNumber) === 11) {
    const error = new Error("Seat #11 is permanently reserved for staff.");
    error.statusCode = 403;
    throw error;
  }
}

module.exports = {
  applyBookingRules,
  validateSeatSelection,
};
