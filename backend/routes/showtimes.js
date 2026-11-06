// routes/showtimes.js
const express = require("express");
const { saveMovieToDB } = require("../models/movieModel");
const {
  getShowtimesByMovieId,
  generateDefaultShowtimes,
} = require("../models/showtimeModel");

module.exports = function (pool) {
  const router = express.Router();

  router.get("/movie/:movieId", async (req, res) => {
    const { movieId } = req.params;
    // Default to Oulu if no auditorium query param is provided
    const auditoriumId = req.query.auditorium || "oulu-pohjola";

    try {
      // 1. Ensure movie exists via saveMovieToDB
      await saveMovieToDB(pool, {
        id: movieId,
        title: `Movie #${movieId}`,
        poster_path: "",
        release_date: null,
        overview: "",
      });

      // 2. Fetch existing showtimes for this specific theater
      let showtimes = await getShowtimesByMovieId(pool, movieId, auditoriumId);

      // 3. Auto-generate time slots for this specific theater if none exist yet
      if (showtimes.length === 0) {
        await generateDefaultShowtimes(pool, movieId, auditoriumId);
        showtimes = await getShowtimesByMovieId(pool, movieId, auditoriumId);
      }

      res.json(showtimes);
    } catch (err) {
      console.error("Error handling showtimes:", err);
      res.status(500).json({ error: "Failed to fetch showtimes" });
    }
  });

  return router;
};
