
-- ============================================================
-- CINEMA BOOKING SYSTEM
-- Fresh database initialization
-- PostgreSQL 15+
--
-- Includes:
--   Users table (no seeded accounts)
--   Auditoriums and initial auditorium data
--   Movies and catalogue management
--   Showtime scheduling and pricing snapshots
--   Runtime + 15-minute screening buffer
--   Auditorium overlap protection
--   Bookings and payments
--   Private screening requests
-- ============================================================

BEGIN;

-- ============================================================
-- 1. EXTENSIONS
-- ============================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;


-- ============================================================
-- 2. AUDITORIUMS
-- ============================================================

CREATE TABLE public.auditoriums (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0)
);

INSERT INTO public.auditoriums (id, name, capacity)
VALUES
    ('oulu-pohjola', 'Oulu: Pohjola Sali', 200),
    ('oulu-revontuli', 'Oulu: Revontuli Studio', 100),
    ('tampere-hervanta', 'Tampere: Hervanta Arena', 200),
    ('tampere-koski', 'Tampere: Koski Studio', 100);


-- ============================================================
-- 3. USERS
-- No test accounts or password hashes are inserted here.
-- ============================================================

CREATE TABLE public.users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL
        CHECK (
            role IN (
                'registered_user',
                'cashier',
                'admin'
            )
        ),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone VARCHAR(40);


-- ============================================================
-- 4. MOVIES
-- ============================================================

CREATE TABLE public.movies (
    tmdb_id INTEGER PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    poster_path TEXT,
    release_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    overview TEXT,

    catalogue_category VARCHAR(20) NOT NULL DEFAULT 'on-screen'
        CHECK (
            catalogue_category IN ('on-screen', 'upcoming')
        ),

    runtime_minutes INTEGER
        CHECK (
            runtime_minutes IS NULL OR runtime_minutes > 0
        ),

    original_price NUMERIC(10,2) NOT NULL DEFAULT 12.50
        CHECK (original_price > 0),

    price_increase_enabled BOOLEAN NOT NULL DEFAULT FALSE,

    is_active BOOLEAN NOT NULL DEFAULT TRUE
);


-- ============================================================
-- 5. PAYMENTS
-- ============================================================

CREATE TABLE public.payments (
    id SERIAL PRIMARY KEY,
    stripe_payment_intent_id VARCHAR(255) NOT NULL UNIQUE,
    customer_email VARCHAR(255) NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'usd',
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- 6. SHOWTIMES
-- ============================================================

CREATE TABLE public.showtimes (
    id SERIAL PRIMARY KEY,

    movie_id INTEGER
        REFERENCES public.movies(tmdb_id)
        ON DELETE CASCADE,

    auditorium_id VARCHAR(50)
        REFERENCES public.auditoriums(id)
        ON DELETE CASCADE,

    start_time TIME NOT NULL,
    show_date DATE,

    price NUMERIC(10,2) NOT NULL DEFAULT 12.50,

    screening_type VARCHAR(20) NOT NULL DEFAULT 'public'
        CHECK (
            screening_type IN ('public', 'private')
        ),

    -- Price snapshot: changing a movie's price later
    -- must not change the price of an existing showtime.
    original_price NUMERIC(10,2) NOT NULL DEFAULT 12.50
        CHECK (original_price > 0),

    price_increase_enabled BOOLEAN NOT NULL DEFAULT FALSE,

    -- Calculated automatically by the database trigger.
    ends_at TIMESTAMP
);


-- ============================================================
-- 7. SHOWTIME END-TIME FUNCTION
--
-- End time = start time + movie runtime + 15 minutes.
-- If runtime is missing, use 120 minutes.
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_showtime_end_time()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
DECLARE
    movie_runtime INTEGER;
BEGIN
    IF NEW.show_date IS NULL
       OR NEW.start_time IS NULL
       OR NEW.movie_id IS NULL THEN

        NEW.ends_at := NULL;
        RETURN NEW;
    END IF;

    SELECT COALESCE(runtime_minutes, 120)
    INTO movie_runtime
    FROM public.movies
    WHERE tmdb_id = NEW.movie_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Movie % does not exist', NEW.movie_id;
    END IF;

    NEW.ends_at :=
        NEW.show_date + NEW.start_time
        + make_interval(mins => movie_runtime + 15);

    RETURN NEW;
END;
$function$;


-- ============================================================
-- 8. SHOWTIME END-TIME TRIGGER
-- ============================================================

CREATE TRIGGER showtime_end_time_trigger
BEFORE INSERT OR UPDATE OF movie_id, show_date, start_time
ON public.showtimes
FOR EACH ROW
EXECUTE FUNCTION public.set_showtime_end_time();


-- ============================================================
-- 9. AUDITORIUM OVERLAP PROTECTION
--
-- Prevents two showtimes from overlapping in the same
-- auditorium. The 15-minute buffer is already included
-- in ends_at by the trigger above.
-- ============================================================

ALTER TABLE public.showtimes
ADD CONSTRAINT showtimes_no_auditorium_overlap
EXCLUDE USING gist (
    auditorium_id WITH =,
    tsrange(
        show_date + start_time,
        ends_at,
        '[)'
    ) WITH &&
)
WHERE (
    auditorium_id IS NOT NULL
    AND show_date IS NOT NULL
    AND ends_at IS NOT NULL
);


-- ============================================================
-- 10. BOOKINGS
-- ============================================================

CREATE TABLE public.bookings (
    id SERIAL PRIMARY KEY,

    showtime_id INTEGER
        REFERENCES public.showtimes(id)
        ON DELETE CASCADE,

    payment_id INTEGER
        REFERENCES public.payments(id)
        ON DELETE CASCADE,

    seat_number INTEGER NOT NULL,
    customer_email VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- A seat can only be booked once for a particular showtime.
CREATE UNIQUE INDEX unique_seat_per_showtime
ON public.bookings (showtime_id, seat_number);


-- ============================================================
-- 11. PRIVATE SCREENING REQUESTS
-- ============================================================

CREATE TABLE public.private_screening_requests (
    id SERIAL PRIMARY KEY,

    auditorium_id VARCHAR(50) NOT NULL
        REFERENCES public.auditoriums(id),

    movie_id INTEGER
        REFERENCES public.movies(tmdb_id)
        ON DELETE SET NULL,

    requested_movie_title VARCHAR(255),

    preferred_date DATE NOT NULL,
    preferred_time TIME NOT NULL,

    duration_minutes INTEGER NOT NULL DEFAULT 120
        CHECK (
            duration_minutes >= 30
            AND duration_minutes <= 600
        ),

    guest_count INTEGER NOT NULL
        CHECK (guest_count > 0),

    company_name VARCHAR(255),
    contact_person VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50),

    refreshments BOOLEAN NOT NULL DEFAULT FALSE,
    additional_notes TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'approved',
                'rejected',
                'cancelled'
            )
        ),

    showtime_id INTEGER UNIQUE
        REFERENCES public.showtimes(id)
        ON DELETE SET NULL,

    admin_notes TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP
);


-- ============================================================
-- 12. INDEXES
-- ============================================================

CREATE INDEX idx_private_screening_status
ON public.private_screening_requests(status);

CREATE INDEX idx_private_screening_preferred_date
ON public.private_screening_requests(preferred_date);


COMMIT;

-- ============================================================
-- INITIALIZATION COMPLETE
-- ============================================================
