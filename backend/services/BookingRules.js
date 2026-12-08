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
 * Calculates ticket pricing using configurable business rules.
 *
 * @param {number} basePrice - Normal ticket price. Uses database standard price if omitted.
 * @param {number} totalSeats - Total number of seats selected.
 * @param {number} childCount - Number of child tickets.
 * @param {Object} businessRules - Optional business rules from the database.
 * @returns {Object} Breakdown of adult count, child count, and calculated total price.
 */
function calculateTicketPricing(
  basePrice,
  totalSeats,
  childCount = 0,
  businessRules = {},
) {
  const ticketPrice = Number(
    basePrice ?? businessRules.standardTicketPrice ?? 12,
  );

  const childDiscount = Number(businessRules.childDiscount ?? 50);

  if (!Number.isFinite(ticketPrice) || ticketPrice <= 0) {
    throw new Error("Invalid ticket price.");
  }

  if (
    !Number.isFinite(childDiscount) ||
    childDiscount < 0 ||
    childDiscount > 100
  ) {
    throw new Error("Invalid child discount.");
  }

  const normalizedTotalSeats = Math.max(1, Number(totalSeats));
  const normalizedChildCount = Math.max(
    0,
    Math.min(Number(childCount), normalizedTotalSeats),
  );

  const adultCount = normalizedTotalSeats - normalizedChildCount;

  const adultTotal = adultCount * ticketPrice;
  const childPrice = ticketPrice * (1 - childDiscount / 100);
  const childTotal = normalizedChildCount * childPrice;

  const totalPrice = Math.ceil(adultTotal + childTotal);

  return {
    adultCount,
    childCount: normalizedChildCount,
    totalPrice,
  };
}
/**
 * Calculates the automatic loyalty reward discount.
 * One reward gives a configurable percentage off one regular adult ticket.
 *
 * @param {number} regularAdultTicketPrice
 * @param {number} availableRewards
 * @param {number} discountPercentage
 * @returns {{ discountAmount: number, rewardUsed: boolean }}
 */
function calculateLoyaltyDiscount(
  regularAdultTicketPrice,
  availableRewards = 0,
  discountPercentage = 50,
) {
  const ticketPrice = Number(regularAdultTicketPrice);
  const rewards = Number(availableRewards);
  const discount = Number(discountPercentage);

  if (!Number.isFinite(ticketPrice) || ticketPrice <= 0) {
    return { discountAmount: 0, rewardUsed: false };
  }

  if (!Number.isFinite(rewards) || rewards < 1) {
    return { discountAmount: 0, rewardUsed: false };
  }

  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    throw new Error("Invalid loyalty discount percentage.");
  }

  return {
    discountAmount: Number((ticketPrice * (discount / 100)).toFixed(2)),
    rewardUsed: true,
  };
}

/**
 * Gets the loyalty discount percentage from business rules.
 *
 * @param {Object} client - PostgreSQL pool or transaction client.
 * @returns {Promise<number>}
 */
async function getLoyaltyDiscountPercentage(client) {
  const result = await client.query(
    `SELECT loyalty_discount_percentage
     FROM public.business_rules
     WHERE id = 1`,
  );

  if (result.rowCount !== 1) {
    throw new Error("Booking rules not found.");
  }

  const discountPercentage = Number(result.rows[0].loyalty_discount_percentage);

  if (
    !Number.isFinite(discountPercentage) ||
    discountPercentage < 0 ||
    discountPercentage > 100
  ) {
    throw new Error("Invalid loyalty discount percentage setting.");
  }

  return discountPercentage;
}

/**
 * Gets the loyalty reward count from business rules.
 *
 * @param {Object} client - PostgreSQL pool or transaction client.
 * @returns {Promise<number>}
 */
async function getLoyaltyRewardCount(client) {
  const result = await client.query(
    `SELECT loyalty_reward_count
     FROM public.business_rules
     WHERE id = 1`,
  );

  if (result.rowCount !== 1) {
    throw new Error("Booking rules not found.");
  }

  const rewardCount = Number(result.rows[0].loyalty_reward_count);

  if (!Number.isInteger(rewardCount) || rewardCount < 1) {
    throw new Error("Invalid loyalty reward count setting.");
  }

  return rewardCount;
}

/**
 * Validates whether a reservation can be made based on the time remaining until showtime.
 * Enforces the configurable reservation closure period.
 *
 * @param {Date} showtimeDateTime - JavaScript Date object of the movie start time.
 * @param {number} [reservationClosureHours=4] - Hours before showtime when reservations close.
 * @throws {Error} Throws a 400 error if it is within the reservation closure period.
 */
function validateReservationTiming(
  showtimeDateTime,
  reservationClosureHours = 4,
) {
  const now = new Date();
  const hoursUntilShowtime = (showtimeDateTime - now) / (1000 * 60 * 60);

  if (hoursUntilShowtime < reservationClosureHours) {
    const error = new Error(
      `Reservations are closed less than ${reservationClosureHours} hours before showtime. Please proceed with direct payment.`,
    );
    error.statusCode = 400;
    throw error;
  }
}

/**
 * Builds an ordered array of valid seat numbers belonging to a specific row index.
 *
 * @param {number} rowIdx - Row index (-1 for Handicap row, 0+ for regular rows).
 * @param {number} capacity - Regular seat capacity of the auditorium.
 * @param {number} [seatsPerRow=10] - Fixed number of seats per horizontal row.
 * @returns {number[]} Ordered array of seat numbers from left aisle to right aisle.
 */
function getRowSeats(rowIdx, capacity, seatsPerRow = 10) {
  if (rowIdx === -1) {
    return Array.from({ length: 10 }, (_, i) => i + 1);
  }

  const rowSeats = [];
  for (let sIndex = 0; sIndex < seatsPerRow; sIndex++) {
    let seatNum = rowIdx * seatsPerRow + (sIndex + 1) + 10;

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
 * Checks whether a proposed selection leaves an isolated single empty seat.
 * Bypasses the check when occupancy reaches the configured threshold.
 *
 * @param {number} capacity - Regular seat capacity of the auditorium.
 * @param {number[]} bookedSeats - Seat numbers already booked.
 * @param {number[]} candidateSelectedSeats - Seat numbers requested by the user.
 * @param {number} [orphanSeatBypassPercentage=85] - Configured bypass percentage.
 * @returns {boolean} True if an orphan seat would be stranded.
 */
function hasOrphanSeatViolation(
  capacity,
  bookedSeats,
  candidateSelectedSeats,
  orphanSeatBypassPercentage = 85,
) {
  const seatsPerRow = 10;
  const totalRows = Math.ceil(capacity / seatsPerRow);
  const totalTheaterSeats = capacity + 10;

  // Account for staff seat reservations
  const hasStaffSeat = bookedSeats.some((seat) => Number(seat) === 11);
  const totalOccupied =
    bookedSeats.length + (hasStaffSeat ? 0 : 1) + candidateSelectedSeats.length;

  // Configurable high occupancy bypass
  if (totalOccupied / totalTheaterSeats >= orphanSeatBypassPercentage / 100) {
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
        bookedSeats.some((seat) => Number(seat) === seatNum) ||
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
 * @param {number[]} params.bookedSeats - Array of seat integers already booked.
 * @param {number} params.capacity - Regular seat capacity of the auditorium.
 * @param {number} [params.existingEmailBookingsCount=0]
 * @param {number} [params.childCount=0]
 * @param {number} [params.existingUnpaidReservationsCount=0]
 * @param {number} [params.maxSeatsPerBooking=6]
 * @param {number} [params.maxUnpaidReservations=6]
 * @param {number} [params.orphanSeatBypassPercentage=85]
 */
function validateBookingRequest({
  seatNumbers,
  bookedSeats,
  capacity,
  existingEmailBookingsCount = 0,
  childCount = 0,
  existingUnpaidReservationsCount = 0,
  maxSeatsPerBooking = 6,
  maxUnpaidReservations = 6,
  orphanSeatBypassPercentage = 85,
}) {
  // 1. Enforce configurable maximum seats per transaction
  if (seatNumbers.length > maxSeatsPerBooking) {
    const error = new Error(
      `You can book a maximum of ${maxSeatsPerBooking} seats per transaction.`,
    );
    error.statusCode = 400;
    throw error;
  }

  // 1a. Enforce configurable maximum unpaid reservations
  if (
    existingUnpaidReservationsCount + seatNumbers.length >
    maxUnpaidReservations
  ) {
    const error = new Error(
      `You can have a maximum of ${maxUnpaidReservations} unpaid reserved seats per showtime. Please complete payment for your existing reservations first.`,
    );
    error.statusCode = 400;
    throw error;
  }

  // 2. Validate child count logic
  if (childCount < 0 || childCount > seatNumbers.length) {
    const error = new Error(
      `Number of child tickets cannot exceed total selected seats (${seatNumbers.length}).`,
    );
    error.statusCode = 400;
    throw error;
  }

  // 3. Enforce staff reservation on Seat #11
  for (const seat of seatNumbers) {
    validateSeatSelection(seat);
  }

  // 4. Enforce no double-booking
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

  // 5. Enforce configurable orphan-seat prevention
  if (
    hasOrphanSeatViolation(
      capacity,
      numericBooked,
      seatNumbers,
      orphanSeatBypassPercentage,
    )
  ) {
    const error = new Error(
      "Please do not leave a single empty seat between your selection and another seat or the aisle.",
    );
    error.statusCode = 400;
    throw error;
  }
}

// --------------------------------------------------
// TEMPORARY SEAT HOLD RULES
// --------------------------------------------------

function getSeatHoldExpiration(durationMinutes) {
  const duration = Number(durationMinutes);

  if (!Number.isInteger(duration) || duration < 1) {
    throw new Error("Invalid seat hold duration setting.");
  }

  return new Date(Date.now() + duration * 60 * 1000);
}

function getCheckoutHoldExpiration(durationMinutes) {
  const duration = Number(durationMinutes);

  if (!Number.isInteger(duration) || duration < 1) {
    throw new Error("Invalid checkout hold duration setting.");
  }

  return new Date(Date.now() + duration * 60 * 1000);
}

async function getSeatHoldDuration(client) {
  const result = await client.query(
    `SELECT seat_hold_duration
     FROM public.business_rules
     WHERE id = 1`,
  );

  if (result.rowCount !== 1) {
    throw new Error("Booking rules not found.");
  }

  const duration = Number(result.rows[0].seat_hold_duration);

  if (!Number.isInteger(duration) || duration < 1) {
    throw new Error("Invalid seat hold duration setting.");
  }

  return duration;
}

async function getCheckoutHoldDuration(client) {
  const result = await client.query(
    `SELECT checkout_hold_duration
     FROM public.business_rules
     WHERE id = 1`,
  );

  if (result.rowCount !== 1) {
    throw new Error("Booking rules not found.");
  }

  const duration = Number(result.rows[0].checkout_hold_duration);

  if (!Number.isInteger(duration) || duration < 1) {
    throw new Error("Invalid checkout hold duration setting.");
  }

  return duration;
}

/**
 * Gets the maximum seats allowed per booking from business rules.
 *
 * @param {Object} client - PostgreSQL pool or transaction client.
 * @returns {Promise<number>}
 */
async function getMaxSeatsPerBooking(client) {
  const result = await client.query(
    `SELECT max_seats_per_booking
     FROM public.business_rules
     WHERE id = 1`,
  );

  if (result.rowCount !== 1) {
    throw new Error("Booking rules not found.");
  }

  const maxSeats = Number(result.rows[0].max_seats_per_booking);

  if (!Number.isInteger(maxSeats) || maxSeats < 1) {
    throw new Error("Invalid maximum seats per booking setting.");
  }

  return maxSeats;
}

module.exports = {
  applyBookingRules,
  validateSeatSelection,
  calculateTicketPricing,
  calculateLoyaltyDiscount,
  getLoyaltyDiscountPercentage,
  getLoyaltyRewardCount,
  validateReservationTiming,
  getRowSeats,
  hasOrphanSeatViolation,
  getMaxSeatsPerBooking,
  validateBookingRequest,
  getSeatHoldExpiration,
  getCheckoutHoldExpiration,
  getSeatHoldDuration,
  getCheckoutHoldDuration,
};
