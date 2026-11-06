// models/movieModel.js

// Upsert (Insert or Update) a movie fetched from TMDB into local PostgreSQL database
async function saveMovieToDB(pool, movie) {
  const query = `
    INSERT INTO movies (tmdb_id, title, poster_path, release_date, overview)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (tmdb_id) 
    DO UPDATE SET 
      title = EXCLUDED.title,
      poster_path = EXCLUDED.poster_path,
      release_date = EXCLUDED.release_date,
      overview = EXCLUDED.overview
    RETURNING *;
  `;

  const values = [
    movie.id,
    movie.title || movie.name,
    movie.poster_path,
    movie.release_date || movie.first_air_date || null,
    movie.overview || "",
  ];

  const result = await pool.query(query, values);
  return result.rows[0];
}

// Fetch a movie from local DB by TMDB ID
async function getMovieByTmdbId(pool, tmdbId) {
  const result = await pool.query("SELECT * FROM movies WHERE tmdb_id = $1", [
    tmdbId,
  ]);
  return result.rows[0];
}

module.exports = {
  saveMovieToDB,
  getMovieByTmdbId,
};
