const nodemailer = require("nodemailer");

// Check if we are running in a production environment
const isProduction = process.env.NODE_ENV === "production";

// Setup local Mailpit transporter only for development
const transporter = !isProduction
  ? nodemailer.createTransport({
      host: "mailpit", // Matches the docker-compose service container name
      port: 1025, // Mailpit SMTP mock port
      secure: false,
      auth: {
        user: "",
        pass: "",
      },
    })
  : null;

// Fallback sender email address
const senderEmail = process.env.BREVO_SENDER_EMAIL || "tickets@riocinema.fi";

/**
 * Helper function to send emails via Brevo's HTTP API in production (Port 443 - bypasses Render SMTP blocks)
 */
async function sendViaBrevoApi({ to, subject, htmlContent }) {
  const apiKey = process.env.BREVO_PASS || process.env.BREVO_API_KEY;

  if (!apiKey) {
    throw new Error(
      "Brevo API key (BREVO_PASS or BREVO_API_KEY) is missing in environment variables.",
    );
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: "Rio Cinema", email: senderEmail },
      to: [{ email: to }],
      subject: subject,
      htmlContent: htmlContent,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errorText}`);
  }
}

/**
 * Sends a movie ticket booking confirmation email.
 */

async function sendBookingConfirmationEmail(customerEmail, bookingDetails) {
  // Normalize to an array in case a single booking object or an array of bookings is passed
  const bookings = Array.isArray(bookingDetails)
    ? bookingDetails
    : [bookingDetails];
  const firstBooking = bookings[0] || {};

  // Extract all seat numbers (supports seat_number, seatNumber, or an existing seat_numbers array)
  const seatsList = firstBooking.seat_numbers
    ? firstBooking.seat_numbers.join(", #")
    : bookings
        .map((b) => b.seat_number ?? b.seatNumber)
        .filter(Boolean)
        .join(", #");

  const bookingIds = bookings
    .map((b) => b.id)
    .filter(Boolean)
    .join(", #");

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
      <h2 style="color: #f0ad4e;">Booking Confirmed! 🎉</h2>
      <p>Thank you for booking with Rio Cinema. Here are your ticket details:</p>
      <ul>
        <li><strong>Showtime ID:</strong> ${firstBooking.showtime_id ?? firstBooking.showtimeId ?? "N/A"}</li>
        <li><strong>Seat Number(s):</strong> #${seatsList || "N/A"}</li>
        <li><strong>Booking ID(s):</strong> #${bookingIds || "N/A"}</li>
      </ul>
      <p>Enjoy your movie experience!</p>
    </div>
  `;

  if (isProduction) {
    await sendViaBrevoApi({
      to: customerEmail,
      subject: "🎬 Your Rio Cinema Booking Confirmation!",
      htmlContent,
    });
  } else {
    await transporter.sendMail({
      from: `"Rio Cinema" <${senderEmail}>`,
      to: customerEmail,
      subject: "🎬 Your Rio Cinema Booking Confirmation!",
      html: htmlContent,
    });
  }
}

/**
 * Sends a refund notification email when a race condition occurs.
 */
async function sendRefundNoticeEmail(customerEmail) {
  const htmlContent = `
    <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
      <h2 style="color: #d9534f;">Seat Already Booked</h2>
      <p>We're sorry, but the seat you selected was just booked by another customer milliseconds before your payment finished processing.</p>
      <p>Our system has automatically triggered a <strong>full refund</strong> back to your payment method. You should see funds returned shortly.</p>
      <p>Please feel free to choose another seat for your screening!</p>
    </div>
  `;

  if (isProduction) {
    await sendViaBrevoApi({
      to: customerEmail,
      subject: "⚠️ Rio Cinema: Booking Notice & Automatic Refund",
      htmlContent,
    });
  } else {
    await transporter.sendMail({
      from: `"Rio Cinema Support" <${senderEmail}>`,
      to: customerEmail,
      subject: "⚠️ Rio Cinema: Booking Notice & Automatic Refund",
      html: htmlContent,
    });
  }
}

module.exports = {
  sendBookingConfirmationEmail,
  sendRefundNoticeEmail,
};
