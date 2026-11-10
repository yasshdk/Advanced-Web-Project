// backend/services/ShowtimeRules.js

const BUSINESS_TIME_ZONE = "Europe/Helsinki";
const SCHEDULING_WINDOW_DAYS = 14;
const SCREENING_BUFFER_MINUTES = 15;

/**
 * Create a consistent validation error for scheduling rules.
 */
function createRuleError(message, code) {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = code;
  return error;
}

/**
 * Get today's date in the cinema's local time zone.
 * This avoids relying on the Docker container's time zone.
 */
function getBusinessDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = part.value;
    }
  }

  return `${values.year}-${values.month}-${values.day}`;
}

/**
 * Add calendar days without depending on the server's local time zone.
 */
function addCalendarDays(dateString, days) {
  const [year, month, day] = dateString.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

/**
 * Get the permitted regular-showtime scheduling range.
 * Both the first and last dates are included.
 */
function getSchedulingDateRange(now = new Date()) {
  const today = getBusinessDate(now);

  return {
    firstDate: today,
    lastDate: addCalendarDays(today, SCHEDULING_WINDOW_DAYS),
  };
}

/**
 * Validate that a regular showtime falls within the next 14 days.
 */
function validateShowtimeDate(showDate, now = new Date()) {
  if (typeof showDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(showDate)) {
    throw createRuleError(
      "Please provide a valid show date.",
      "INVALID_SHOW_DATE",
    );
  }

  const [year, month, day] = showDate.split("-").map(Number);
  const parsedDate = new Date(Date.UTC(year, month - 1, day));

  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    throw createRuleError(
      "The selected show date does not exist.",
      "INVALID_SHOW_DATE",
    );
  }

  const range = getSchedulingDateRange(now);

  if (showDate < range.firstDate || showDate > range.lastDate) {
    throw createRuleError(
      `Regular showtimes can only be scheduled between ${range.firstDate} and ${range.lastDate}. Corporate bookings are handled separately.`,
      "SHOW_DATE_OUTSIDE_SCHEDULING_WINDOW",
    );
  }

  return {
    showDate,
    ...range,
  };
}

/**
 * Validate a start time in HH:mm format.
 */
function validateStartTime(startTime) {
  if (
    typeof startTime !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)
  ) {
    throw createRuleError(
      "Please provide a valid start time in HH:mm format.",
      "INVALID_START_TIME",
    );
  }

  return startTime;
}

/**
 * Calculate the end of the auditorium reservation.
 * The reservation includes movie runtime and the 15-minute buffer.
 *
 * Returns a local database timestamp string:
 * YYYY-MM-DD HH:mm:ss
 */
function calculateEndDateTime(showDate, startTime, runtimeMinutes) {
  validateShowtimeDateFormat(showDate);
  validateStartTime(startTime);

  if (!Number.isInteger(runtimeMinutes) || runtimeMinutes <= 0) {
    throw createRuleError(
      "The movie must have a valid runtime greater than zero minutes.",
      "INVALID_MOVIE_RUNTIME",
    );
  }

  const totalMinutes = runtimeMinutes + SCREENING_BUFFER_MINUTES;

  const [year, month, day] = showDate.split("-").map(Number);
  const [hours, minutes] = startTime.split(":").map(Number);

  const start = new Date(Date.UTC(year, month - 1, day, hours, minutes));

  start.setUTCMinutes(start.getUTCMinutes() + totalMinutes);

  const endDate = start.toISOString().slice(0, 10);
  const endTime = start.toISOString().slice(11, 19);

  return `${endDate} ${endTime}`;
}

/**
 * Validate the show date format without applying the 14-day window.
 * Used when calculating the end time.
 */
function validateShowtimeDateFormat(showDate) {
  if (typeof showDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(showDate)) {
    throw createRuleError(
      "Please provide a valid show date.",
      "INVALID_SHOW_DATE",
    );
  }

  const [year, month, day] = showDate.split("-").map(Number);
  const parsedDate = new Date(Date.UTC(year, month - 1, day));

  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    throw createRuleError(
      "The selected show date does not exist.",
      "INVALID_SHOW_DATE",
    );
  }

  return showDate;
}

/**
 * Validate all scheduling inputs together.
 */
function validateShowtimeInput({ showDate, startTime, runtimeMinutes }) {
  validateShowtimeDate(showDate);
  validateStartTime(startTime);

  const endsAt = calculateEndDateTime(showDate, startTime, runtimeMinutes);

  return {
    showDate,
    startTime,
    runtimeMinutes,
    bufferMinutes: SCREENING_BUFFER_MINUTES,
    reservedMinutes: runtimeMinutes + SCREENING_BUFFER_MINUTES,
    endsAt,
  };
}

module.exports = {
  BUSINESS_TIME_ZONE,
  SCHEDULING_WINDOW_DAYS,
  SCREENING_BUFFER_MINUTES,
  getBusinessDate,
  getSchedulingDateRange,
  validateShowtimeDate,
  validateStartTime,
  calculateEndDateTime,
  validateShowtimeInput,
};
