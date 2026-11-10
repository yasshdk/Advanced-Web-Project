
-- =========================================
-- AUDITORIUMS
-- =========================================

CREATE TABLE public.auditoriums (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    capacity INTEGER NOT NULL
);

INSERT INTO public.auditoriums (id, name, capacity) VALUES
('oulu-pohjola', 'Oulu: Pohjola Sali', 200),
('oulu-revontuli', 'Oulu: Revontuli Studio', 100),
('tampere-hervanta', 'Tampere: Hervanta Arena', 200),
('tampere-koski', 'Tampere: Koski Studio', 100);


-- =========================================
-- MOVIES
-- =========================================

CREATE TABLE public.movies (
    tmdb_id INTEGER PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    poster_path VARCHAR(255),
    release_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    overview TEXT
);


-- =========================================
-- PAYMENTS
-- =========================================

CREATE TABLE public.payments (
    id SERIAL PRIMARY KEY,
    stripe_payment_intent_id VARCHAR(255) UNIQUE,
    customer_email VARCHAR(255),
    amount NUMERIC(10,2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'usd',
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- =========================================
-- SHOWTIMES
-- =========================================

CREATE TABLE public.showtimes (
    id SERIAL PRIMARY KEY,
    movie_id INTEGER NOT NULL
        REFERENCES public.movies(tmdb_id)
        ON DELETE CASCADE,
    auditorium_id VARCHAR(50) NOT NULL
        REFERENCES public.auditoriums(id)
        ON DELETE CASCADE,
    start_time TIME NOT NULL,
    show_date DATE,
    price NUMERIC(10,2) NOT NULL DEFAULT 12.50,

    -- NEW: identifies public or private screenings
    screening_type VARCHAR(20) NOT NULL DEFAULT 'public'
        CHECK (screening_type IN ('public', 'private'))
);


-- =========================================
-- BOOKINGS
-- =========================================

CREATE TABLE public.bookings (
    id SERIAL PRIMARY KEY,
    showtime_id INTEGER NOT NULL
        REFERENCES public.showtimes(id)
        ON DELETE CASCADE,
    payment_id INTEGER
        REFERENCES public.payments(id)
        ON DELETE CASCADE,
    seat_number INTEGER NOT NULL,
    customer_email VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX unique_showtime_seat
ON public.bookings(showtime_id, seat_number);


-- =========================================
-- PRIVATE SCREENING REQUESTS
-- =========================================

CREATE TABLE public.private_screening_requests (
    id SERIAL PRIMARY KEY,

    auditorium_id VARCHAR(50) NOT NULL
        REFERENCES public.auditoriums(id),

    movie_id INTEGER
        REFERENCES public.movies(tmdb_id)
        ON DELETE SET NULL,

    requested_movie_title VARCHAR(255),

    preferred_date DATE NOT NULL,
    preferred_start_time TIME NOT NULL,

    duration_minutes INTEGER NOT NULL DEFAULT 120
        CHECK (duration_minutes BETWEEN 30 AND 600),

    guest_count INTEGER NOT NULL
        CHECK (guest_count > 0),

    company_name VARCHAR(255) NOT NULL,
    contact_person VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,

    refreshments BOOLEAN NOT NULL,
    additional_notes TEXT,

    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),

    -- Linked to the actual showtime after admin approval
    showtime_id INTEGER UNIQUE
        REFERENCES public.showtimes(id)
        ON DELETE SET NULL,

    admin_notes TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP
);


-- =========================================
-- PRIVATE SCREENING REQUEST INDEXES
-- =========================================

CREATE INDEX private_screening_status_idx
ON public.private_screening_requests(status);

CREATE INDEX private_screening_date_idx
ON public.private_screening_requests(preferred_date);
