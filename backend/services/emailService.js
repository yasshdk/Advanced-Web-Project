const nodemailer = require("nodemailer");

// Check if we are running in a production environment
const isProduction = process.env.NODE_ENV === "production";

const { sendEmailEvent } = require("./emailEvents");
const {
  generatePrivateScreeningInvoicePdf,
} = require("./privateScreeningInvoicePdf");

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
      subject,
      htmlContent,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errorText}`);
  }

  // Capture Brevo's response
  const result = await response.json();

  return {
    messageId: result.messageId || null,
    provider: "brevo",
  };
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

  const subject = "🎬 Your Rio Cinema Booking Confirmation!";

  let result;

  if (isProduction) {
    result = await sendViaBrevoApi({
      to: customerEmail,
      subject,
      htmlContent,
    });
  } else {
    const mailResult = await transporter.sendMail({
      from: `"Rio Cinema" <${senderEmail}>`,
      to: customerEmail,
      subject,
      html: htmlContent,
    });

    result = {
      messageId: mailResult.messageId,
      provider: "mailpit",
    };
  }

  // Log email event to Google Sheets
  await sendEmailEvent({
    eventType: "email.sent",
    provider: result.provider,
    to: customerEmail,
    subject,
    messageId: result.messageId,
    bookingIds: bookings.map((b) => b.id).filter(Boolean),
    status: "accepted",
  });
}

/**
 * Sends a refund notification email when a race condition occurs.
 */
async function sendRefundNoticeEmail(customerEmail) {
  const subject = "⚠️ Rio Cinema: Booking Notice & Automatic Refund";

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
      <h2 style="color: #d9534f;">Seat Already Booked</h2>
      <p>We're sorry, but the seat you selected was just booked by another customer milliseconds before your payment finished processing.</p>
      <p>Our system has automatically triggered a <strong>full refund</strong> back to your payment method. You should see funds returned shortly.</p>
      <p>Please feel free to choose another seat for your screening!</p>
    </div>
  `;

  let result;

  if (isProduction) {
    result = await sendViaBrevoApi({
      to: customerEmail,
      subject,
      htmlContent,
    });
  } else {
    const mailResult = await transporter.sendMail({
      from: `"Rio Cinema Support" <${senderEmail}>`,
      to: customerEmail,
      subject,
      html: htmlContent,
    });

    result = {
      messageId: mailResult.messageId,
      provider: "mailpit",
    };
  }

  await sendEmailEvent({
    eventType: "email.refund_notice",
    provider: result.provider,
    to: customerEmail,
    subject,
    messageId: result.messageId,
    status: "accepted",
  });
}

async function sendPrivateScreeningInvoiceEmail(invoice, screening) {
  const customerEmail = screening.email;

  if (!customerEmail) {
    throw new Error("Customer email address is missing.");
  }

  const pdfBuffer = await generatePrivateScreeningInvoicePdf(
    invoice,
    screening,
  );

  const subject = `Rio Cinema Invoice ${invoice.invoice_number}`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
      <h2 style="color: #fd7e14;">Rio Cinema – Private Screening Invoice</h2>

      <p>Hello ${screening.contact_person || "Customer"},</p>

      <p>
        Please find your private screening invoice attached as a PDF.
      </p>

      <p>
        <strong>Invoice number:</strong> ${invoice.invoice_number}<br>
        <strong>Total:</strong> ${Number(invoice.total_amount).toFixed(2)} EUR<br>
        <strong>Due date:</strong> ${invoice.due_date}
      </p>

      <p>Thank you for choosing Rio Cinema!</p>
    </div>
  `;

  let result;

  const attachment = {
    filename: `Rio-Cinema-Invoice-${invoice.invoice_number}.pdf`,
    content: pdfBuffer,
    contentType: "application/pdf",
  };

  if (isProduction) {
    const apiKey = process.env.BREVO_PASS || process.env.BREVO_API_KEY;

    if (!apiKey) {
      throw new Error("Brevo API key is missing.");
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
        to: [{ email: customerEmail }],
        subject,
        htmlContent,
        attachment: [
          {
            name: attachment.filename,
            content: pdfBuffer.toString("base64"),
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Brevo API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();

    result = {
      messageId: data.messageId || null,
      provider: "brevo",
    };
  } else {
    const mailResult = await transporter.sendMail({
      from: `"Rio Cinema" <${senderEmail}>`,
      to: customerEmail,
      subject,
      html: htmlContent,
      attachments: [attachment],
    });

    result = {
      messageId: mailResult.messageId,
      provider: "mailpit",
    };
  }

  await sendEmailEvent({
    eventType: "email.private_screening_invoice",
    provider: result.provider,
    to: customerEmail,
    subject,
    messageId: result.messageId,
    status: "accepted",
  });

  return result;
}

async function sendPrivateScreeningConfirmationEmail(screening) {
  const customerEmail = screening.email;

  if (!customerEmail) {
    throw new Error("Customer email address is missing.");
  }

  const escapeHtml = (value) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const date = screening.admin_selected_date || screening.preferred_date;
  const time =
    screening.admin_selected_start_time || screening.preferred_start_time;

  const subject = "Rio Cinema – Your Private Screening Is Confirmed!";

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
      <h2 style="color: #fd7e14;">Your Private Screening Is Confirmed!</h2>

      <p>Hello ${escapeHtml(screening.contact_person || "Customer")},</p>

      <p>
        Thank you for choosing Rio Cinema. Your private screening booking
        has been confirmed, and we have recorded your payment.
      </p>

      <h3>Screening details</h3>

      <ul>
        <li><strong>Movie:</strong> ${escapeHtml(screening.requested_movie_title || "Not specified")}</li>
        <li><strong>Location:</strong> ${escapeHtml(screening.location || "Not specified")}</li>
        <li><strong>Auditorium:</strong> ${escapeHtml(screening.auditorium_name || screening.auditorium_id || "Not specified")}</li>
        <li><strong>Date:</strong> ${escapeHtml(date || "Not specified")}</li>
        <li><strong>Start time:</strong> ${escapeHtml(time || "Not specified")}</li>
        <li><strong>Guests:</strong> ${escapeHtml(screening.guest_count || "Not specified")}</li>
      </ul>

      <p>We look forward to welcoming you to Rio Cinema!</p>

      <p>Kind regards,<br />Rio Cinema Team</p>
    </div>
  `;

  let result;

  if (isProduction) {
    result = await sendViaBrevoApi({
      to: customerEmail,
      subject,
      htmlContent,
    });
  } else {
    const mailResult = await transporter.sendMail({
      from: `"Rio Cinema" <${senderEmail}>`,
      to: customerEmail,
      subject,
      html: htmlContent,
    });

    result = {
      messageId: mailResult.messageId,
      provider: "mailpit",
    };
  }

  await sendEmailEvent({
    eventType: "email.private_screening_confirmation",
    provider: result.provider,
    to: customerEmail,
    subject,
    messageId: result.messageId,
    status: "accepted",
  });

  return result;
}

module.exports = {
  sendBookingConfirmationEmail,
  sendRefundNoticeEmail,
  sendPrivateScreeningInvoiceEmail,
  sendPrivateScreeningConfirmationEmail,
};
