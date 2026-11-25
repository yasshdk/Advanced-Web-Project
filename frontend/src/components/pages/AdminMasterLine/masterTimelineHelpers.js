/**
 * @file masterTimelineHelpers.js
 * @description Shared date, time and timeline calculation functions.
 */

// One hour occupies 100 pixels on the timetable.
// Change this value to make the timetable wider or narrower.
export const PIXELS_PER_HOUR = 100;
export const PIXELS_PER_MINUTE = PIXELS_PER_HOUR / 60;

// The timetable displays 14 days by default.
export const DEFAULT_TIMELINE_DAYS = 14;

// Convert a date into local YYYY-MM-DD format.
// We build the date manually to avoid timezone shifts when parsing date-only strings.
export function getDatePart(value) {
  if (!value) return "";

  const raw = String(value);

  // If the value already starts with YYYY-MM-DD, use that part.
  const dateOnlyMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);

  if (dateOnlyMatch) {
    return dateOnlyMatch[1];
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// Convert a time value into HH:MM format.
export function getTimeHour(value) {
  if (!value) return "00:00";

  return String(value).slice(0, 5);
}

// Convert HH:MM into minutes after midnight.
export function timeToMinutes(timeString) {
  if (!timeString) return 0;

  const [hours, minutes] = String(timeString)
    .slice(0, 5)
    .split(":")
    .map(Number);

  return (hours || 0) * 60 + (minutes || 0);
}

// Convert minutes into HH:MM format.
// Using modulo 1440 allows screenings to finish after midnight.
export function minutesToTime(minutes) {
  const safeMinutes = Math.max(0, Number(minutes) || 0);

  const wrappedMinutes = safeMinutes % 1440;

  const hours = Math.floor(wrappedMinutes / 60);
  const mins = wrappedMinutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

// Format a date for the timetable heading.
export function formatDateHeading(dateString) {
  if (!dateString) return "";

  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  if (Number.isNaN(date.getTime())) return dateString;

  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Add a number of days to a YYYY-MM-DD date.
export function addDays(dateString, numberOfDays) {
  const [year, month, day] = dateString.split("-").map(Number);

  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + numberOfDays);

  const resultYear = date.getFullYear();
  const resultMonth = String(date.getMonth() + 1).padStart(2, "0");
  const resultDay = String(date.getDate()).padStart(2, "0");

  return `${resultYear}-${resultMonth}-${resultDay}`;
}

// Create a list of consecutive dates.
export function createDateRange(startDate, numberOfDays) {
  return Array.from({ length: numberOfDays }, (_, index) =>
    addDays(startDate, index),
  );
}

// Get the number of calendar days between two YYYY-MM-DD dates.
export function getDayDifference(startDate, endDate) {
  const [startYear, startMonth, startDay] = startDate.split("-").map(Number);
  const [endYear, endMonth, endDay] = endDate.split("-").map(Number);

  const start = Date.UTC(startYear, startMonth - 1, startDay);
  const end = Date.UTC(endYear, endMonth - 1, endDay);

  return Math.round((end - start) / 86400000);
}

// Get today's date using the browser's local timezone.
export function getTodayDate() {
  return getDatePart(new Date());
}

// Get the number of minutes since midnight.
export function getCurrentMinutes() {
  const now = new Date();

  return now.getHours() * 60 + now.getMinutes();
}

// Calculate where an event should appear on the continuous timeline.
//
// Each day contains 1440 minutes.
// The event's position is calculated from the beginning of the timeline.
export function getEventPosition(
  event,
  timelineStartDate,
  timelineDates,
  currentMinutes,
) {
  const eventDayIndex = timelineDates.indexOf(event.date);

  // Events outside the visible date range are not displayed.
  if (eventDayIndex === -1) return null;

  // Today's timeline begins at the current time.
  // All later days begin at midnight.
  const firstDayStart =
    timelineStartDate === getTodayDate() ? currentMinutes : 0;

  const timelineStartGlobal = firstDayStart;
  const eventStartGlobal = eventDayIndex * 1440 + event.startMin;
  const eventEndGlobal = eventStartGlobal + Math.max(0, event.durationMinutes);

  // Ignore events that have completely finished before the visible timeline.
  const visibleStart = Math.max(eventStartGlobal, timelineStartGlobal);
  const visibleEnd = Math.min(eventEndGlobal, timelineDates.length * 1440);

  if (visibleEnd <= visibleStart) return null;

  const left = (visibleStart - timelineStartGlobal) * PIXELS_PER_MINUTE;
  const width = (visibleEnd - visibleStart) * PIXELS_PER_MINUTE;

  return {
    left,
    width: Math.max(width, 85),
  };
}
