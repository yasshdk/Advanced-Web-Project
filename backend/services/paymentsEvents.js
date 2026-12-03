const { google } = require("googleapis");
const crypto = require("crypto");

const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const SHEET_NAME = "Payments";

async function logPaymentEvent(payment) {
  try {
    if (!SHEET_ID) {
      throw new Error("GOOGLE_SHEET_ID is missing");
    }

    const auth = new google.auth.GoogleAuth({
      keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });

    const sheets = google.sheets({ version: "v4", auth });

    // Avoid logging the same Stripe event twice.
    const stripeEventId = payment.stripeEventId || "";

    if (stripeEventId) {
      const existing = await sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: `${SHEET_NAME}!A2:A`,
      });

      const existingIds = (existing.data.values || []).flat();

      if (existingIds.includes(stripeEventId)) {
        console.log(`Stripe event already logged: ${stripeEventId}`);
        return;
      }
    }

    const row = [
      stripeEventId || crypto.randomUUID(),
      new Date().toISOString(),
      payment.bookingId || "",
      payment.customerEmail || "",
      payment.amount ?? "",
      payment.currency || "eur",
      payment.paymentStatus || "",
      "Stripe",
      payment.transactionId || "",
      payment.refundAmount ?? "",
      payment.failureReason || "",
      process.env.NODE_ENV || "development",
      payment.details || "",
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: `${SHEET_NAME}!A:M`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [row],
      },
    });

    console.log(`Stripe payment event logged: ${payment.paymentStatus}`);
  } catch (error) {
    // Google Sheets failures must never interrupt Stripe payment processing.
    console.error("Google Sheets payment logging failed:", error.message);
  }
}

module.exports = { logPaymentEvent };
