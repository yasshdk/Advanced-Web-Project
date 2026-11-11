// services/emailService.js
const nodemailer = require("nodemailer");

// Check if we are running in a production environment
const isProduction = process.env.NODE_ENV === "production";

// Dynamically create the transporter based on the environment
const transporter = nodemailer.createTransport(
  isProduction
    ? {
        // --- PRODUCTION CONFIGURATION (Brevo) ---
        host: process.env.BREVO_HOST || "smtp-relay.brevo.com",
        port: parseInt(process.env.BREVO_PORT || "587", 10),
        secure: false, // false for port 587 (uses STARTTLS), true for port 465
        auth: {
          user: process.env.BREVO_USER, // Your Brevo account email / login
          pass: process.env.BREVO_PASS, // Your Brevo SMTP / Master API Key
        },
      }
    : {
        // --- LOCAL DEVELOPMENT CONFIGURATION (Mailpit) ---
        host: "mailpit", // Matches the docker-compose service container name
        port: 1025, // Mailpit SMTP mock port
        secure: false,
        auth: {
          user: "",
          pass: "",
        },
      },
);

// Fallback to your verified Brevo email or default local testing email
const senderEmail = process.env.BREVO_SENDER_EMAIL || "tickets@riocinema.fi";

/**
 * Sends a movie ticket booking confirmation email.
 */
async function sendBookingConfirmationEmail(customerEmail, bookingDetails) {
  const mailOptions = {
    from: `"Rio Cinema" <${senderEmail}>`,
    to: customerEmail,
    subject: "🎬 Your Rio Cinema Booking Confirmation!",
    html: `
      <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
        <h2 style="color: #f0ad4e;">Booking Confirmed! 🎉</h2>
        <p>Thank you for booking with Rio Cinema. Here are your ticket details:</p>
        <ul>
          <li><strong>Showtime ID:</strong> ${bookingDetails.showtime_id}</li>
          <li><strong>Seat Number:</strong> #${bookingDetails.seat_number}</li>
          <li><strong>Booking ID:</strong> #${bookingDetails.id}</li>
        </ul>
        <p>Enjoy your movie experience!</p>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
}

/**
 * Sends a refund notification email when a race condition occurs.
 */
async function sendRefundNoticeEmail(customerEmail) {
  const mailOptions = {
    from: `"Rio Cinema Support" <${senderEmail}>`,
    to: customerEmail,
    subject: "⚠️ Rio Cinema: Booking Notice & Automatic Refund",
    html: `
      <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
        <h2 style="color: #d9534f;">Seat Already Booked</h2>
        <p>We're sorry, but the seat you selected was just booked by another customer milliseconds before your payment finished processing.</p>
        <p>Our system has automatically triggered a <strong>full refund</strong> back to your payment method. You should see funds returned shortly.</p>
        <p>Please feel free to choose another seat for your screening!</p>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
}

module.exports = {
  sendBookingConfirmationEmail,
  sendRefundNoticeEmail,
};
