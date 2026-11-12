// backend/models/authModel.js
function authModel(pool) {
  return {
    async createUser(email, passwordHash) {
      const query = `
        INSERT INTO public.users (email, password_hash, role) 
        VALUES ($1, $2, 'registered_user')
        RETURNING id, email, role, created_at;
      `;
      const values = [email, passwordHash];
      const result = await pool.query(query, values);
      return result.rows[0];
    },

    async findByEmail(email) {
      const query = "SELECT * FROM public.users WHERE email = $1;";
      const result = await pool.query(query, [email]);
      return result.rows[0];
    },
  };
}

module.exports = authModel;
