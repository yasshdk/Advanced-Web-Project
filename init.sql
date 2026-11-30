
-- ============================================================
-- CINEMA BOOKING SYSTEM - Production-Aligned Init Script
-- PostgreSQL 15+
--
-- Creates a fresh database schema.
-- Run ONLY on an empty database.
-- This is NOT a production migration.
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
    id varchar(50) NOT NULL,
    name varchar(100) NOT NULL,
    capacity integer NOT NULL,
    CONSTRAINT auditoriums_pkey PRIMARY KEY (id)
);

INSERT INTO public.auditoriums (id, name, capacity) VALUES
('oulu-pohjola', 'Oulu: Pohjola Sali', 200),
('oulu-revontuli', 'Oulu: Revontuli Studio', 100),
('tampere-hervanta', 'Tampere: Hervanta Arena', 200),
('tampere-koski', 'Tampere: Koski Studio', 100);


-- ============================================================
-- 3. USERS
-- ============================================================

CREATE TABLE public.users (
    id serial NOT NULL,
    email varchar(255) NOT NULL,
    password_hash varchar(255) NOT NULL,
    role varchar(50) NOT NULL,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT users_pkey PRIMARY KEY (id),
    CONSTRAINT users_role_check
        CHECK (role IN ('registered_user', 'cashier', 'admin'))
);

CREATE UNIQUE INDEX users_email_key
    ON public.users (email);


-- ============================================================
-- 4. MOVIES
-- ============================================================

CREATE TABLE public.movies (
    tmdb_id integer NOT NULL,
    title varchar(255) NOT NULL,
    poster_path text,
    release_date date,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    overview text,
    catalogue_category varchar(20) DEFAULT 'on-screen' NOT NULL,
    runtime_minutes integer,
    original_price numeric(10,2) DEFAULT 12.50 NOT NULL,
    price_increase_enabled boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    finnish_certification varchar(10),
    tmdb_rating numeric(3,1),
    kavi_data jsonb,
    requires_age_verification boolean DEFAULT false NOT NULL,

    CONSTRAINT movies_pkey PRIMARY KEY (tmdb_id),

    CONSTRAINT movies_catalogue_category_check
        CHECK (catalogue_category IN ('on-screen', 'upcoming')),

    CONSTRAINT movies_runtime_positive_check
        CHECK (runtime_minutes IS NULL OR runtime_minutes > 0),

    CONSTRAINT movies_original_price_check
        CHECK (original_price > 0)
);


-- ============================================================
-- 5. BUSINESS RULES
-- ============================================================

CREATE TABLE public.business_rules (
    id smallint DEFAULT 1 NOT NULL,
    max_seats_per_booking integer DEFAULT 6 NOT NULL,
    seat_hold_duration integer DEFAULT 3 NOT NULL,
    checkout_hold_duration integer DEFAULT 10 NOT NULL,
    child_discount numeric(5,2) DEFAULT 20 NOT NULL,
    standard_ticket_price numeric(10,2) DEFAULT 12 NOT NULL,
    max_unpaid_reservations integer DEFAULT 6 NOT NULL,
    scheduling_window_days integer DEFAULT 14 NOT NULL,
    screening_buffer_minutes integer DEFAULT 15 NOT NULL,
    business_time_zone varchar(100) DEFAULT 'Europe/Helsinki' NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    orphan_seat_bypass_percentage numeric(5,2) DEFAULT 85 NOT NULL,
    reservation_closure_hours integer DEFAULT 4 NOT NULL,

    CONSTRAINT business_rules_pkey PRIMARY KEY (id),
    CONSTRAINT business_rules_id_check CHECK (id = 1),
    CONSTRAINT business_rules_max_seats_per_booking_check
        CHECK (max_seats_per_booking >= 1),
    CONSTRAINT business_rules_seat_hold_duration_check
        CHECK (seat_hold_duration >= 1),
    CONSTRAINT business_rules_checkout_hold_duration_check
        CHECK (checkout_hold_duration >= 1),
    CONSTRAINT business_rules_child_discount_check
        CHECK (child_discount >= 0 AND child_discount <= 100),
    CONSTRAINT business_rules_standard_ticket_price_check
        CHECK (standard_ticket_price >= 0),
    CONSTRAINT business_rules_max_unpaid_reservations_check
        CHECK (max_unpaid_reservations >= 0),
    CONSTRAINT business_rules_scheduling_window_days_check
        CHECK (scheduling_window_days >= 1),
    CONSTRAINT business_rules_screening_buffer_minutes_check
        CHECK (screening_buffer_minutes >= 0),
    CONSTRAINT business_rules_orphan_seat_bypass_percentage_check
        CHECK (
            orphan_seat_bypass_percentage >= 0
            AND orphan_seat_bypass_percentage <= 100
        ),
    CONSTRAINT business_rules_reservation_closure_hours_check
        CHECK (reservation_closure_hours >= 0)
);

INSERT INTO public.business_rules (id)
VALUES (1);


-- ============================================================
-- 6. PAYMENTS
-- ============================================================

CREATE TABLE public.payments (
    id serial NOT NULL,
    stripe_payment_intent_id varchar(255),
    customer_email varchar(255),
    amount numeric(10,2) NOT NULL,
    currency varchar(10) DEFAULT 'usd',
    status varchar(50) DEFAULT 'pending',
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    payment_method varchar(20) DEFAULT 'stripe' NOT NULL,
    processed_by_user_id integer,
    external_reference varchar(255),

    CONSTRAINT payments_pkey PRIMARY KEY (id),

    CONSTRAINT payments_payment_method_check
        CHECK (payment_method IN ('stripe', 'cash', 'card')),

    CONSTRAINT payments_processed_by_user_id_fkey
        FOREIGN KEY (processed_by_user_id)
        REFERENCES public.users(id)
        ON DELETE SET NULL
);

CREATE UNIQUE INDEX payments_stripe_payment_intent_id_key
    ON public.payments (stripe_payment_intent_id);


-- ============================================================
-- 7. SHOWTIMES
-- ============================================================

CREATE TABLE public.showtimes (
    id serial NOT NULL,
    movie_id integer,
    auditorium_id varchar(50),
    start_time time NOT NULL,
    show_date date,
    price numeric(10,2) DEFAULT 12.50 NOT NULL,
    screening_type varchar(20) DEFAULT 'public' NOT NULL,
    original_price numeric(10,2) DEFAULT 12.50 NOT NULL,
    price_increase_enabled boolean DEFAULT false NOT NULL,
    ends_at timestamp,

    CONSTRAINT showtimes_pkey PRIMARY KEY (id),

    CONSTRAINT showtimes_screening_type_check
        CHECK (screening_type IN ('public', 'private')),

    CONSTRAINT showtimes_original_price_check
        CHECK (original_price > 0)
);


-- ============================================================
-- 8. SHOWTIME END-TIME FUNCTION AND TRIGGER
-- Runtime + 15-minute buffer.
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_showtime_end_time()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    movie_runtime integer;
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

CREATE TRIGGER showtime_end_time_trigger
BEFORE INSERT OR UPDATE OF movie_id, show_date, start_time
ON public.showtimes
FOR EACH ROW
EXECUTE FUNCTION public.set_showtime_end_time();


-- ============================================================
-- 9. SHOWTIME OVERLAP PROTECTION
--
-- IMPORTANT:
-- This is an EXCLUSION CONSTRAINT, NOT an ordinary index.
-- Prevents public/private showtime overlaps in the same auditorium.
-- ============================================================

ALTER TABLE public.showtimes
ADD CONSTRAINT showtimes_no_auditorium_overlap
EXCLUDE USING gist (
    auditorium_id WITH =,
    tsrange(
        (show_date + start_time),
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
    id serial NOT NULL,
    showtime_id integer,
    payment_id integer,
    seat_number integer NOT NULL,
    customer_email varchar(255),
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    status varchar(30) DEFAULT 'confirmed' NOT NULL,
    expires_at timestamp,
    user_id integer,
    adult_count integer DEFAULT 0 NOT NULL,
    child_count integer DEFAULT 0 NOT NULL,
    total_price numeric(10,2) DEFAULT 0.00 NOT NULL,
    reservation_group_id varchar(100),
    booking_type varchar DEFAULT 'public' NOT NULL,
    private_screening_request_id integer,
    stripe_checkout_session_id varchar(255),
    guest_session_id uuid,

    CONSTRAINT bookings_pkey PRIMARY KEY (id),

    CONSTRAINT bookings_status_check
        CHECK (status IN ('reserved', 'confirmed', 'cancelled'))
);

-- A seat is unique only while its booking is active.
-- Cancelled bookings do not block that seat.
CREATE UNIQUE INDEX unique_active_seat_per_showtime
    ON public.bookings (showtime_id, seat_number)
    WHERE status IN ('reserved', 'confirmed');

CREATE INDEX idx_bookings_reservation_group
    ON public.bookings (reservation_group_id);

CREATE INDEX idx_bookings_checkout_expiration
    ON public.bookings (expires_at)
    WHERE status = 'reserved'
      AND stripe_checkout_session_id IS NOT NULL;


-- ============================================================
-- 11. PRIVATE SCREENING REQUESTS
-- ============================================================

CREATE TABLE public.private_screening_requests (
    id serial NOT NULL,
    auditorium_id varchar(50) NOT NULL,
    movie_id integer,
    requested_movie_title varchar(255),
    preferred_date date NOT NULL,
    preferred_start_time time NOT NULL,
    duration_minutes integer DEFAULT 120 NOT NULL,
    guest_count integer NOT NULL,
    company_name varchar(255) NOT NULL,
    contact_person varchar(255) NOT NULL,
    email varchar(255) NOT NULL,
    phone varchar(50) NOT NULL,
    refreshments boolean NOT NULL,
    additional_notes text,
    status varchar(30) DEFAULT 'pending' NOT NULL,
    showtime_id integer,
    admin_notes text,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    reviewed_at timestamp,

    CONSTRAINT private_screening_requests_pkey PRIMARY KEY (id),

    CONSTRAINT private_screening_requests_duration_minutes_check
        CHECK (duration_minutes >= 30 AND duration_minutes <= 600),

    CONSTRAINT private_screening_requests_guest_count_check
        CHECK (guest_count > 0),

    CONSTRAINT private_screening_requests_status_check
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'))
);

CREATE UNIQUE INDEX private_screening_requests_showtime_id_key
    ON public.private_screening_requests (showtime_id);

CREATE INDEX private_screening_status_idx
    ON public.private_screening_requests (status);

CREATE INDEX private_screening_date_idx
    ON public.private_screening_requests (preferred_date);


-- ============================================================
-- 12. FOREIGN KEYS
-- ============================================================

-- Bookings
ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_payment_id_fkey
    FOREIGN KEY (payment_id)
    REFERENCES public.payments(id)
    ON DELETE CASCADE;

ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_private_screening_request_id_fkey
    FOREIGN KEY (private_screening_request_id)
    REFERENCES public.private_screening_requests(id);

ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_showtime_id_fkey
    FOREIGN KEY (showtime_id)
    REFERENCES public.showtimes(id)
    ON DELETE CASCADE;

ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES public.users(id)
    ON DELETE SET NULL;

-- Private screening requests
ALTER TABLE public.private_screening_requests
    ADD CONSTRAINT private_screening_requests_auditorium_id_fkey
    FOREIGN KEY (auditorium_id)
    REFERENCES public.auditoriums(id);

ALTER TABLE public.private_screening_requests
    ADD CONSTRAINT private_screening_requests_movie_id_fkey
    FOREIGN KEY (movie_id)
    REFERENCES public.movies(tmdb_id)
    ON DELETE SET NULL;

ALTER TABLE public.private_screening_requests
    ADD CONSTRAINT private_screening_requests_showtime_id_fkey
    FOREIGN KEY (showtime_id)
    REFERENCES public.showtimes(id)
    ON DELETE SET NULL;

-- Showtimes
ALTER TABLE public.showtimes
    ADD CONSTRAINT showtimes_auditorium_id_fkey
    FOREIGN KEY (auditorium_id)
    REFERENCES public.auditoriums(id)
    ON DELETE CASCADE;

ALTER TABLE public.showtimes
    ADD CONSTRAINT showtimes_movie_id_fkey
    FOREIGN KEY (movie_id)
    REFERENCES public.movies(tmdb_id)
    ON DELETE CASCADE;


-- ============================================================
-- 13. NOTIFICATIONS
-- ============================================================

CREATE TABLE public.notifications (
    id serial NOT NULL,
    user_id integer NOT NULL,
    movie_id integer NOT NULL,
    status varchar(20) DEFAULT 'pending' NOT NULL,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    notified_at timestamp,
    updated_at timestamp DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT notifications_pkey PRIMARY KEY (id),

    CONSTRAINT notifications_status_check
        CHECK (status IN ('pending', 'sent', 'cancelled')),

    CONSTRAINT fk_notifications_movie
        FOREIGN KEY (movie_id)
        REFERENCES public.movies(tmdb_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE
);

CREATE UNIQUE INDEX idx_notifications_user_movie
    ON public.notifications (user_id, movie_id);

CREATE INDEX idx_notifications_pending_movie
    ON public.notifications (movie_id)
    WHERE status = 'pending';


-- ============================================================
-- 14. NOTIFICATION UPDATED_AT FUNCTION AND TRIGGER
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_notification_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$function$;

CREATE TRIGGER notifications_updated_at_trigger
BEFORE UPDATE ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION public.set_notification_updated_at();


-- ============================================================
-- 15. COMMIT
-- ============================================================

COMMIT;
