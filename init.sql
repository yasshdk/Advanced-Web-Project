-- ==========================================
-- RIO CINEMA DATABASE INITIALIZATION SCRIPT
-- ==========================================

-- 1. Auditoriums Table (Theater halls and seating capacities)
CREATE TABLE IF NOT EXISTS auditoriums (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    capacity INT NOT NULL
);

-- 2. Movies Table (Local TMDB cache for foreign key references)
CREATE TABLE IF NOT EXISTS movies (
    tmdb_id INT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    poster_path VARCHAR(255),
    release_date DATE
);

-- 3. Showtimes Table (Links movies to auditoriums with separate date & time)
CREATE TABLE IF NOT EXISTS showtimes (
    id SERIAL PRIMARY KEY,
    movie_id INT REFERENCES movies(tmdb_id) ON DELETE CASCADE,
    auditorium_id VARCHAR(50) REFERENCES auditoriums(id) ON DELETE CASCADE,
    show_date DATE NOT NULL,     -- e.g., '2026-06-10'
    start_time TIME NOT NULL     -- e.g., '18:00:00'
);

-- 4. Payments Table (Tracks Stripe transaction states)
CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    stripe_payment_intent_id VARCHAR(255) UNIQUE NOT NULL,
    customer_email VARCHAR(255) NOT NULL,
    amount INT NOT NULL, -- Stored in cents (e.g., 3000 for €30.00)
    currency VARCHAR(10) DEFAULT 'eur',
    status VARCHAR(50) NOT NULL, -- 'succeeded', 'pending', 'failed'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Bookings Table (Numerical seat tracking with mandatory email)
CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    showtime_id INT REFERENCES showtimes(id) ON DELETE CASCADE,
    payment_id INT REFERENCES payments(id) ON DELETE CASCADE,
    seat_number INT NOT NULL, -- Numerical (1 to capacity)
    customer_email VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    -- Prevent exact same numerical seat from being booked twice for the same showtime
    UNIQUE (showtime_id, seat_number)
);

-- 6. Seed Initial Auditoriums matching Header Dropdown
INSERT INTO auditoriums (id, name, capacity) VALUES 
('oulu-pohjola', 'Oulu: Pohjola Sali', 200),
('oulu-revontuli', 'Oulu: Revontuli Studio', 100),
('tampere-hervanta', 'Tampere: Hervanta Arena', 200),
('tampere-koski', 'Tampere: Koski Studio', 100)
ON CONFLICT (id) DO NOTHING;

-- 7. Seed Sample Movies (For showtime foreign key testing)
INSERT INTO movies (tmdb_id, title, poster_path, release_date) VALUES 
(550, 'Fight Club', '/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg', '1999-10-15'),
(299534, 'Avengers: Endgame', '/or06FN3Dka5tukK1e9sl16pB3iy.jpg', '2019-04-24')
ON CONFLICT (tmdb_id) DO NOTHING;

-- 8. Seed Random Showtimes for Movies across Auditoriums
INSERT INTO showtimes (movie_id, auditorium_id, show_date, start_time) VALUES 
(550, 'oulu-pohjola', '2026-06-10', '14:00:00'),
(550, 'oulu-pohjola', '2026-06-10', '18:30:00'),
(550, 'oulu-revontuli', '2026-06-11', '21:00:00'),
(299534, 'tampere-hervanta', '2026-06-10', '15:00:00'),
(299534, 'tampere-koski', '2026-06-12', '19:00:00')
ON CONFLICT DO NOTHING;