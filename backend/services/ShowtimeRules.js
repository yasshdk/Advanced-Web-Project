const BUSINESS_TIME_ZONE = "Europe/Helsinki";
const SCHEDULING_WINDOW_DAYS = 14;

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

  const range = getSchedulingDateRange();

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
 * Retrieve the current screening and commercial buffers
 * from the business_rules table.
 */
async function getShowtimeBufferRules(pool) {
  const result = await pool.query(`
    SELECT
      screening_buffer_minutes,
      commercial_buffer_minutes
    FROM business_rules
    LIMIT 1
  `);

  if (result.rows.length === 0) {
    throw new Error("Business rules configuration was not found.");
  }

  const screeningBufferMinutes = Number(
    result.rows[0].screening_buffer_minutes,
  );

  const commercialBufferMinutes = Number(
    result.rows[0].commercial_buffer_minutes,
  );

  if (!Number.isInteger(screeningBufferMinutes) || screeningBufferMinutes < 0) {
    throw new Error("Invalid screening buffer configuration.");
  }

  if (
    !Number.isInteger(commercialBufferMinutes) ||
    commercialBufferMinutes < 0
  ) {
    throw new Error("Invalid commercial buffer configuration.");
  }

  return {
    screeningBufferMinutes,
    commercialBufferMinutes,
  };
}

/**
 * Validate the show date format without applying the 14-day window.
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
 * Calculate the end of the auditorium reservation.
 */
function calculateEndDateTime(
  showDate,
  startTime,
  runtimeMinutes,
  screeningBufferMinutes,
  commercialBufferMinutes,
) {
  validateShowtimeDateFormat(showDate);
  validateStartTime(startTime);

  if (!Number.isInteger(runtimeMinutes) || runtimeMinutes <= 0) {
    throw createRuleError(
      "The movie must have a valid runtime greater than zero minutes.",
      "INVALID_MOVIE_RUNTIME",
    );
  }

  const totalMinutes =
    runtimeMinutes + screeningBufferMinutes + commercialBufferMinutes;

  const [year, month, day] = showDate.split("-").map(Number);
  const [hours, minutes] = startTime.split(":").map(Number);

  const start = new Date(Date.UTC(year, month - 1, day, hours, minutes));

  start.setUTCMinutes(start.getUTCMinutes() + totalMinutes);

  const endDate = start.toISOString().slice(0, 10);
  const endTime = start.toISOString().slice(11, 19);

  return `${endDate} ${endTime}`;
}

/**
 * Validate all scheduling inputs and retrieve the latest buffer settings.
 */
async function validateShowtimeInput(
  pool,
  { showDate, startTime, runtimeMinutes },
) {
  validateShowtimeDate(showDate);
  validateStartTime(startTime);

  const { screeningBufferMinutes, commercialBufferMinutes } =
    await getShowtimeBufferRules(pool);

  const endsAt = calculateEndDateTime(
    showDate,
    startTime,
    runtimeMinutes,
    screeningBufferMinutes,
    commercialBufferMinutes,
  );

  return {
    showDate,
    startTime,
    runtimeMinutes,
    screeningBufferMinutes,
    commercialBufferMinutes,
    reservedMinutes:
      runtimeMinutes + screeningBufferMinutes + commercialBufferMinutes,
    endsAt,
  };
}

module.exports = {
  BUSINESS_TIME_ZONE,
  SCHEDULING_WINDOW_DAYS,
  getBusinessDate,
  getSchedulingDateRange,
  validateShowtimeDate,
  validateStartTime,
  getShowtimeBufferRules,
  calculateEndDateTime,
  validateShowtimeInput,
};
