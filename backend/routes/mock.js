const express = require("express");

module.exports = (pool) => {
  const router = express.Router();

  /**
   * @swagger
   * tags:
   *   name: Mock Age Verification
   *   description: Mock age verification for development and testing.
   */

  /**
   * @swagger
   * /api/mock/age-verification:
   *   post:
   *     summary: Submit customer's mock age declaration
   *     description: >
   *       The customer declares whether they meet the movie's Finnish
   *       age requirement. The backend retrieves the movie's actual
   *       classification and stores the result in the customer's session.
   *       Development simulation only; this does not verify real identity or age.
   *     tags: [Mock Age Verification]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - movieId
   *               - meetsAgeRequirement
   *             properties:
   *               movieId:
   *                 type: integer
   *                 example: 550
   *                 description: TMDB ID of the movie.
   *               meetsAgeRequirement:
   *                 type: boolean
   *                 example: true
   *                 description: Whether the customer declares they meet the required age.
   *     responses:
   *       200:
   *         description: Customer's declaration accepted.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 verified:
   *                   type: boolean
   *                   example: true
   *                 requiredAge:
   *                   type: integer
   *                   example: 16
   *                 message:
   *                   type: string
   *                   example: Mock age verification successful.
   *       400:
   *         description: Invalid request data or movie classification.
   *       403:
   *         description: Customer declares they do not meet the age requirement.
   *       404:
   *         description: Movie not found.
   *       500:
   *         description: Server error.
   */

  router.post("/age-verification", async (req, res) => {
    try {
      const { movieId, meetsAgeRequirement } = req.body;

      // Validate the customer's submitted information.
      const numericMovieId = Number(movieId);

      if (
        !Number.isInteger(numericMovieId) ||
        numericMovieId <= 0 ||
        typeof meetsAgeRequirement !== "boolean"
      ) {
        return res.status(400).json({
          verified: false,
          message: "A valid movie ID and age declaration are required.",
        });
      }

      // Get the movie's approved Finnish classification from the database.
      const result = await pool.query(
        `SELECT finnish_certification, requires_age_verification
         FROM movies
         WHERE tmdb_id = $1`,
        [numericMovieId],
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          verified: false,
          message: "Movie not found.",
        });
      }

      const movie = result.rows[0];

      // Movies without an age restriction do not need verification.
      if (!movie.requires_age_verification) {
        return res.json({
          verified: true,
          requiredAge: null,
          message: "Age verification is not required.",
        });
      }

      // Determine the required age using the database classification.
      const requiredAge = Number(movie.finnish_certification);

      if (![16, 18].includes(requiredAge)) {
        return res.status(400).json({
          verified: false,
          message: "Invalid movie age classification.",
        });
      }

      // Store the customer's declaration in their server-side session.
      if (!req.session.ageVerifications) {
        req.session.ageVerifications = {};
      }

      req.session.ageVerifications[numericMovieId] = {
        verified: meetsAgeRequirement,
        requiredAge,
        verifiedAt: meetsAgeRequirement ? Date.now() : null,
      };

      // Customer declares that they do not meet the age requirement.
      if (!meetsAgeRequirement) {
        return res.status(403).json({
          verified: false,
          requiredAge,
          message: `You must meet the age requirement of ${requiredAge}.`,
        });
      }

      return res.status(200).json({
        verified: true,
        requiredAge,
        message: "Mock age verification successful.",
      });
    } catch (error) {
      console.error("Mock age verification error:", error);

      return res.status(500).json({
        verified: false,
        message: "Age verification failed.",
      });
    }
  });

  return router;
};
