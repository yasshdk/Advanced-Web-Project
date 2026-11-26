-- ============================================================
-- CINEMA BOOKING SYSTEM - Production-Aligned Init Script
-- PostgreSQL 15+
--
-- Creates a fresh database schema matching the current
-- production structure, including cashier payment support.
--
-- IMPORTANT:
-- Run only on an empty database.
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
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT users_pkey PRIMARY KEY (id),

    CONSTRAINT users_role_check
        CHECK (role IN ('registered_user', 'cashier', 'admin'))
);

CREATE UNIQUE INDEX users_email_key
    ON public.users USING btree (email);


-- ============================================================
-- 4. MOVIES
-- ============================================================

CREATE TABLE public.movies (
    tmdb_id integer NOT NULL,
    title varchar(255) NOT NULL,
    poster_path text,
    release_date date,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    overview text,

    catalogue_category varchar(20)
        DEFAULT 'on-screen' NOT NULL,

    runtime_minutes integer,

    original_price numeric(10,2)
        DEFAULT 12.50 NOT NULL,

    price_increase_enabled boolean
        DEFAULT false NOT NULL,

    is_active boolean
        DEFAULT true NOT NULL,

    -- Additional production columns
    finnish_certification varchar(10),
    tmdb_rating numeric(3,1),
    kavi_data jsonb,

    CONSTRAINT movies_pkey PRIMARY KEY (tmdb_id),

    CONSTRAINT movies_catalogue_category_check
        CHECK (catalogue_category IN ('on-screen', 'upcoming')),

    CONSTRAINT movies_runtime_minutes_check
        CHECK (runtime_minutes IS NULL OR runtime_minutes > 0),

    CONSTRAINT movies_original_price_check
        CHECK (original_price > 0)
);


-- ============================================================
-- 5. PAYMENTS
-- Supports:
--   1. Online Stripe payments
--   2. Cashier cash payments
--   3. Cashier physical card-terminal payments
-- ============================================================

CREATE TABLE public.payments (
    id serial NOT NULL,

    -- Stripe reference is NULL for cash and physical card payments.
    stripe_payment_intent_id varchar(255),

    -- Optional for walk-in customers.
    customer_email varchar(255),

    amount numeric(10,2) NOT NULL,

    currency varchar(10) DEFAULT 'usd',

    status varchar(50) DEFAULT 'pending',

    -- Payment method used by the customer.
    payment_method varchar(20)
        DEFAULT 'stripe' NOT NULL,

    -- Cashier or admin who processed an in-person payment.
    processed_by_user_id integer,

    -- Optional cash receipt or physical card-terminal reference.
    external_reference varchar(255),

    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT payments_pkey PRIMARY KEY (id),

    CONSTRAINT payments_payment_method_check
        CHECK (payment_method IN ('stripe', 'cash', 'card')),

    CONSTRAINT payments_processed_by_user_id_fkey
        FOREIGN KEY (processed_by_user_id)
        REFERENCES public.users(id)
        ON DELETE SET NULL
);

-- Stripe payment intent IDs must remain unique.
-- PostgreSQL permits multiple NULL values in a unique index.
CREATE UNIQUE INDEX payments_stripe_payment_intent_id_key
    ON public.payments USING btree (stripe_payment_intent_id);

CREATE INDEX payments_processed_by_user_id_idx
    ON public.payments USING btree (processed_by_user_id);


-- ============================================================
-- 6. SHOWTIMES
-- ============================================================

CREATE TABLE public.showtimes (
    id serial NOT NULL,
    movie_id integer,
    auditorium_id varchar(50),
    start_time time without time zone NOT NULL,
    show_date date,

    price numeric(10,2)
        DEFAULT 12.50 NOT NULL,

    screening_type varchar(20)
        DEFAULT 'public' NOT NULL,

    original_price numeric(10,2)
        DEFAULT 12.50 NOT NULL,

    price_increase_enabled boolean
        DEFAULT false NOT NULL,

    ends_at timestamp without time zone,

    CONSTRAINT showtimes_pkey PRIMARY KEY (id),

    CONSTRAINT showtimes_screening_type_check
        CHECK (screening_type IN ('public', 'private')),

    CONSTRAINT showtimes_original_price_check
        CHECK (original_price > 0)
);


-- ============================================================
-- 7. SHOWTIME END-TIME FUNCTION & TRIGGER
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_showtime_end_time()
RETURNS TRIGGER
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

    -- Runtime plus 15-minute buffer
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
-- 8. SHOWTIME AUDITORIUM OVERLAP INDEX
-- ============================================================

CREATE INDEX showtimes_no_auditorium_overlap
ON public.showtimes
USING gist (
    auditorium_id,
    tsrange(
        (show_date + start_time),
        ends_at,
        '[)'
    )
)
WHERE (
    auditorium_id IS NOT NULL
    AND show_date IS NOT NULL
    AND ends_at IS NOT NULL
);


-- ============================================================
-- 9. BOOKINGS
-- Includes public bookings, cashier bookings and reservations.
-- ============================================================

CREATE TABLE public.bookings (
    id serial NOT NULL,

    showtime_id integer,
    payment_id integer,

    seat_number integer NOT NULL,

    -- Optional for walk-in customers.
    customer_email varchar(255),

    created_at timestamp without time zone
        DEFAULT CURRENT_TIMESTAMP,

    status varchar(30)
        DEFAULT 'confirmed' NOT NULL,

    expires_at timestamp without time zone,

    user_id integer,

    adult_count integer
        DEFAULT 0 NOT NULL,

    child_count integer
        DEFAULT 0 NOT NULL,

    total_price numeric(10,2)
        DEFAULT 0 NOT NULL,

    reservation_group_id varchar(100),

    -- Existing production-specific fields
    booking_type varchar
        DEFAULT 'public' NOT NULL,

    private_screening_request_id integer,

    CONSTRAINT bookings_pkey PRIMARY KEY (id),

    CONSTRAINT bookings_status_check
        CHECK (status IN ('reserved', 'confirmed', 'cancelled')),

    CONSTRAINT bookings_booking_type_check
        CHECK (booking_type IN ('public', 'private'))
);

-- One seat can only be booked once per showtime.
CREATE UNIQUE INDEX unique_seat_per_showtime
    ON public.bookings USING btree (showtime_id, seat_number);

CREATE INDEX bookings_reservation_group_id_idx
    ON public.bookings USING btree (reservation_group_id);


-- ============================================================
-- 10. PRIVATE SCREENING REQUESTS
-- ============================================================

CREATE TABLE public.private_screening_requests (
    id serial NOT NULL,

    auditorium_id varchar(50) NOT NULL,

    movie_id integer,

    requested_movie_title varchar(255),

    preferred_date date NOT NULL,

    preferred_start_time time without time zone NOT NULL,

    duration_minutes integer
        DEFAULT 120 NOT NULL,

    guest_count integer NOT NULL,

    company_name varchar(255) NOT NULL,

    contact_person varchar(255) NOT NULL,

    email varchar(255) NOT NULL,

    phone varchar(50) NOT NULL,

    refreshments boolean NOT NULL,

    additional_notes text,

    status varchar(30)
        DEFAULT 'pending' NOT NULL,

    showtime_id integer,

    admin_notes text,

    created_at timestamp without time zone
        DEFAULT CURRENT_TIMESTAMP,

    reviewed_at timestamp without time zone,

    CONSTRAINT private_screening_requests_pkey PRIMARY KEY (id),

    CONSTRAINT private_screening_duration_check
        CHECK (duration_minutes >= 30 AND duration_minutes <= 600),

    CONSTRAINT private_screening_requests_guest_count_check
        CHECK (guest_count > 0),

    CONSTRAINT private_screening_requests_status_check
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'))
);

CREATE UNIQUE INDEX private_screening_requests_showtime_id_key
    ON public.private_screening_requests USING btree (showtime_id);

CREATE INDEX private_screening_requests_status_idx
    ON public.private_screening_requests USING btree (status);

CREATE INDEX private_screening_requests_preferred_date_idx
    ON public.private_screening_requests USING btree (preferred_date);


-- Upcoming movie notification requests
CREATE TABLE public.upcoming_movie_notifications (
    id serial NOT NULL,
    email varchar(255) NOT NULL,
    requested_at timestamp without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    customer_id integer,
    movie_id integer NOT NULL,

    CONSTRAINT upcoming_movie_notifications_pkey PRIMARY KEY (id),
    CONSTRAINT upcoming_movie_notifications_customer_id_fkey
        FOREIGN KEY (customer_id)
        REFERENCES public.users(id)
        ON DELETE SET NULL
);

-- ============================================================
-- 11. FOREIGN KEY CONSTRAINTS
-- ============================================================

-- Bookings
ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES public.users(id)
    ON DELETE SET NULL;

ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_payment_id_fkey
    FOREIGN KEY (payment_id)
    REFERENCES public.payments(id)
    ON DELETE CASCADE;

ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_showtime_id_fkey
    FOREIGN KEY (showtime_id)
    REFERENCES public.showtimes(id)
    ON DELETE CASCADE;

-- Preserve the production private-screening relationship.
-- Default NO ACTION behavior is intentional.
ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_private_screening_request_fkey
    FOREIGN KEY (private_screening_request_id)
    REFERENCES public.private_screening_requests(id);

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
-- 12. MOVIE NOTIFICATIONS
-- Registered users can subscribe to a movie and receive an
-- email when it becomes available for public booking.
-- ============================================================

CREATE TABLE public.notifications (
    id serial NOT NULL,

    user_id integer NOT NULL,

    movie_id integer NOT NULL,

    status varchar(20)
        DEFAULT 'pending' NOT NULL,

    created_at timestamp without time zone
        DEFAULT CURRENT_TIMESTAMP,

    notified_at timestamp without time zone,

    updated_at timestamp without time zone
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT notifications_pkey PRIMARY KEY (id),

    CONSTRAINT notifications_status_check
        CHECK (status IN ('pending', 'sent', 'cancelled')),

    CONSTRAINT notifications_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT notifications_movie_id_fkey
        FOREIGN KEY (movie_id)
        REFERENCES public.movies(tmdb_id)
        ON DELETE CASCADE
);

-- A user can subscribe to a particular movie only once.
CREATE UNIQUE INDEX notifications_user_movie_key
    ON public.notifications USING btree (user_id, movie_id);

-- Quickly find pending subscriptions for a movie.
CREATE INDEX notifications_pending_movie_idx
    ON public.notifications USING btree (movie_id)
    WHERE status = 'pending';

-- ============================================================
-- Keep updated_at current whenever a notification is modified.
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_notification_updated_at()
RETURNS TRIGGER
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
-- 13. COMMIT
-- ============================================================

COMMIT;
