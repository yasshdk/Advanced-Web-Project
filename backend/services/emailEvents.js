const { google } = require("googleapis");
const crypto = require("crypto");

const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const SHEET_NAME = process.env.GOOGLE_SHEET_TAB || "Sheet1";

async function sendEmailEvent(event) {
  try {
    if (!SHEET_ID) {
      throw new Error("GOOGLE_SHEET_ID is missing");
    }

    const auth = new google.auth.GoogleAuth({
      keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });

    const sheets = google.sheets({ version: "v4", auth });

    const row = [
      crypto.randomUUID(),
      new Date().toISOString(),
      process.env.NODE_ENV || "development",
      event.provider || "",
      event.eventType || "",
      event.to || "",
      event.subject || "",
      event.messageId || "",
      event.status || "",
      (event.bookingIds || []).join(", "),
      event.details || "",
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: `${SHEET_NAME}!A:K`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [row],
      },
    });

    console.log("Email event logged to Google Sheets:", event.eventType);
  } catch (error) {
    // Logging failures must never interrupt email sending or booking.
    console.error("Google Sheets email logging failed:", error.message);
  }
}

async function getEmailEvents(page = 1, limit = 10) {
  if (!SHEET_ID) {
    throw new Error("GOOGLE_SHEET_ID is missing");
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const sheets = google.sheets({ version: "v4", auth });

  // Read ALL existing email records from Google Sheets.
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${SHEET_NAME}!A2:K`,
  });

  const rows = response.data.values || [];

  // Convert spreadsheet rows into email events.
  const allEvents = rows.map((row) => ({
    eventId: row[0] || "",
    timestamp: row[1] || "",
    environment: row[2] || "",
    provider: row[3] || "",
    event: row[4] || "",
    recipient: row[5] || "",
    subject: row[6] || "",
    messageId: row[7] || "",
    status: row[8] || "",
    bookingId: row[9] || "",
    details: row[10] || "",
  }));

  // Newest email events first.
  const events = [...allEvents].reverse();

  // BUILD CUSTOMER MAILING LIST FROM ALL SHEET ROWS.
  // Email addresses are read from column F (recipient).
  const contacts = new Map();

  allEvents.forEach((event) => {
    // Support multiple recipients separated by commas or semicolons.
    const recipients = event.recipient
      .split(/[;,]/)
      .map((email) => email.trim())
      .filter(Boolean);

    recipients.forEach((email) => {
      const normalizedEmail = email.toLowerCase();

      // Ignore empty or invalid-looking email values.
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return;
      }

      const existing = contacts.get(normalizedEmail);

      if (!existing) {
        contacts.set(normalizedEmail, {
          email: normalizedEmail,
          lastEmailDate: event.timestamp,
          emailCount: 1,
        });
      } else {
        existing.emailCount += 1;

        if (
          event.timestamp &&
          (!existing.lastEmailDate ||
            new Date(event.timestamp) > new Date(existing.lastEmailDate))
        ) {
          existing.lastEmailDate = event.timestamp;
        }
      }
    });
  });

  // Most recently contacted addresses first.
  const mailingList = Array.from(contacts.values()).sort(
    (a, b) => new Date(b.lastEmailDate || 0) - new Date(a.lastEmailDate || 0),
  );

  // EMAIL HISTORY PAGINATION.
  const total = events.length;
  const start = (page - 1) * limit;

  const accepted = events.filter(
    (event) => event.status.toLowerCase() === "accepted",
  ).length;

  const failed = events.filter(
    (event) => event.status.toLowerCase() === "failed",
  ).length;

  // EMAIL STATISTICS.
  const countBy = (field) => {
    const counts = {};

    events.forEach((event) => {
      const key = event[field] || "Unknown";
      counts[key] = (counts[key] || 0) + 1;
    });

    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
    }));
  };

  console.log(
    `Email monitoring: ${events.length} events, ${mailingList.length} unique contacts`,
  );

  return {
    events: events.slice(start, start + limit),

    // All unique email addresses, not just the current page.
    mailingList,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },

    stats: {
      total,
      accepted,
      failed,
      successRate: total ? Math.round((accepted / total) * 100) : 0,
      byEvent: countBy("event"),
      byProvider: countBy("provider"),
    },
  };
}

module.exports = {
  sendEmailEvent,
  getEmailEvents,
};
