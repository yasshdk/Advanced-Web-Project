const express = require("express");
const {
  createPrivateScreeningRequest,
  getAllPrivateScreeningRequests,
  getEligibleEarlyPrivateScreeningRequests,
  updatePrivateScreeningStatus,
  createPrivateScreeningInvoice,
  getPrivateScreeningInvoice,
  markPrivateScreeningInvoicePaid,
} = require("../models/privateScreening");

const {
  sendPrivateScreeningInvoiceEmail,
  sendPrivateScreeningConfirmationEmail,
} = require("../services/emailService");

module.exports = function (pool) {
  const router = express.Router();

  // --- ADMIN-ONLY MIDDLEWARE ---
  const requireAdmin = (req, res, next) => {
    if (req.session && req.session.userId && req.session.role === "admin") {
      return next();
    }
    return res
      .status(403)
      .json({ message: "Forbidden: Admin access required" });
  };

  /**
   * @openapi
   * /api/private-screenings/requests:
   *   post:
   *     summary: Submit a private screening request
   *     description: >
   *       Submits a private or corporate screening request.
   *       Normal requests must be at least 15 days in advance.
   *       Customers may alternatively request an earlier date,
   *       in which case the cinema will contact them to arrange it.
   *     tags:
   *       - Private Screenings
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - auditoriumId
   *               - movieId
   *               - requestedMovieTitle
   *               - preferredStartTime
   *               - guestCount
   *               - companyName
   *               - contactPerson
   *               - email
   *               - phone
   *               - location
   *               - yTunnus
   *               - cateringType
   *             properties:
   *               auditoriumId:
   *                 type: string
   *                 description: Selected auditorium identifier.
   *               movieId:
   *                 type: integer
   *                 description: TMDB ID of the selected active movie.
   *                 example: 1400837
   *               requestedMovieTitle:
   *                 type: string
   *                 example: Other Mommy
   *               preferredDate:
   *                 type: string
   *                 format: date
   *                 nullable: true
   *                 description: >
   *                   Preferred date in YYYY-MM-DD format.
   *                   Required unless earlyDateRequested is true.
   *               preferredStartTime:
   *                 type: string
   *                 description: Preferred start time, HH:MM.
   *                 example: "18:00"
   *               guestCount:
   *                 type: integer
   *                 minimum: 20
   *                 maximum: 200
   *                 description: Number of guests. Must not exceed auditorium capacity.
   *               companyName:
   *                 type: string
   *               contactPerson:
   *                 type: string
   *               email:
   *                 type: string
   *                 format: email
   *               phone:
   *                 type: string
   *               location:
   *                 type: string
   *                 enum:
   *                   - Oulu
   *                   - Tampere
   *               yTunnus:
   *                 type: string
   *                 pattern: '^\d{7}-\d$'
   *                 example: "1234567-8"
   *                 description: Finnish Business ID.
   *               cateringType:
   *                 type: string
   *                 enum:
   *                   - none
   *                   - refreshments
   *                   - buffet
   *                   - custom
   *                 description: >
   *                   none = no catering,
   *                   refreshments = popcorn, sweets and soft drinks,
   *                   buffet = savoury and sweet food,
   *                   custom = customer describes requirements in additionalNotes.
   *               earlyDateRequested:
   *                 type: boolean
   *                 default: false
   *                 description: >
   *                   Set true if the customer wants to request a date
   *                   earlier than 14 days from today.
   *               additionalNotes:
   *                 type: string
   *                 nullable: true
   *                 description: Catering preferences, allergies, dietary requirements and other requests.
   *     responses:
   *       201:
   *         description: Private screening request submitted successfully.
   *       400:
   *         description: Invalid or missing request information.
   *       500:
   *         description: Server error while submitting the request.
   */
  router.post("/requests", async (req, res) => {
    try {
      const {
        auditoriumId,
        movieId,
        requestedMovieTitle,
        preferredDate,
        preferredStartTime,
        guestCount,
        companyName,
        contactPerson,
        email,
        phone,
        location,
        yTunnus,
        cateringType,
        earlyDateRequested,
        additionalNotes,
      } = req.body;

      // Check required fields.
      const requiredFields = [
        auditoriumId,
        requestedMovieTitle,
        preferredStartTime,
        guestCount,
        companyName,
        contactPerson,
        email,
        phone,
        location,
        yTunnus,
        cateringType,
      ];

      if (
        requiredFields.some(
          (field) =>
            field === undefined ||
            field === null ||
            String(field).trim() === "",
        )
      ) {
        return res.status(400).json({
          message: "Please fill in all required fields.",
        });
      }

      // Validate movie ID.
      const numericMovieId = Number(movieId);

      if (
        movieId === undefined ||
        movieId === null ||
        String(movieId).trim() === "" ||
        !Number.isSafeInteger(numericMovieId) ||
        numericMovieId <= 0
      ) {
        return res.status(400).json({
          message: "Please select a valid movie.",
        });
      }

      // Check that the selected movie exists and is active.
      const movieResult = await pool.query(
        `SELECT tmdb_id, title
         FROM public.movies
         WHERE tmdb_id = $1
           AND is_active = TRUE`,
        [numericMovieId],
      );

      if (movieResult.rows.length === 0) {
        return res.status(400).json({
          message: "Selected movie does not exist or is not available.",
        });
      }

      // Validate email.
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return res.status(400).json({
          message: "Please provide a valid email address.",
        });
      }

      // Validate guest count.
      const guests = Number(guestCount);

      if (!Number.isInteger(guests) || guests < 20 || guests > 200) {
        return res.status(400).json({
          message: "Guest count must be between 20 and 200.",
        });
      }

      // Validate earlier-date option.
      if (
        earlyDateRequested !== undefined &&
        typeof earlyDateRequested !== "boolean"
      ) {
        return res.status(400).json({
          message: "Invalid earlier-date request value.",
        });
      }

      const isEarlyRequest = earlyDateRequested === true;

      // Validate date for normal requests.
      if (!isEarlyRequest) {
        if (
          typeof preferredDate !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)
        ) {
          return res.status(400).json({
            message: "Please select a valid preferred date.",
          });
        }

        const requestedDate = new Date(`${preferredDate}T00:00:00.000Z`);

        if (
          Number.isNaN(requestedDate.getTime()) ||
          requestedDate.toISOString().slice(0, 10) !== preferredDate
        ) {
          return res.status(400).json({
            message: "Invalid preferred date.",
          });
        }

        // Calculate the minimum date using the server's UTC calendar date.
        const today = new Date();
        const minimumDate = new Date(
          Date.UTC(
            today.getUTCFullYear(),
            today.getUTCMonth(),
            today.getUTCDate() + 15,
          ),
        );

        if (requestedDate < minimumDate) {
          return res.status(400).json({
            message: "Please request a date at least 15 days in advance.",
          });
        }
      }

      // Validate start time.
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredStartTime)) {
        return res.status(400).json({
          message: "Invalid start time.",
        });
      }

      // Validate location.
      if (!["Oulu", "Tampere"].includes(location)) {
        return res.status(400).json({
          message: "Please select Oulu or Tampere.",
        });
      }

      // Validate catering type.
      const validCateringTypes = ["none", "refreshments", "buffet", "custom"];

      if (!validCateringTypes.includes(cateringType)) {
        return res.status(400).json({
          message: "Please select a valid catering option.",
        });
      }

      // Validate Finnish Business ID format.
      if (!/^\d{7}-\d$/.test(yTunnus.trim())) {
        return res.status(400).json({
          message: "Please enter Y-tunnus in the format 1234567-8.",
        });
      }

      // Prepare request data for the model.
      const requestData = {
        auditoriumId,
        movieId: numericMovieId,
        requestedMovieTitle: requestedMovieTitle.trim(),
        preferredDate: isEarlyRequest ? null : preferredDate,
        preferredStartTime,
        guestCount: guests,
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        phone: phone.trim(),
        location,
        yTunnus: yTunnus.trim(),
        cateringType,
        earlyDateRequested: isEarlyRequest,
        additionalNotes:
          typeof additionalNotes === "string" ? additionalNotes.trim() : "",
      };

      const newRequest = await createPrivateScreeningRequest(pool, requestData);

      return res.status(201).json({
        message: "Private screening request submitted successfully.",
        request: newRequest,
      });
    } catch (error) {
      console.error("Private screening request error:", error);

      return res.status(error.status || 500).json({
        message: error.status
          ? error.message
          : "An error occurred while submitting your request.",
      });
    }
  });

  /**
   * @openapi
   * /api/private-screenings/admin/requests:
   *   get:
   *     summary: Get all private screening requests (Admin)
   *     description: Retrieves all submitted private screening requests. Requires administrator authentication.
   *     tags:
   *       - Private Screenings
   *     responses:
   *       200:
   *         description: Successfully retrieved list of private screening requests.
   *       401:
   *         description: Unauthorized - User is not logged in.
   *       403:
   *         description: Forbidden - User does not have administrator privileges.
   *       500:
   *         description: Server error while fetching private screening requests.
   */
  router.get("/admin/requests", requireAdmin, async (req, res) => {
    try {
      const requests = await getAllPrivateScreeningRequests(pool);
      return res.json(requests);
    } catch (error) {
      console.error("Error fetching admin private screenings:", error);
      return res
        .status(500)
        .json({ message: "Failed to fetch private screening requests." });
    }
  });

  /**
   * @openapi
   * /api/private-screenings/admin/eligible-early-requests:
   *   get:
   *     summary: Get eligible early-date private screening requests
   *     description: >
   *       Retrieves early-date private screening requests that are still
   *       pending, have a paid invoice, and do not yet have an associated
   *       showtime. These requests can be selected when an administrator
   *       creates a private showtime in the scheduler.
   *     tags:
   *       - Private Screenings
   *     security:
   *       - cookieAuth: []
   *     responses:
   *       200:
   *         description: Eligible early-date requests retrieved successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 requests:
   *                   type: array
   *                   items:
   *                     type: object
   *                     properties:
   *                       id:
   *                         type: integer
   *                         example: 9
   *                       company_name:
   *                         type: string
   *                         example: Lester OY
   *                       contact_person:
   *                         type: string
   *                         example: John Smith
   *                       requested_movie_title:
   *                         type: string
   *                         example: Other Mommy
   *                       movie_id:
   *                         type: integer
   *                         example: 1400837
   *                       auditorium_id:
   *                         type: string
   *                         example: OULU-1
   *                       screening_date:
   *                         type: string
   *                         format: date
   *                         example: "2026-12-03"
   *                       screening_time:
   *                         type: string
   *                         example: "18:00"
   *       401:
   *         description: Authentication required.
   *       403:
   *         description: Forbidden - administrator access required.
   *       500:
   *         description: Failed to retrieve eligible requests.
   */
  router.get(
    "/admin/eligible-early-requests",
    requireAdmin,
    async (req, res) => {
      try {
        const requests = await getEligibleEarlyPrivateScreeningRequests(pool);

        return res.json({ requests });
      } catch (error) {
        console.error(
          "Error fetching eligible early screening requests:",
          error,
        );

        return res.status(500).json({
          message: "Failed to fetch eligible private screening requests.",
        });
      }
    },
  );

  /**
   * @openapi
   * /api/private-screenings/admin/requests/{id}/status:
   *   patch:
   *     summary: Update a private screening request status
   *     description: >
   *       Approves, rejects, or cancels a private screening request.
   *       Approval is only possible after the associated invoice has been paid.
   *       When approval succeeds, the booking is confirmed in the database
   *       before a confirmation email is sent to the customer.
   *       If the email fails, the booking remains confirmed and
   *       confirmationEmailSent is returned as false.
   *     tags:
   *       - Private Screenings
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *           minimum: 1
   *         description: Private screening request ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - status
   *             properties:
   *               status:
   *                 type: string
   *                 enum:
   *                   - approved
   *                   - rejected
   *                   - cancelled
   *                 example: approved
   *               adminNotes:
   *                 type: string
   *                 nullable: true
   *                 example: Booking confirmed after payment.
   *               movieId:
   *                 type: integer
   *                 nullable: true
   *                 description: Optional movie ID. The request's saved movie is used if omitted.
   *                 example: 1400837
   *               privatePrice:
   *                 type: number
   *                 minimum: 0
   *                 nullable: true
   *                 description: Optional per-ticket showtime price. This is separate from the total private screening invoice amount.
   *                 example: 12.50
   *               adminSelectedDate:
   *                 type: string
   *                 format: date
   *                 nullable: true
   *                 description: Optional administrator-selected screening date.
   *               adminSelectedStartTime:
   *                 type: string
   *                 nullable: true
   *                 description: Optional administrator-selected start time in HH:MM format.
   *     responses:
   *       200:
   *         description: Request status updated successfully.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: Request status updated successfully.
   *                 request:
   *                   type: object
   *                   description: Updated private screening request.
   *                 confirmationEmailSent:
   *                   type: boolean
   *                   description: Whether the booking confirmation email was accepted by the email provider. False for non-approval updates or email failures.
   *                   example: true
   *       400:
   *         description: Invalid request ID or status.
   *       403:
   *         description: Administrator access required.
   *       404:
   *         description: Private screening request not found.
   *       409:
   *         description: Invoice is unpaid or the auditorium already has a screening scheduled during that time.
   *       500:
   *         description: Server error while updating the request.
   */
  router.patch("/admin/requests/:id/status", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { status, adminNotes, movieId, privatePrice } = req.body;

      const validStatuses = ["approved", "rejected", "cancelled"];

      // Validate request ID.
      if (
        !/^\d+$/.test(id) ||
        !Number.isSafeInteger(Number(id)) ||
        Number(id) <= 0
      ) {
        return res.status(400).json({
          message: "Invalid request ID.",
        });
      }

      // Validate status.
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          message: "Invalid status value.",
        });
      }

      const { adminSelectedDate, adminSelectedStartTime } = req.body;

      // Update the request and commit the database transaction first.
      const updatedRequest = await updatePrivateScreeningStatus(
        pool,
        Number(id),
        status,
        adminNotes,
        movieId,
        privatePrice,
        adminSelectedDate,
        adminSelectedStartTime,
      );

      // Send the confirmation email only after successful approval.
      let confirmationEmailSent = false;

      if (status === "approved") {
        try {
          const emailResult =
            await sendPrivateScreeningConfirmationEmail(updatedRequest);

          confirmationEmailSent = true;

          console.log(
            `Private screening confirmation email sent for request #${id}:`,
            emailResult.messageId,
          );
        } catch (emailError) {
          // The booking remains confirmed even if email delivery fails.
          console.error(
            `Booking #${id} was confirmed, but its confirmation email failed:`,
            emailError,
          );
        }
      }

      return res.status(200).json({
        message: "Request status updated successfully.",
        request: updatedRequest,
        confirmationEmailSent,
      });
    } catch (error) {
      console.error("Error updating screening request status:", {
        message: error.message,
        code: error.code,
        constraint: error.constraint,
        detail: error.detail,
      });

      // Handle PostgreSQL auditorium overlap constraint.
      if (error.code === "23P01") {
        return res.status(409).json({
          message:
            "This auditorium already has a screening scheduled during that time.",
        });
      }

      return res.status(error.status || 500).json({
        message: error.message || "Failed to update request status.",
      });
    }
  });

  /**
   * @openapi
   * /api/private-screenings/admin/requests/{id}/invoice:
   *   post:
   *     summary: Create an invoice for an approved private screening
   *     tags:
   *       - Private Screening Invoices
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - price
   *               - vatRate
   *               - dueDate
   *             properties:
   *               price:
   *                 type: number
   *                 minimum: 0
   *                 example: 250.00
   *               vatRate:
   *                 type: number
   *                 minimum: 0
   *                 example: 25.5
   *               dueDate:
   *                 type: string
   *                 format: date
   *                 example: "2027-01-15"
   *     responses:
   *       201:
   *         description: Invoice created successfully
   *       400:
   *         description: Invalid invoice information or screening is not approved
   *       403:
   *         description: Admin access required
   *       404:
   *         description: Screening request not found
   *       409:
   *         description: An invoice already exists
   */

  router.post("/admin/requests/:id/invoice", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;

      const { price, vatRate, dueDate, screeningDate, screeningTime } =
        req.body;

      if (
        !/^\d+$/.test(id) ||
        !Number.isSafeInteger(Number(id)) ||
        Number(id) <= 0
      ) {
        return res.status(400).json({ message: "Invalid request ID." });
      }

      const invoice = await createPrivateScreeningInvoice(
        pool,
        Number(id),
        price,
        vatRate,
        dueDate,
        screeningDate,
        screeningTime,
      );

      return res.status(201).json({
        message: "Invoice created successfully.",
        invoice,
      });
    } catch (error) {
      console.error("Error creating private screening invoice:", error);

      return res.status(error.status || 500).json({
        message: error.message || "Failed to create invoice.",
      });
    }
  });

  /**
   * @openapi
   * /api/private-screenings/admin/requests/{id}/invoice:
   *   get:
   *     summary: Get the invoice for a private screening request
   *     tags:
   *       - Private Screening Invoices
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Invoice retrieved successfully
   *       403:
   *         description: Admin access required
   *       404:
   *         description: Invoice not found
   */
  router.get("/admin/requests/:id/invoice", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;

      if (
        !/^\d+$/.test(id) ||
        !Number.isSafeInteger(Number(id)) ||
        Number(id) <= 0
      ) {
        return res.status(400).json({ message: "Invalid request ID." });
      }

      const invoice = await getPrivateScreeningInvoice(pool, Number(id));

      return res.json({ invoice });
    } catch (error) {
      console.error("Error fetching private screening invoice:", error);

      return res.status(error.status || 500).json({
        message: error.message || "Failed to fetch invoice.",
      });
    }
  });

  /**
   * @openapi
   * /api/private-screenings/admin/invoices/{invoiceId}/send:
   *   post:
   *     summary: Email an invoice PDF to the customer
   *     description: >
   *       Sends the invoice PDF attachment. The invoice is marked as sent
   *       only after the email provider accepts the message. Paid or already
   *       sent invoices cannot be sent again.
   *     tags:
   *       - Private Screening Invoices
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: invoiceId
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Email accepted by the email provider and invoice marked as sent
   *       403:
   *         description: Admin access required
   *       404:
   *         description: Invoice not found
   *       409:
   *         description: Invoice has already been sent or paid
   *       502:
   *         description: Email provider failed to accept the message
   */
  router.post(
    "/admin/invoices/:invoiceId/send",
    requireAdmin,
    async (req, res) => {
      const { invoiceId } = req.params;

      if (
        !/^\d+$/.test(invoiceId) ||
        !Number.isSafeInteger(Number(invoiceId)) ||
        Number(invoiceId) <= 0
      ) {
        return res.status(400).json({ message: "Invalid invoice ID." });
      }

      const client = await pool.connect();
      let transactionStarted = false;

      try {
        await client.query("BEGIN");
        transactionStarted = true;

        // Lock this invoice to prevent two admins sending it simultaneously.
        const invoiceResult = await client.query(
          `SELECT
             i.*,
             r.company_name,
             r.contact_person,
             r.email,
             r.phone,
             r.y_tunnus,
             r.requested_movie_title,
             r.location,
             r.status AS screening_status
           FROM public.private_screening_invoices i
           JOIN public.private_screening_requests r
             ON r.id = i.private_screening_request_id
           WHERE i.id = $1
           FOR UPDATE OF i`,
          [Number(invoiceId)],
        );

        if (invoiceResult.rows.length === 0) {
          await client.query("ROLLBACK");
          transactionStarted = false;
          return res.status(404).json({ message: "Invoice not found." });
        }

        const invoice = invoiceResult.rows[0];

        if (invoice.status !== "unsent") {
          await client.query("ROLLBACK");
          transactionStarted = false;

          return res.status(409).json({
            message: "This invoice has already been sent or paid.",
          });
        }

        // Send the PDF attachment to the customer's email address.
        const emailResult = await sendPrivateScreeningInvoiceEmail(
          invoice,
          invoice,
        );

        // Only mark the invoice as sent after the provider accepts the email.
        const updateResult = await client.query(
          `UPDATE public.private_screening_invoices
           SET status = 'sent',
               sent_at = CURRENT_TIMESTAMP,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
             AND status = 'unsent'
           RETURNING *`,
          [Number(invoiceId)],
        );

        if (updateResult.rows.length === 0) {
          throw new Error("Invoice status could not be updated.");
        }

        await client.query("COMMIT");
        transactionStarted = false;

        return res.status(200).json({
          message: "Invoice email accepted by the email provider.",
          invoice: updateResult.rows[0],
          email: {
            provider: emailResult.provider,
            messageId: emailResult.messageId,
          },
        });
      } catch (error) {
        if (transactionStarted) {
          try {
            await client.query("ROLLBACK");
          } catch (rollbackError) {
            console.error("Invoice send rollback failed:", rollbackError);
          }
        }

        console.error("Error sending private screening invoice:", error);

        return res.status(error.status || 502).json({
          message: error.message || "Failed to send invoice email.",
        });
      } finally {
        client.release();
      }
    },
  );

  /**
   * @openapi
   * /api/private-screenings/admin/invoices/{invoiceId}/paid:
   *   post:
   *     summary: Mark a private screening invoice as paid
   *     description: >
   *       Records payment for a previously sent private screening invoice.
   *       Only invoices with status 'sent' can be marked as paid.
   *       This does not confirm the private screening booking.
   *     tags:
   *       - Private Screening Invoices
   *     security:
   *       - cookieAuth: []
   *     parameters:
   *       - in: path
   *         name: invoiceId
   *         required: true
   *         description: ID of the private screening invoice
   *         schema:
   *           type: integer
   *           minimum: 1
   *     responses:
   *       200:
   *         description: Invoice successfully marked as paid
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: Invoice marked as paid
   *                 invoice:
   *                   type: object
   *       400:
   *         description: Invalid invoice ID or invoice has not been sent
   *       403:
   *         description: Admin access required
   *       500:
   *         description: Server error
   */
  router.post(
    "/admin/invoices/:invoiceId/paid",
    requireAdmin,
    async (req, res) => {
      try {
        const { invoiceId } = req.params;

        if (
          !/^\d+$/.test(invoiceId) ||
          !Number.isSafeInteger(Number(invoiceId)) ||
          Number(invoiceId) <= 0
        ) {
          return res.status(400).json({
            error: "Invalid invoice ID",
          });
        }

        const invoice = await markPrivateScreeningInvoicePaid(
          pool,
          Number(invoiceId),
        );

        return res.status(200).json({
          message: "Invoice marked as paid",
          invoice,
        });
      } catch (error) {
        console.error(
          "Error marking private screening invoice as paid:",
          error,
        );

        if (error.message === "Invoice not found or has not been sent") {
          return res.status(400).json({
            error: error.message,
          });
        }

        return res.status(500).json({
          error: "Failed to mark invoice as paid",
        });
      }
    },
  );

  return router;
};
