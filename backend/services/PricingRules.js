const PRICE_INCREASE_PERCENTAGE = 15;

function calculateTicketPrice(originalPrice, increaseEnabled = false) {
  const parsedPrice = Number(originalPrice);

  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
    throw new Error("Original ticket price must be greater than zero.");
  }

  if (parsedPrice > 99999999.99) {
    throw new Error("Ticket price is too high.");
  }

  if (typeof increaseEnabled !== "boolean") {
    throw new Error("Price increase setting must be true or false.");
  }

  // Convert to cents first to avoid floating-point rounding errors.
  const originalCents = Math.round(parsedPrice * 100);

  const finalCents = increaseEnabled
    ? Math.ceil((originalCents * (100 + PRICE_INCREASE_PERCENTAGE)) / 10000) *
      100
    : Math.ceil(originalCents / 100) * 100;

  return {
    originalPrice: originalCents / 100,
    increaseEnabled,
    increasePercentage: increaseEnabled ? PRICE_INCREASE_PERCENTAGE : 0,
    finalPrice: finalCents / 100,
  };
}

// Get the standard adult ticket price from the database.
async function getBaseTicketPrice(db) {
  const result = await db.query(
    `SELECT standard_ticket_price
     FROM public.business_rules
     WHERE id = 1`,
  );

  if (result.rowCount !== 1) {
    throw new Error("Business ticket pricing rules not found.");
  }

  const basePrice = Number(result.rows[0].standard_ticket_price);

  if (!Number.isFinite(basePrice) || basePrice <= 0) {
    throw new Error("Invalid standard ticket price.");
  }

  return basePrice;
}

module.exports = {
  calculateTicketPrice,
  getBaseTicketPrice,
  PRICE_INCREASE_PERCENTAGE,
};
