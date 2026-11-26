/** Calculate the displayed ticket price for a movie. */
export function calculateDisplayPrice(movie) {
  if (!movie) return null;

  const originalPrice = Number(movie.original_price);
  if (!Number.isFinite(originalPrice) || originalPrice <= 0) return null;

  const originalCents = Math.round(originalPrice * 100);
  const increaseEnabled = movie.price_increase_enabled === true;
  const finalCents = increaseEnabled
    ? Math.round((originalCents * 115) / 100)
    : originalCents;

  return {
    original: originalCents / 100,
    final: finalCents / 100,
    increaseEnabled,
  };
}

export function getDatePart(value) {
  return String(value).slice(0, 10);
}

export function getTimePart(value) {
  return String(value).slice(0, 5);
}

export function formatEndTime(value) {
  if (!value) return "";
  const match = String(value).match(/(\d{2}):(\d{2})(?::\d{2})?$/);
  return match ? `${match[1]}:${match[2]}` : "";
}

export function formatDateHeading(dateString) {
  const date = new Date(`${dateString}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;

  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
