// models/movieModel.js
const pool = require("../db");

async function upsertMovies(movies) {
  for (const movie of movies) {
    try {
      const query = `
        INSERT INTO movies (tmdb_id, title, poster_path, release_date)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (tmdb_id) DO UPDATE 
        SET title = EXCLUDED.title, 
            poster_path = EXCLUDED.poster_path, 
            release_date = EXCLUDED.release_date;
      `;
      const releaseDate = movie.release_date ? movie.release_date : null;

      await pool.query(query, [
        movie.id,
        movie.title,
        movie.poster_path,
        releaseDate,
      ]);
    } catch (err) {
      console.error(`Failed to cache movie ${movie.id}:`, err.message);
    }
  }
}

module.exports = { upsertMovies };
