const express = require("express");

const { createPrivateScreeningRequest } = require("../models/privateScreening");

module.exports = function (pool) {
  const router = express.Router();

  /**
   * @openapi
   * /api/private-screenings/requests:
   *   post:
   *     summary: Submit a private screening request
   *     description: Submits a corporate or private screening request for an auditorium at least 14 days in advance.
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
   *               - requestedMovieTitle
   *               - preferredDate
   *               - preferredStartTime
   *               - guestCount
   *               - companyName
   *               - contactPerson
   *               - email
   *               - phone
   *               - refreshments
   *             properties:
   *               auditoriumId:
   *                 type: string
   *                 description: Identifier of the requested auditorium.
   *               requestedMovieTitle:
   *                 type: string
   *                 description: Title of the movie requested.
   *               preferredDate:
   *                 type: string
   *                 format: date
   *                 description: Preferred screening date (YYYY-MM-DD), at least 14 days from today.
   *               preferredStartTime:
   *                 type: string
   *                 description: Preferred start time (HH:MM format).
   *               guestCount:
   *                 type: integer
   *                 description: Total number of guests attending (must be at least 1).
   *               companyName:
   *                 type: string
   *                 description: Name of the organization or company.
   *               contactPerson:
   *                 type: string
   *                 description: Name of the primary contact person.
   *               email:
   *                 type: string
   *                 format: email
   *                 description: Contact email address.
   *               phone:
   *                 type: string
   *                 description: Contact phone number.
   *               refreshments:
   *                 type: boolean
   *                 description: Whether catering or refreshments are required.
   *               additionalNotes:
   *                 type: string
   *                 description: Optional extra notes or special requests.
   *     responses:
   *       201:
   *         description: Private screening request submitted successfully.
   *       400:
   *         description: Validation error (missing fields, invalid email, guest count, time, or date less than 14 days out).
   *       500:
   *         description: Server error while submitting the request.
   */
  router.post("/requests", async (req, res) => {
    try {
      const {
        auditoriumId,
        requestedMovieTitle,
        preferredDate,
        preferredStartTime,
        guestCount,
        companyName,
        contactPerson,
        email,
        phone,
        refreshments,
        additionalNotes,
      } = req.body;

      const requiredFields = [
        auditoriumId,
        requestedMovieTitle,
        preferredDate,
        preferredStartTime,
        guestCount,
        companyName,
        contactPerson,
        email,
        phone,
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

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          message: "Please provide a valid email address.",
        });
      }

      const guests = Number(guestCount);

      if (!Number.isInteger(guests) || guests < 1) {
        return res.status(400).json({
          message: "Guest count must be a positive whole number.",
        });
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
        return res.status(400).json({
          message: "Invalid preferred date.",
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

      const minimumDate = new Date();
      minimumDate.setUTCHours(0, 0, 0, 0);
      minimumDate.setUTCDate(minimumDate.getUTCDate() + 14);

      if (requestedDate < minimumDate) {
        return res.status(400).json({
          message: "Please request a date at least 14 days in advance.",
        });
      }

      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredStartTime)) {
        return res.status(400).json({
          message: "Invalid start time.",
        });
      }

      if (typeof refreshments !== "boolean") {
        return res.status(400).json({
          message: "Please specify whether refreshments are required.",
        });
      }

      const requestData = {
        auditoriumId,
        requestedMovieTitle: requestedMovieTitle.trim(),
        preferredDate,
        preferredStartTime,
        guestCount: guests,
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        phone: phone.trim(),
        refreshments,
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

  return router;
};
