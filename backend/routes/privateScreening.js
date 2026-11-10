const express = require("express");

const { createPrivateScreeningRequest } = require("../models/privateScreening");

module.exports = function (pool) {
  const router = express.Router();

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
