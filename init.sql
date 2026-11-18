-- ============================================================
-- CINEMA BOOKING SYSTEM - Exact Adminer-Aligned Init Script
-- PostgreSQL 15+
-- ============================================================

BEGIN;

-- ============================================================
-- 1. EXTENSIONS
-- ============================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;


-- ============================================================
-- 2. AUDITORIUMS
-- ============================================================

CREATE TABLE "public"."auditoriums" (
    "id" character varying(50) NOT NULL,
    "name" character varying(100) NOT NULL,
    "capacity" integer NOT NULL,
    CONSTRAINT "auditoriums_pkey" PRIMARY KEY ("id")
);

INSERT INTO "public"."auditoriums" ("id", "name", "capacity") VALUES
('oulu-pohjola',    'Oulu: Pohjola Sali',   200),
('oulu-revontuli',  'Oulu: Revontuli Studio',   100),
('tampere-hervanta',    'Tampere: Hervanta Arena',  200),
('tampere-koski',   'Tampere: Koski Studio',    100);


-- ============================================================
-- 3. USERS
-- ============================================================

CREATE TABLE "public"."users" (
    "id" serial NOT NULL,
    "email" character varying(255) NOT NULL,
    "password_hash" character varying(255) NOT NULL,
    "role" character varying(50) NOT NULL,
    "created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_role_check" CHECK ((((role)::text = ANY ((ARRAY['registered_user'::character varying, 'cashier'::character varying, 'admin'::character varying])::text[]))))
);

CREATE UNIQUE INDEX users_email_key ON "public"."users" USING btree (email);


-- ============================================================
-- 4. MOVIES
-- ============================================================

CREATE TABLE "public"."movies" (
    "tmdb_id" integer NOT NULL,
    "title" character varying(255) NOT NULL,
    "poster_path" text,
    "release_date" date,
    "created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
    "overview" text,
    "catalogue_category" character varying(20) DEFAULT 'on-screen' NOT NULL,
    "runtime_minutes" integer,
    "original_price" numeric(10,2) DEFAULT '12.50' NOT NULL,
    "price_increase_enabled" boolean DEFAULT false NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    CONSTRAINT "movies_pkey" PRIMARY KEY ("tmdb_id"),
    CONSTRAINT "movies_catalogue_category_check" CHECK ((((catalogue_category)::text = ANY ((ARRAY['on-screen'::character varying, 'upcoming'::character varying])::text[])))),
    CONSTRAINT "movies_runtime_positive_check" CHECK ((((runtime_minutes IS NULL) OR (runtime_minutes > 0)))),
    CONSTRAINT "movies_original_price_check" CHECK (((original_price > (0)::numeric)))
);


-- ============================================================
-- 5. PAYMENTS
-- ============================================================

CREATE TABLE "public"."payments" (
    "id" serial NOT NULL,
    "stripe_payment_intent_id" character varying(255) NOT NULL,
    "customer_email" character varying(255) NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "currency" character varying(10) DEFAULT 'usd',
    "status" character varying(50) DEFAULT 'pending',
    "created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX payments_stripe_payment_intent_id_key ON "public"."payments" USING btree (stripe_payment_intent_id);


-- ============================================================
-- 6. SHOWTIMES
-- ============================================================

CREATE TABLE "public"."showtimes" (
    "id" serial NOT NULL,
    "movie_id" integer,
    "auditorium_id" character varying(50),
    "start_time" time NOT NULL,
    "show_date" date,
    "price" numeric(10,2) DEFAULT '12.50' NOT NULL,
    "screening_type" character varying(20) DEFAULT 'public' NOT NULL,
    "original_price" numeric(10,2) DEFAULT '12.50' NOT NULL,
    "price_increase_enabled" boolean DEFAULT false NOT NULL,
    "ends_at" timestamp,
    CONSTRAINT "showtimes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "showtimes_screening_type_check" CHECK ((((screening_type)::text = ANY ((ARRAY['public'::character varying, 'private'::character varying])::text[])))),
    CONSTRAINT "showtimes_original_price_check" CHECK (((original_price > (0)::numeric)))
);


-- ============================================================
-- 7. SHOWTIME END-TIME FUNCTION & TRIGGER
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

    -- Adds runtime + 15-minute buffer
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
-- 8. AUDITORIUM OVERLAP PROTECTION (GIST CONSTRAINT)
-- ============================================================

CREATE INDEX showtimes_no_auditorium_overlap ON "public"."showtimes" USING gist (auditorium_id, tsrange((show_date + start_time), ends_at, '[)'::text)) WHERE ((auditorium_id IS NOT NULL) AND (show_date IS NOT NULL) AND (ends_at IS NOT NULL));


-- ============================================================
-- 9. BOOKINGS (Includes user_id, reservation_group_id, counts, and total_price)
-- ============================================================

CREATE TABLE "public"."bookings" (
    "id" serial NOT NULL,
    "user_id" integer,
    "reservation_group_id" character varying(100),
    "showtime_id" integer,
    "payment_id" integer,
    "seat_number" integer NOT NULL,
    "customer_email" character varying(255) NOT NULL,
    "status" character varying(30) DEFAULT 'confirmed' NOT NULL,
    "expires_at" timestamp,
    "adult_count" integer DEFAULT 0 NOT NULL,
    "child_count" integer DEFAULT 0 NOT NULL,
    "total_price" numeric(10,2) DEFAULT 0.00 NOT NULL,
    "created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bookings_status_check" CHECK ((((status)::text = ANY ((ARRAY['reserved'::character varying, 'confirmed'::character varying, 'cancelled'::character varying])::text[]))))
);

CREATE UNIQUE INDEX unique_seat_per_showtime ON "public"."bookings" USING btree (showtime_id, seat_number);
CREATE INDEX idx_bookings_reservation_group ON "public"."bookings" USING btree (reservation_group_id);


-- ============================================================
-- 10. PRIVATE SCREENING REQUESTS
-- ============================================================

CREATE TABLE "public"."private_screening_requests" (
    "id" serial NOT NULL,
    "auditorium_id" character varying(50) NOT NULL,
    "movie_id" integer,
    "requested_movie_title" character varying(255),
    "preferred_date" date NOT NULL,
    "preferred_start_time" time NOT NULL,
    "duration_minutes" integer DEFAULT '120' NOT NULL,
    "guest_count" integer NOT NULL,
    "company_name" character varying(255) NOT NULL,
    "contact_person" character varying(255) NOT NULL,
    "email" character varying(255) NOT NULL,
    "phone" character varying(50) NOT NULL,
    "refreshments" boolean NOT NULL,
    "additional_notes" text,
    "status" character varying(30) DEFAULT 'pending' NOT NULL,
    "showtime_id" integer,
    "admin_notes" text,
    "created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" timestamp,
    CONSTRAINT "private_screening_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "private_screening_requests_duration_minutes_check" CHECK ((((duration_minutes >= 30) AND (duration_minutes <= 600)))),
    CONSTRAINT "private_screening_requests_guest_count_check" CHECK (((guest_count > 0))),
    CONSTRAINT "private_screening_requests_status_check" CHECK ((((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'cancelled'::character varying])::text[]))))
);

CREATE UNIQUE INDEX private_screening_requests_showtime_id_key ON "public"."private_screening_requests" USING btree (showtime_id);

CREATE INDEX private_screening_status_idx ON "public"."private_screening_requests" USING btree (status);

CREATE INDEX private_screening_date_idx ON "public"."private_screening_requests" USING btree (preferred_date);


-- ============================================================
-- 11. FOREIGN KEY CONSTRAINTS
-- ============================================================

ALTER TABLE ONLY "public"."bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY (user_id) REFERENCES "public"."users"(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."bookings" ADD CONSTRAINT "bookings_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES "public"."payments"(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."bookings" ADD CONSTRAINT "bookings_showtime_id_fkey" FOREIGN KEY (showtime_id) REFERENCES "public"."showtimes"(id) ON DELETE CASCADE;

ALTER TABLE ONLY "public"."private_screening_requests" ADD CONSTRAINT "private_screening_requests_auditorium_id_fkey" FOREIGN KEY (auditorium_id) REFERENCES "public"."auditoriums"(id);
ALTER TABLE ONLY "public"."private_screening_requests" ADD CONSTRAINT "private_screening_requests_movie_id_fkey" FOREIGN KEY (movie_id) REFERENCES "public"."movies"(tmdb_id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."private_screening_requests" ADD CONSTRAINT "private_screening_requests_showtime_id_fkey" FOREIGN KEY (showtime_id) REFERENCES "public"."showtimes"(id) ON DELETE SET NULL;

ALTER TABLE ONLY "public"."showtimes" ADD CONSTRAINT "showtimes_auditorium_id_fkey" FOREIGN KEY (auditorium_id) REFERENCES "public"."auditoriums"(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."showtimes" ADD CONSTRAINT "showtimes_movie_id_fkey" FOREIGN KEY (movie_id) REFERENCES "public"."movies"(tmdb_id) ON DELETE CASCADE;

COMMIT;