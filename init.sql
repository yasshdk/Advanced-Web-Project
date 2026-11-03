-- ==========================================
-- RIO CINEMA DATABASE INITIALIZATION SCRIPT
-- ==========================================

-- 1. Auditoriums Table (Theater halls and seating capacities with string IDs matching frontend)
CREATE TABLE IF NOT EXISTS auditoriums (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    capacity INT NOT NULL
);

-- 2. Movies Table (Local TMDB cache for foreign key references)
CREATE TABLE IF NOT EXISTS movies (
    tmdb_id INT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    poster_path TEXT,
    release_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Showtimes Table (Links movies to auditoriums at specific times)
CREATE TABLE IF NOT EXISTS showtimes (
    id SERIAL PRIMARY KEY,
    movie_id INT REFERENCES movies(tmdb_id) ON DELETE CASCADE,
    auditorium_id VARCHAR(50) REFERENCES auditoriums(id) ON DELETE CASCADE,
    start_time TIMESTAMP NOT NULL
);

-- 4. Payments Table (Tracks Stripe transaction states)
CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    stripe_payment_intent_id VARCHAR(255) UNIQUE NOT NULL,
    customer_email VARCHAR(255) NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'eur',
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Bookings Table (Numerical seat tracking with mandatory email)
CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    showtime_id INT REFERENCES showtimes(id) ON DELETE CASCADE,
    payment_id INT REFERENCES payments(id) ON DELETE CASCADE,
    seat_number INT NOT NULL,
    customer_email VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_seat_per_showtime UNIQUE (showtime_id, seat_number)
);

-- 6. Seed Initial Auditoriums matching Header Dropdown[cite: 1]
INSERT INTO auditoriums (id, name, capacity) VALUES 
('oulu-pohjola', 'Oulu: Pohjola Sali', 200),
('oulu-revontuli', 'Oulu: Revontuli Studio', 100),
('tampere-hervanta', 'Tampere: Hervanta Arena', 200),
('tampere-koski', 'Tampere: Koski Studio', 100)
ON CONFLICT (id) DO NOTHING;