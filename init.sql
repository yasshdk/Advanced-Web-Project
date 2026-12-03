-- ============================================================
-- RIO THEATERS - PostgreSQL database initialization
-- Based on the Adminer 6.2.0 dump supplied by the user.
-- PostgreSQL 15+
--
-- Creates the database objects from the supplied dump.
-- Existing row data is included ONLY for:
--   - public.auditoriums
--   - public.business_rules
--
-- Run ONLY against a fresh/empty database.
-- This is an initialization script, NOT a production migration.
-- ============================================================

BEGIN;

-- ============================================================
-- 1. SCHEMA AND EXTENSIONS
-- ============================================================

CREATE SCHEMA IF NOT EXISTS public;
COMMENT ON SCHEMA public IS 'standard public schema';
SET search_path TO public;

-- Required by the GiST index on (auditorium_id, time range).
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============================================================
-- 2. CLEAN EXISTING OBJECTS (fresh database expected)
-- ============================================================

DROP TABLE IF EXISTS
    public.bookings,
    public.loyalty_accounts,
    public.notifications,
    public.private_screening_invoices,
    public.private_screening_requests,
    public.showtimes,
    public.payments,
    public.movies,
    public.users,
    public.auditoriums,
    public.business_rules
CASCADE;

DROP FUNCTION IF EXISTS public.set_showtime_end_time() CASCADE;
DROP FUNCTION IF EXISTS public.update_notifications_updated_at() CASCADE;

-- ============================================================
-- 3. FUNCTIONS
-- ============================================================

CREATE FUNCTION public.set_showtime_end_time()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    movie_runtime INTEGER;
    screening_buffer INTEGER;
    commercial_buffer INTEGER;
BEGIN
    IF NEW.show_date IS NULL
       OR NEW.start_time IS NULL
       OR NEW.movie_id IS NULL THEN
        NEW.ends_at := NULL;
        RETURN NEW;
    END IF;

    -- On INSERT, preserve an end time supplied by the application.
    IF TG_OP = 'INSERT' AND NEW.ends_at IS NOT NULL THEN
        RETURN NEW;
    END IF;

    -- On UPDATE, preserve an explicitly changed end time.
    IF TG_OP = 'UPDATE'
       AND NEW.ends_at IS DISTINCT FROM OLD.ends_at THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE'
       AND NEW.movie_id IS NOT DISTINCT FROM OLD.movie_id
       AND NEW.show_date IS NOT DISTINCT FROM OLD.show_date
       AND NEW.start_time IS NOT DISTINCT FROM OLD.start_time THEN
        RETURN NEW;
    END IF;

    SELECT COALESCE(runtime_minutes, 120)
    INTO movie_runtime
    FROM public.movies
    WHERE tmdb_id = NEW.movie_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Movie % does not exist', NEW.movie_id;
    END IF;

    SELECT screening_buffer_minutes, commercial_buffer_minutes
    INTO screening_buffer, commercial_buffer
    FROM public.business_rules
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Business rules configuration was not found';
    END IF;

    NEW.ends_at :=
        NEW.show_date + NEW.start_time
        + make_interval(
            mins => movie_runtime + screening_buffer + commercial_buffer
        );

    RETURN NEW;
END;
$$;

CREATE FUNCTION public.update_notifications_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

-- ============================================================
-- 4. AUDITORIUMS (structure + data)
-- ============================================================

CREATE TABLE public.auditoriums (
    id character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    capacity integer NOT NULL,
    location character varying(50),
    CONSTRAINT auditoriums_pkey PRIMARY KEY (id)
);

INSERT INTO public.auditoriums (id, name, capacity, location) VALUES
('oulu-pohjola', 'Oulu: Pohjola Sali', 200, 'oulu'),
('tampere-koski', 'Tampere: Koski Studio', 100, 'tampere'),
('tampere-hervanta', 'Tampere: Hervanta Arena', 200, 'tampere'),
('oulu-revontuli', 'Oulu: Revontuli Studio', 100, 'oulu');

-- ============================================================
-- 5. BUSINESS RULES (structure + data)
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
    business_time_zone character varying(100) DEFAULT 'Europe/Helsinki' NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    orphan_seat_bypass_percentage numeric(5,2) DEFAULT 85 NOT NULL,
    reservation_closure_hours integer DEFAULT 4 NOT NULL,
    loyalty_reward_count integer DEFAULT 0 NOT NULL,
    commercial_buffer_minutes integer DEFAULT 12 NOT NULL,
    premiere_surcharge numeric(5,2) DEFAULT 0 NOT NULL,
    loyalty_discount_percentage numeric(5,2) DEFAULT 50.00 NOT NULL,
    CONSTRAINT business_rules_pkey PRIMARY KEY (id),
    CONSTRAINT business_rules_id_check CHECK (id = 1),
    CONSTRAINT business_rules_max_seats_per_booking_check CHECK (max_seats_per_booking >= 1),
    CONSTRAINT business_rules_seat_hold_duration_check CHECK (seat_hold_duration >= 1),
    CONSTRAINT business_rules_checkout_hold_duration_check CHECK (checkout_hold_duration >= 1),
    CONSTRAINT business_rules_child_discount_check CHECK (child_discount >= 0 AND child_discount <= 100),
    CONSTRAINT business_rules_standard_ticket_price_check CHECK (standard_ticket_price >= 0),
    CONSTRAINT business_rules_max_unpaid_reservations_check CHECK (max_unpaid_reservations >= 0),
    CONSTRAINT business_rules_scheduling_window_days_check CHECK (scheduling_window_days >= 1),
    CONSTRAINT business_rules_screening_buffer_minutes_check CHECK (screening_buffer_minutes >= 0),
    CONSTRAINT business_rules_orphan_seat_bypass_percentage_check
        CHECK (orphan_seat_bypass_percentage >= 0 AND orphan_seat_bypass_percentage <= 100),
    CONSTRAINT business_rules_reservation_closure_hours_check CHECK (reservation_closure_hours >= 0),
    CONSTRAINT business_rules_loyalty_reward_check CHECK (loyalty_reward_count >= 0),
    CONSTRAINT business_rules_commercial_buffer_minutes_check CHECK (commercial_buffer_minutes >= 0),
    CONSTRAINT business_rules_premiere_surcharge_check CHECK (premiere_surcharge >= 0 AND premiere_surcharge <= 100),
    CONSTRAINT business_rules_loyalty_discount_percentage_check
        CHECK (loyalty_discount_percentage >= 0 AND loyalty_discount_percentage <= 100)
);

INSERT INTO public.business_rules (
    id, max_seats_per_booking, seat_hold_duration, checkout_hold_duration,
    child_discount, standard_ticket_price, max_unpaid_reservations,
    scheduling_window_days, screening_buffer_minutes, business_time_zone,
    updated_at, orphan_seat_bypass_percentage, reservation_closure_hours,
    loyalty_reward_count, commercial_buffer_minutes, premiere_surcharge,
    loyalty_discount_percentage
) VALUES (
    1, 6, 3, 10, 50.00, 12.00, 6, 15, 15, 'Europe/Helsinki',
    '2026-12-01 17:08:04.579061+00', 85.00, 4, 10, 5, 0.00, 50.00
);

-- ============================================================
-- 6. USERS
-- ============================================================

CREATE TABLE public.users (
    id serial NOT NULL,
    email character varying(255) NOT NULL,
    password_hash character varying(255) NOT NULL,
    role character varying(50) NOT NULL,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    loyalty_ticket_count integer DEFAULT 0 NOT NULL,
    loyalty_rewards_available integer DEFAULT 0 NOT NULL,
    CONSTRAINT users_pkey PRIMARY KEY (id),
    CONSTRAINT users_role_check
        CHECK (role IN ('registered_user', 'cashier', 'admin'))
);

CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email);

-- ============================================================
-- 7. MOVIES
-- ============================================================

CREATE TABLE public.movies (
    tmdb_id integer NOT NULL,
    title character varying(255) NOT NULL,
    poster_path text,
    release_date date,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    overview text,
    catalogue_category character varying(20) DEFAULT 'on-screen' NOT NULL,
    runtime_minutes integer,
    original_price numeric(10,2) DEFAULT 12.50 NOT NULL,
    price_increase_enabled boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    finnish_certification character varying(10),
    tmdb_rating numeric(3,1),
    kavi_data jsonb,
    requires_age_verification boolean DEFAULT false NOT NULL,
    CONSTRAINT movies_pkey PRIMARY KEY (tmdb_id),
    CONSTRAINT movies_catalogue_category_check
        CHECK (catalogue_category IN ('on-screen', 'upcoming')),
    CONSTRAINT movies_runtime_positive_check
        CHECK (runtime_minutes IS NULL OR runtime_minutes > 0),
    CONSTRAINT movies_original_price_check CHECK (original_price > 0)
);

-- ============================================================
-- 8. PAYMENTS
-- ============================================================

CREATE TABLE public.payments (
    id serial NOT NULL,
    stripe_payment_intent_id character varying(255),
    customer_email character varying(255),
    amount numeric(10,2) NOT NULL,
    currency character varying(10) DEFAULT 'usd',
    status character varying(50) DEFAULT 'pending',
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    payment_method character varying(20) DEFAULT 'stripe' NOT NULL,
    processed_by_user_id integer,
    external_reference character varying(255),
    CONSTRAINT payments_pkey PRIMARY KEY (id),
    CONSTRAINT payments_payment_method_check
        CHECK (payment_method IN ('stripe', 'cash', 'card'))
);

CREATE UNIQUE INDEX payments_stripe_payment_intent_id_key
    ON public.payments USING btree (stripe_payment_intent_id);

-- ============================================================
-- 9. SHOWTIMES
-- ============================================================

CREATE TABLE public.showtimes (
    id serial NOT NULL,
    movie_id integer,
    auditorium_id character varying(50),
    start_time time NOT NULL,
    show_date date,
    price numeric(10,2) DEFAULT 12.50 NOT NULL,
    screening_type character varying(20) DEFAULT 'public' NOT NULL,
    original_price numeric(10,2) DEFAULT 12.50 NOT NULL,
    price_increase_enabled boolean DEFAULT false NOT NULL,
    ends_at timestamp,
    CONSTRAINT showtimes_pkey PRIMARY KEY (id),
    CONSTRAINT showtimes_screening_type_check
        CHECK (screening_type IN ('public', 'private')),
    CONSTRAINT showtimes_original_price_check CHECK (original_price > 0)
);

-- This reproduces the GiST index from the supplied dump.
-- Note: it is an index, not an exclusion constraint; it does not itself
-- reject overlapping showtimes.
CREATE INDEX showtimes_no_auditorium_overlap
    ON public.showtimes USING gist (
        auditorium_id,
        tsrange((show_date + start_time), ends_at, '[)')
    )
    WHERE auditorium_id IS NOT NULL
      AND show_date IS NOT NULL
      AND ends_at IS NOT NULL;

CREATE TRIGGER showtime_end_time_trigger
BEFORE INSERT OR UPDATE OF movie_id, show_date, start_time, ends_at
ON public.showtimes
FOR EACH ROW
EXECUTE FUNCTION public.set_showtime_end_time();

-- ============================================================
-- 10. PRIVATE SCREENING REQUESTS
-- ============================================================

CREATE TABLE public.private_screening_requests (
    id serial NOT NULL,
    auditorium_id character varying(50) NOT NULL,
    movie_id integer,
    requested_movie_title character varying(255),
    preferred_date date,
    preferred_start_time time NOT NULL,
    duration_minutes integer DEFAULT 120 NOT NULL,
    guest_count integer NOT NULL,
    company_name character varying(255) NOT NULL,
    contact_person character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(50) NOT NULL,
    refreshments boolean NOT NULL,
    additional_notes text,
    status character varying(30) DEFAULT 'pending' NOT NULL,
    showtime_id integer,
    admin_notes text,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    reviewed_at timestamp,
    location character varying(50),
    y_tunnus character varying(20),
    catering_type character varying(30),
    early_date_requested boolean DEFAULT false NOT NULL,
    admin_selected_date date,
    admin_selected_start_time time,
    CONSTRAINT private_screening_requests_pkey PRIMARY KEY (id),
    CONSTRAINT private_screening_requests_duration_minutes_check
        CHECK (duration_minutes >= 30 AND duration_minutes <= 600),
    CONSTRAINT private_screening_requests_guest_count_check CHECK (guest_count > 0),
    CONSTRAINT private_screening_requests_status_check
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'))
);

CREATE UNIQUE INDEX private_screening_requests_showtime_id_key
    ON public.private_screening_requests USING btree (showtime_id);
CREATE INDEX private_screening_status_idx
    ON public.private_screening_requests USING btree (status);
CREATE INDEX private_screening_date_idx
    ON public.private_screening_requests USING btree (preferred_date);

-- ============================================================
-- 11. PRIVATE SCREENING INVOICES
-- ============================================================

CREATE TABLE public.private_screening_invoices (
    id serial NOT NULL,
    private_screening_request_id integer NOT NULL,
    invoice_number character varying(50) NOT NULL,
    price numeric(10,2) NOT NULL,
    vat_rate numeric(5,2) DEFAULT 0 NOT NULL,
    total_amount numeric(10,2) NOT NULL,
    due_date date NOT NULL,
    screening_date date NOT NULL,
    screening_time time NOT NULL,
    status character varying(20) DEFAULT 'unsent' NOT NULL,
    sent_at timestamp,
    paid_at timestamp,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT private_screening_invoices_pkey PRIMARY KEY (id),
    CONSTRAINT private_screening_invoices_status_check
        CHECK (status IN ('unsent', 'sent', 'paid')),
    CONSTRAINT private_screening_invoices_price_check CHECK (price >= 0),
    CONSTRAINT private_screening_invoices_vat_rate_check CHECK (vat_rate >= 0),
    CONSTRAINT private_screening_invoices_total_amount_check CHECK (total_amount >= 0)
);

CREATE UNIQUE INDEX private_screening_invoices_private_screening_request_id_key
    ON public.private_screening_invoices USING btree (private_screening_request_id);
CREATE UNIQUE INDEX private_screening_invoices_invoice_number_key
    ON public.private_screening_invoices USING btree (invoice_number);

-- ============================================================
-- 12. BOOKINGS
-- ============================================================

CREATE TABLE public.bookings (
    id serial NOT NULL,
    showtime_id integer,
    payment_id integer,
    seat_number integer NOT NULL,
    customer_email character varying(255),
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    status character varying(30) DEFAULT 'confirmed' NOT NULL,
    expires_at timestamp,
    user_id integer,
    adult_count integer DEFAULT 0 NOT NULL,
    child_count integer DEFAULT 0 NOT NULL,
    total_price numeric(10,2) DEFAULT 0.00 NOT NULL,
    reservation_group_id character varying(100),
    booking_type character varying DEFAULT 'public' NOT NULL,
    private_screening_request_id integer,
    stripe_checkout_session_id character varying(255),
    guest_session_id uuid,
    loyalty_reward_claimed boolean DEFAULT false NOT NULL,
    CONSTRAINT bookings_pkey PRIMARY KEY (id),
    CONSTRAINT bookings_status_check
        CHECK (status IN ('reserved', 'confirmed', 'cancelled'))
);

CREATE INDEX idx_bookings_reservation_group
    ON public.bookings USING btree (reservation_group_id);
CREATE UNIQUE INDEX unique_active_seat_per_showtime
    ON public.bookings USING btree (showtime_id, seat_number)
    WHERE status IN ('reserved', 'confirmed');
CREATE INDEX idx_bookings_checkout_expiration
    ON public.bookings USING btree (expires_at)
    WHERE status = 'reserved' AND stripe_checkout_session_id IS NOT NULL;

-- ============================================================
-- 13. LOYALTY ACCOUNTS
-- ============================================================

CREATE TABLE public.loyalty_accounts (
    user_id integer NOT NULL,
    qualifying_tickets integer DEFAULT 0 NOT NULL,
    updated_at timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT loyalty_accounts_pkey PRIMARY KEY (user_id),
    CONSTRAINT loyalty_accounts_qualifying_tickets_check CHECK (qualifying_tickets >= 0)
);

-- ============================================================
-- 14. NOTIFICATIONS
-- ============================================================

CREATE TABLE public.notifications (
    id serial NOT NULL,
    user_id integer NOT NULL,
    movie_id integer NOT NULL,
    status character varying(20) DEFAULT 'pending' NOT NULL,
    created_at timestamp DEFAULT CURRENT_TIMESTAMP,
    notified_at timestamp,
    updated_at timestamp DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT notifications_pkey PRIMARY KEY (id),
    CONSTRAINT notifications_status_check
        CHECK (status IN ('pending', 'sent', 'cancelled'))
);

CREATE UNIQUE INDEX idx_notifications_user_movie
    ON public.notifications USING btree (user_id, movie_id);
CREATE INDEX idx_notifications_pending_movie
    ON public.notifications USING btree (movie_id)
    WHERE status = 'pending';

CREATE TRIGGER trg_notifications_updated_at
BEFORE UPDATE ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION public.update_notifications_updated_at();

-- ============================================================
-- 15. FOREIGN KEYS
-- ============================================================

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_payment_id_fkey
    FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_private_screening_request_id_fkey
    FOREIGN KEY (private_screening_request_id)
    REFERENCES public.private_screening_requests(id);
ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_showtime_id_fkey
    FOREIGN KEY (showtime_id) REFERENCES public.showtimes(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.loyalty_accounts
    ADD CONSTRAINT loyalty_accounts_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fk_notifications_movie
    FOREIGN KEY (movie_id) REFERENCES public.movies(tmdb_id) ON DELETE CASCADE;
ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_processed_by_user_id_fkey
    FOREIGN KEY (processed_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.private_screening_invoices
    ADD CONSTRAINT private_screening_invoices_private_screening_request_id_fkey
    FOREIGN KEY (private_screening_request_id)
    REFERENCES public.private_screening_requests(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.private_screening_requests
    ADD CONSTRAINT private_screening_requests_auditorium_id_fkey
    FOREIGN KEY (auditorium_id) REFERENCES public.auditoriums(id);
ALTER TABLE ONLY public.private_screening_requests
    ADD CONSTRAINT private_screening_requests_movie_id_fkey
    FOREIGN KEY (movie_id) REFERENCES public.movies(tmdb_id) ON DELETE SET NULL;
ALTER TABLE ONLY public.private_screening_requests
    ADD CONSTRAINT private_screening_requests_showtime_id_fkey
    FOREIGN KEY (showtime_id) REFERENCES public.showtimes(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.showtimes
    ADD CONSTRAINT showtimes_auditorium_id_fkey
    FOREIGN KEY (auditorium_id) REFERENCES public.auditoriums(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.showtimes
    ADD CONSTRAINT showtimes_movie_id_fkey
    FOREIGN KEY (movie_id) REFERENCES public.movies(tmdb_id) ON DELETE RESTRICT;

-- ============================================================
-- 16. SEQUENCE VALUES FROM THE SUPPLIED DUMP
-- Preserve next-ID positions without restoring table rows.
-- ============================================================

SELECT setval('public.bookings_id_seq', 502, true);
SELECT setval('public.notifications_id_seq', 3, true);
SELECT setval('public.payments_id_seq', 54, true);
SELECT setval('public.private_screening_invoices_id_seq', 4, true);
SELECT setval('public.private_screening_requests_id_seq', 11, true);
SELECT setval('public.showtimes_id_seq', 90, true);
SELECT setval('public.users_id_seq', 13, true);

COMMIT;

-- ============================================================
-- END OF INITIALIZATION SCRIPT
-- ============================================================
