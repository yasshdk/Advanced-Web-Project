-- Adminer 6.2.0 PostgreSQL 15.19 dump

DROP TABLE IF EXISTS "public"."auditoriums", "public"."bookings", "public"."movies", "public"."payments", "public"."showtimes" CASCADE;

CREATE TABLE "public"."auditoriums" (
    "id" character varying(50) NOT NULL,
    "name" character varying(100) NOT NULL,
    "capacity" integer NOT NULL,
    CONSTRAINT "auditoriums_pkey" PRIMARY KEY ("id")
);

INSERT INTO "public"."auditoriums" ("id", "name", "capacity") VALUES
('oulu-pohjola',	'Oulu: Pohjola Sali',	200),
('oulu-revontuli',	'Oulu: Revontuli Studio',	100),
('tampere-hervanta',	'Tampere: Hervanta Arena',	200),
('tampere-koski',	'Tampere: Koski Studio',	100);

CREATE TABLE "public"."movies" (
    "tmdb_id" integer NOT NULL,
    "title" character varying(255) NOT NULL,
    "poster_path" text,
    "release_date" date,
    "created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
    "overview" text,
    CONSTRAINT "movies_pkey" PRIMARY KEY ("tmdb_id")
);

-- (Movie inserts removed completely as requested)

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

CREATE TABLE "public"."showtimes" (
    "id" serial NOT NULL,
    "movie_id" integer,
    "auditorium_id" character varying(50),
    "start_time" time NOT NULL,
    "show_date" date,
    "price" numeric(10,2) DEFAULT '12.50' NOT NULL,
    CONSTRAINT "showtimes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."bookings" (
    "id" serial NOT NULL,
    "showtime_id" integer,
    "payment_id" integer,
    "seat_number" integer NOT NULL,
    "customer_email" character varying(255) NOT NULL,
    "created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX unique_seat_per_showtime ON "public"."bookings" USING btree (showtime_id, seat_number);

ALTER TABLE ONLY "public"."bookings" ADD CONSTRAINT "bookings_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES "public"."payments"(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."bookings" ADD CONSTRAINT "bookings_showtime_id_fkey" FOREIGN KEY (showtime_id) REFERENCES "public"."showtimes"(id) ON DELETE CASCADE;

ALTER TABLE ONLY "public"."showtimes" ADD CONSTRAINT "showtimes_auditorium_id_fkey" FOREIGN KEY (auditorium_id) REFERENCES "public"."auditoriums"(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."showtimes" ADD CONSTRAINT "showtimes_movie_id_fkey" FOREIGN KEY (movie_id) REFERENCES "public"."movies"(tmdb_id) ON DELETE CASCADE;