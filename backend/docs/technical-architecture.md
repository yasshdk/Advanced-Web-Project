# Technical Architecture and Design

## 1. Introduction

This document describes the technical architecture, technologies, application components, database design, security measures and external integrations used in the cinema booking application.

The application is a full-stack web application that allows customers to browse movies, view screening times, reserve seats and complete payments. It also provides functionality for registered users, cashiers and administrators.

The system is built using:

- **Frontend:** React
- **Backend:** Node.js and Express.js
- **Database:** PostgreSQL
- **Containerisation:** Docker and Docker Compose
- **API documentation:** Swagger / OpenAPI
- **Payment processing:** Stripe

The application also integrates with external services for movie information, email delivery, CAPTCHA verification and other supporting functionality.

---

## 2. System Architecture Overview

The application follows a client-server architecture. The frontend communicates with the backend through HTTP API requests, while the backend handles business logic, authentication, database operations and external service integrations.

### 2.1 Main Components

| Component               | Technology     | Responsibility                                                            |
| ----------------------- | -------------- | ------------------------------------------------------------------------- |
| Frontend                | React          | User interface, navigation, forms and booking interactions                |
| Backend                 | Node.js        | Server-side application runtime                                           |
| API framework           | Express.js     | API routes, request handling and middleware                               |
| Database                | PostgreSQL     | Persistent storage of users, movies, bookings, payments and other records |
| Database administration | Adminer        | Database inspection and administration during development                 |
| Containerisation        | Docker         | Runs application services in containers                                   |
| Service orchestration   | Docker Compose | Starts and manages the application containers                             |
| API documentation       | Swagger        | Documents and allows exploration of API endpoints                         |
| Email testing           | Mailpit        | Captures test emails during development                                   |

### 2.2 High-Level Architecture

The main communication flow is:

1. The user interacts with the React frontend.
2. React sends an API request to the Express backend.
3. Express receives the request and applies relevant middleware.
4. The backend validates the request and executes the required business logic.
5. Database models or queries communicate with PostgreSQL.
6. PostgreSQL returns the requested data or operation result.
7. Express sends an HTTP response to the frontend.
8. React updates the interface based on the response.

External services communicate with the backend where required, for example when processing payments or sending emails.

### 2.3 Architecture Diagram

The system architecture diagram in the project's Miro workspace illustrates the relationship between:

- Guest, registered user, cashier and administrator roles.
- React frontend.
- Express backend and API routes.
- Authentication and business logic.
- PostgreSQL database.
- External services.
- CI/CD and deployment processes.

The diagram should be read alongside this document for a visual representation of the system.

---

## 3. Technology Selection and Development Decisions

### 3.1 React

React was selected for the frontend because it supports a component-based approach to building user interfaces.

This is useful for the cinema booking application because different parts of the interface can be developed as reusable components, such as:

- Movie listings and movie details.
- Screening information.
- Seat selection.
- Booking forms.
- Login and registration forms.
- User and administrator interfaces.

React also supports dynamic interface updates, which are important when users select seats, change booking details or receive payment results.

### 3.2 Node.js and Express.js

Node.js was selected as the backend runtime, with Express.js providing the API framework.

Express allows the application to organise backend functionality into routes and middleware. This makes it possible to separate responsibilities such as:

- Authentication.
- User management.
- Movie information.
- Screening management.
- Booking operations.
- Payment processing.
- Administrative functionality.

Node.js also supports asynchronous operations, which are useful when communicating with PostgreSQL and external services such as Stripe.

### 3.3 PostgreSQL

PostgreSQL was selected as the relational database because the application contains structured data with relationships and integrity requirements.

For example:

- A movie can have multiple showtimes.
- An auditorium can contain multiple showtimes.
- A showtime can have multiple bookings.
- A user can have multiple bookings.
- A payment can be associated with booking records.

PostgreSQL provides primary keys, foreign keys, unique constraints, check constraints, indexes, transactions, functions and triggers. These features help maintain data consistency and support the application's booking rules.

### 3.4 Docker and Docker Compose

Docker and Docker Compose are used to containerise and run the application services.

This provides a consistent development environment and reduces the need to install and configure every service manually.

Docker Compose manages the frontend, backend, database and supporting development services.

---

## 4. Frontend-to-Backend Data Flow

### 4.1 Request Lifecycle

The React frontend communicates with the backend through HTTP API requests.

A typical request follows this process:

1. A user performs an action in the frontend.
2. React sends a request to the backend API.
3. Express receives the request through the relevant route.
4. Middleware performs applicable checks, such as authentication or request validation.
5. The route calls the appropriate backend logic or database model.
6. The database operation is executed in PostgreSQL.
7. The result is returned to the backend.
8. Express sends a response with an appropriate HTTP status code and response data.
9. React uses the response to update the interface.

### 4.2 Example: Booking a Cinema Seat

When a user selects a seat:

1. The frontend sends the selected showtime and seat information to the backend.
2. The backend checks the booking information and applicable business rules.
3. PostgreSQL is used to check and create the temporary reservation.
4. The backend returns the result to the frontend.
5. The frontend displays the reservation status and allows the user to continue to checkout.

The backend is responsible for enforcing booking rules. The frontend should not be treated as the authority for whether a seat is available or whether a booking is valid.

### 4.3 API Documentation

The backend API is documented using Swagger.

During local development, the Swagger interface is available at:

`http://localhost:5000/api-docs`

The project also contains additional API documentation:

`backend/docs/API.md`

These resources describe the available endpoints and help developers understand how the frontend communicates with the backend.

---

## 5. Authentication and Authorisation

The application uses session-based authentication rather than JWT-based authentication.

### 5.1 Registration

The registration process includes:

1. The user submits an email address and password.
2. The backend validates the required fields.
3. The password is checked against the application's password requirements.
4. A Cloudflare Turnstile CAPTCHA token is verified using the Turnstile Siteverify service.
5. The password is hashed using bcrypt with a cost factor of 12.
6. The new user is stored in PostgreSQL.

The database has a unique constraint on user email addresses. If an email address already exists, the backend handles the PostgreSQL duplicate-key error and returns a conflict response.

The password requirements implemented in the registration route include:

- At least eight characters.
- At least one uppercase letter.
- At least one lowercase letter.
- At least one special character.

### 5.2 Login

The login process works as follows:

1. The user submits their email address and password.
2. The backend searches for the user by email.
3. bcrypt compares the submitted password with the stored password hash.
4. If authentication succeeds, the existing session is regenerated.
5. The session stores the user's ID, email and role.
6. The backend returns a successful response and the user's role.

If the credentials are invalid, the backend returns a general authentication error rather than revealing whether the email address or password was incorrect.

### 5.3 Session Management

The application uses Express session management.

The login route regenerates the session after successful authentication and stores:

- `userId`
- `email`
- `role`

The session secret is configured through the `SESSION_SECRET` environment variable.

The `/me` endpoint checks whether the current session contains an authenticated user and returns the user's authentication information.

The `/logout` endpoint destroys the session and clears the `connect.sid` cookie.

### 5.4 Login Rate Limiting

The login endpoint uses rate limiting to reduce repeated login attempts.

The current configuration allows:

| Setting                     | Value      |
| --------------------------- | ---------- |
| Time window                 | 15 minutes |
| Maximum attempts            | 5          |
| Response after limit        | HTTP 429   |
| Standard rate-limit headers | Enabled    |

### 5.5 User Roles

The users table supports three roles:

| Role            | Intended responsibility                                                      |
| --------------- | ---------------------------------------------------------------------------- |
| Registered User | Browse movies and screenings, make bookings and access account functionality |
| Cashier         | Handle cashier-related booking and payment operations                        |
| Admin           | Manage administrative functionality, such as screenings and application data |

The database enforces the allowed role values through a CHECK constraint.

**Important:** Returning a role to the frontend is not sufficient to protect restricted functionality. The backend must enforce permissions on protected endpoints using authentication and role-checking middleware. The exact middleware implementation and route coverage should be verified before claiming that every administrative and cashier endpoint is protected.

---

## 6. Booking and Seat Reservation Management

The booking system uses temporary seat reservations to prevent multiple users from completing a booking for the same seat.

### 6.1 Temporary Seat Holds

The application uses configurable business rules stored in the `business_rules` table.

The current default settings include:

| Setting                              | Default value |
| ------------------------------------ | ------------: |
| Initial seat reservation duration    |     3 minutes |
| Checkout reservation duration        |    10 minutes |
| Maximum seats per booking            |             6 |
| Maximum unpaid reservations          |             6 |
| Reservation closure before screening |       4 hours |

The reservation process works as follows:

1. A user selects a seat.
2. The backend creates a temporary reservation.
3. The seat is held for three minutes.
4. If the user proceeds to payment, the reservation is extended to ten minutes.
5. If payment is not completed before the hold expires, the reservation can be released.

The application has a cleanup process that runs every 60 seconds to remove expired reservations and make seats available again.

### 6.2 Preventing Duplicate Seat Reservations

The `bookings` table contains a partial unique index on:

- `showtime_id`
- `seat_number`

The index applies to bookings with a status of `reserved` or `confirmed`.

This helps prevent two active bookings from reserving the same seat for the same showtime.

The database therefore provides an additional layer of protection beyond frontend availability checks.

### 6.3 Reservation Groups

Bookings can be associated with a `reservation_group_id`.

This allows multiple seats selected as part of one booking to be processed together.

The booking group is used during payment confirmation to identify and validate the reservations associated with a Stripe checkout session.

---

## 7. Payment Processing and Stripe Integration

Stripe is used to process online payments.

The backend integrates with Stripe using its server-side SDK and environment variables.

### 7.1 Checkout Process

The general payment flow is:

1. The user selects seats and proceeds to checkout.
2. The backend creates or uses the relevant reservation group.
3. The backend creates a Stripe Checkout Session.
4. The reservation is associated with the Stripe Checkout Session.
5. The user completes payment through Stripe.
6. Stripe sends an event to the application's webhook endpoint.
7. The backend verifies the webhook signature.
8. The backend processes the payment result and updates the relevant database records.

### 7.2 Stripe Webhooks

The webhook endpoint is:

`POST /api/stripe/webhook`

The application handles the following events:

| Stripe event                               | Application behaviour                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| `checkout.session.completed`               | Processes successful checkout payments                                      |
| `checkout.session.async_payment_succeeded` | Processes successful asynchronous payments                                  |
| `checkout.session.expired`                 | Releases matching expired reservations                                      |
| `checkout.session.async_payment_failed`    | Releases matching reservations associated with failed asynchronous payments |

The webhook route requires the raw request body so that Stripe can verify the signature.

The backend uses the Stripe webhook signing secret to validate incoming events before processing them.

Invalid signatures or request bodies are rejected.

### 7.3 Successful Payment Processing

When a successful payment event is received, the backend:

1. Retrieves the latest Checkout Session from Stripe.
2. Checks that the session represents a payment and that payment status is paid.
3. Extracts and validates the reservation group, showtime and seat information.
4. Retrieves the PaymentIntent identifier.
5. Starts a PostgreSQL transaction.
6. Selects the relevant booking rows using `FOR UPDATE`.
7. Checks that the reservations match the expected showtime, seat numbers and Checkout Session.
8. Creates the payment record.
9. Confirms the reservation group.
10. Awards applicable loyalty tickets to eligible registered users.
11. Commits the transaction.
12. Sends a booking confirmation email after the database transaction has completed.

If an error occurs during the database transaction, the backend rolls it back.

Email failures are logged separately and do not undo a successfully committed booking.

### 7.4 Failed or Expired Payments

For expired or failed Checkout Sessions, the backend checks the current Stripe session status before releasing reservations.

The deletion functions operate on reservations matching the relevant reservation group and Stripe Checkout Session. This helps avoid accidentally releasing unrelated reservations.

### 7.5 Database Transactions and Concurrency

PostgreSQL transactions are used when confirming a paid reservation group.

The backend also uses row-level locking with `FOR UPDATE` when retrieving the relevant booking rows.

This helps prevent concurrent processes from modifying the same reservations during payment confirmation.

### 7.6 Webhook Idempotency: Current Protection and Known Limitation

The application contains several safeguards against duplicate processing:

- A unique database index on `stripe_payment_intent_id` prevents duplicate PaymentIntent identifiers from being stored in the payments table.
- The backend checks whether a reservation group has already been confirmed using the same payment record.
- PostgreSQL row-level locking is used during reservation confirmation.
- The backend validates the reservation group, showtime, seats and Checkout Session.
- Stripe webhook signatures are verified before processing.

These measures reduce the risk of duplicate payment records, booking confirmations and loyalty reward allocation.

However, the application does not yet implement complete persistent webhook event-level idempotency using Stripe event IDs and a dedicated unique database constraint.

This limitation has been identified and recorded in the project's GitHub Issues.

Due to the limited five-week development period, development time was prioritised for the core booking functionality, payment integration, database design, authentication and other required features. Full webhook event-level idempotency remains a recognised improvement for future development.

---

## 8. Database Architecture and Design Decisions

PostgreSQL is used to store the application's persistent data.

The database is organised into relational tables, with primary keys, foreign keys, unique indexes, check constraints and other database mechanisms to maintain data integrity.

### 8.1 Main Database Tables

The current database contains the following main tables:

| Table                        | Purpose                                                                 |
| ---------------------------- | ----------------------------------------------------------------------- |
| `users`                      | Stores registered users, password hashes, roles and loyalty information |
| `movies`                     | Stores movie details and catalogue information                          |
| `auditoriums`                | Stores cinema auditorium information                                    |
| `showtimes`                  | Stores screening dates, times, prices and auditorium relationships      |
| `bookings`                   | Stores seat reservations and completed bookings                         |
| `payments`                   | Stores payment records and payment information                          |
| `business_rules`             | Stores configurable booking and cinema business rules                   |
| `loyalty_accounts`           | Stores user loyalty account information                                 |
| `notifications`              | Stores movie notification subscriptions and their status                |
| `private_screening_requests` | Stores requests for private cinema screenings                           |
| `private_screening_invoices` | Stores invoices associated with private screening requests              |

### 8.2 Primary Keys

Primary keys uniquely identify records.

Examples include:

- `users.id`
- `bookings.id`
- `payments.id`
- `showtimes.id`
- `auditoriums.id`

The `movies` table uses `tmdb_id` as its primary key.

Using primary keys allows records to be referenced reliably by other tables.

### 8.3 Foreign Keys and Relationships

Foreign keys maintain relationships between related records.

Examples include:

| Relationship                                                  | Purpose                                                |
| ------------------------------------------------------------- | ------------------------------------------------------ |
| `showtimes.movie_id` → `movies.tmdb_id`                       | Connects screenings to movies                          |
| `showtimes.auditorium_id` → `auditoriums.id`                  | Connects screenings to auditoriums                     |
| `bookings.showtime_id` → `showtimes.id`                       | Connects bookings to screenings                        |
| `bookings.user_id` → `users.id`                               | Associates bookings with registered users              |
| `bookings.payment_id` → `payments.id`                         | Associates bookings with payment records               |
| `notifications.user_id` → `users.id`                          | Associates notifications with users                    |
| `notifications.movie_id` → `movies.tmdb_id`                   | Associates notifications with movies                   |
| `private_screening_requests.auditorium_id` → `auditoriums.id` | Associates private screening requests with auditoriums |

These relationships help maintain consistency and reduce unnecessary duplication of related information.

### 8.4 Unique Constraints and Indexes

The database uses unique constraints and indexes to enforce important rules and support common lookups.

Examples include:

| Table                        | Constraint or index                               | Purpose                                                                |
| ---------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------- |
| `users`                      | Unique email                                      | Prevents duplicate user email addresses                                |
| `payments`                   | Unique `stripe_payment_intent_id`                 | Prevents duplicate PaymentIntent identifiers                           |
| `bookings`                   | Partial unique index on showtime and seat         | Prevents duplicate active seat reservations                            |
| `notifications`              | Unique user and movie combination                 | Prevents duplicate notification subscriptions                          |
| `private_screening_invoices` | Unique private screening request                  | Limits each request to one invoice                                     |
| `private_screening_requests` | Unique showtime ID                                | Prevents multiple requests from referencing the same non-null showtime |
| `showtimes`                  | GiST index on auditorium and screening time range | Supports time-range queries for auditorium scheduling                  |

Indexes are used to support relevant lookups and improve the efficiency of queries. Their actual performance impact should be evaluated using database query plans and realistic workloads.

**Important:** The GiST index on showtimes supports time-range queries, but it is not itself an exclusion constraint and does not guarantee that overlapping screenings are prevented. Any overlap prevention must be enforced by application validation or an appropriate database constraint.

### 8.5 Check Constraints

Check constraints enforce valid values at database level.

Examples include:

- User roles must be `registered_user`, `cashier` or `admin`.
- Booking status must be `reserved`, `confirmed` or `cancelled`.
- Notification status must be `pending`, `sent` or `cancelled`.
- Private screening request status must be one of the supported request statuses.
- Payment methods must be `stripe`, `cash` or `card`.
- Booking and business-rule values must satisfy their configured validation ranges.

This provides protection against invalid data being inserted directly into the database.

### 8.6 Database Functions and Triggers

The database contains two main functions and two triggers.

#### `set_showtime_end_time()`

This function calculates the end time of a screening using:

- The screening date.
- The screening start time.
- The movie runtime.
- The configured screening buffer.
- The configured commercial buffer.

If a movie runtime is not available, the function uses a fallback runtime of 120 minutes.

The current business-rule defaults include:

| Setting           |      Value |
| ----------------- | ---------: |
| Screening buffer  | 15 minutes |
| Commercial buffer |  5 minutes |

The function helps keep screening end-time calculations consistent.

#### `update_notifications_updated_at()`

This function updates the `updated_at` timestamp when a notification record is modified.

#### Triggers

The triggers automatically execute their associated functions when the relevant database operations occur.

This reduces the need for application code to manually update certain calculated or timestamp fields.

The exact trigger event definitions should be checked against the live database before this document is treated as a definitive record of every trigger condition.

### 8.7 Configurable Business Rules

The `business_rules` table stores important application settings in the database.

Examples include:

- Maximum seats per booking.
- Seat hold duration.
- Checkout hold duration.
- Standard ticket price.
- Child discount.
- Maximum unpaid reservations.
- Scheduling window.
- Screening and commercial buffer times.
- Reservation closure period.
- Loyalty reward settings.
- Time zone.

This design allows certain business rules to be changed through database configuration instead of requiring values to be hardcoded throughout the application.

The table uses a singleton-style design with a primary key and a CHECK constraint restricting the ID to `1`.

---

## 9. External Services and Integrations

The application uses several external services to support its functionality.

| Service              | Purpose                                        |
| -------------------- | ---------------------------------------------- |
| Stripe               | Online payment processing and payment webhooks |
| TMDB                 | Movie information and catalogue data           |
| Brevo                | Email delivery through SMTP                    |
| Cloudflare Turnstile | CAPTCHA verification during registration       |
| Google Sheets        | Supporting spreadsheet integration             |
| Mailpit              | Capturing and inspecting development emails    |

### 9.1 Stripe

Stripe handles online checkout and sends webhook events to the backend.

The backend uses the Stripe secret key and webhook signing secret to communicate securely with Stripe and verify incoming events.

### 9.2 TMDB

The TMDB API key is configured through an environment variable and is used for movie-related information.

### 9.3 Brevo

Brevo SMTP configuration is used for application email delivery, including booking confirmation messages.

### 9.4 Cloudflare Turnstile

Cloudflare Turnstile is used during registration to verify CAPTCHA tokens through the backend.

The secret key is used by the backend when communicating with the Siteverify endpoint.

### 9.5 Google Sheets

The application includes a Google Sheets integration configured using a spreadsheet ID and Google service account credentials.

The service account credentials are supplied through a JSON file rather than being committed to the repository.

---

## 10. Environment Variables and Security

Sensitive configuration is stored using environment variables rather than hardcoding secret values in the source code.

The main environment configuration is stored in a `.env` file in the project root, alongside the Docker Compose configuration.

### 10.1 Main Environment Variables

| Variable                            | Purpose                                      |
| ----------------------------------- | -------------------------------------------- |
| `TMDB_KEY`                          | TMDB API key                                 |
| `VITE_API_URL`                      | Backend API URL used by the frontend         |
| `CLIENT_URL`                        | Frontend URL used by the backend             |
| `STRIPE_KEY`                        | Stripe secret API key                        |
| `STRIPE_WEBHOOK_SECRET`             | Stripe webhook signature verification secret |
| `SESSION_SECRET`                    | Express session secret                       |
| `NODE_ENV`                          | Application environment                      |
| Brevo SMTP variables                | Email service configuration                  |
| Turnstile secret/site key variables | CAPTCHA configuration                        |
| Google Sheets ID                    | Identifies the spreadsheet                   |
| `GOOGLE_APPLICATION_CREDENTIALS`    | Path to Google service account credentials   |

The exact variable names for the Brevo and Turnstile configuration should match the application's `.env.example` and source code.

### 10.2 Protecting Credentials

The project uses the following configuration practices:

- Secret keys are stored in environment variables.
- `.env` is excluded from Git using `.gitignore`.
- Google service account credentials are not committed to the repository.
- The Google credentials file is stored in the backend folder for the container to access.
- The backend reads secret values from its environment.
- Stripe webhook requests are verified using the signing secret.

**Important frontend security consideration:**

Variables prefixed with `VITE_` are exposed to the frontend browser bundle. Therefore, `VITE_API_URL` can contain a public API URL, but private keys and secret credentials must never use the `VITE_` prefix.

A separate `.env.example` file should be maintained with placeholder values so developers can configure their own environment without receiving actual secrets.

---

## 11. Docker and Application Configuration

The application uses Docker Compose to manage the development environment.

The main services are containerised so that the frontend, backend, database and supporting tools can run together.

### 11.1 Development Environment

The documented development environment uses:

- Windows 11.
- WSL2.
- Docker Desktop.
- Docker Compose.

### 11.2 Starting the Application

After cloning the repository, create and configure the `.env` file.

Build and start the application using:

```bash
docker compose up --build
```

### 11.3 Local Service Addresses

| Service                   | Local address                    |
| ------------------------- | -------------------------------- |
| React frontend            | `http://localhost:3000`          |
| Backend API               | `http://localhost:5000`          |
| Swagger API documentation | `http://localhost:5000/api-docs` |
| Adminer                   | `http://localhost:8080`          |
| Mailpit                   | `http://localhost:8025`          |

The backend root endpoint provides a basic response and database connection status.

### 11.4 Testing Supporting Services

**Email testing**

Complete a booking and inspect Mailpit at:

`http://localhost:8025`

**Database inspection**

Open Adminer at:

`http://localhost:8080`

The `bookings` and `payments` tables can be inspected to check whether relevant records have been saved.

### 11.5 Stopping the Application

Stop the running Compose process with `Ctrl+C`.

To stop and remove the containers:

```bash
docker compose down
```

This does not normally delete named volumes, so persisted database data is retained.

To remove the containers and associated Compose volumes:

```bash
docker compose down -v
```

**Warning:** Removing the volumes deletes persisted database data.

---

## 12. API and Development Documentation

The project provides Swagger documentation and additional Markdown documentation for developers.

| Resource                                  | Location                         |
| ----------------------------------------- | -------------------------------- |
| Main project README                       | `README.md`                      |
| API documentation                         | `backend/docs/API.md`            |
| Interactive Swagger documentation         | `http://localhost:5000/api-docs` |
| Technical architecture                    | `docs/technical-architecture.md` |
| System architecture and workflow diagrams | Project Miro workspace           |

The README provides installation, configuration and startup instructions, while this technical architecture document explains the design and interactions between application components.

---

## 13. CI/CD and Development Workflow

The project's system architecture also includes its CI/CD workflow.

CI/CD is intended to support the development process by automating relevant build, test and deployment tasks.

The actual GitHub Actions workflow configuration should be used as evidence when documenting:

- Which events trigger the workflow.
- Whether dependencies are installed automatically.
- Whether automated tests are executed.
- Whether the application is built.
- Whether deployment is performed automatically.

The presence of a CI/CD diagram does not by itself confirm that all these steps are implemented.

The actual workflow files should be checked in the repository before describing specific automated behaviour.

---

## 14. Known Limitations and Future Improvements

The following improvements have been identified during development.

| Area                    | Current limitation or improvement                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| Stripe webhook handling | Full persistent event-level idempotency is not yet implemented and is recorded in GitHub Issues        |
| Session configuration   | Production session storage and cookie security settings should be verified                             |
| Role authorisation      | Confirm that backend middleware protects all restricted Admin and Cashier endpoints                    |
| Showtimes               | The GiST index supports time-range queries but does not independently prevent overlapping screenings   |
| Automated testing       | Document the actual unit, integration and system test coverage and results                             |
| CI/CD                   | Confirm which automated checks and deployment steps are implemented                                    |
| Production deployment   | Document the actual production hosting, HTTPS, secrets management and deployment process if applicable |

These improvements should be considered as part of future development and security review.

---

## 15. Corporate and Private Screening Management

The application provides a separate workflow for corporate customers who want to book a private cinema screening. The process allows companies to request a screening, receive a price quotation through an invoice, make payment and receive final confirmation from the cinema administrator.

### 15.1 Submitting a Corporate Screening Request

Companies can submit a private screening request through the frontend. The request form collects information such as:

- Preferred cinema location and auditorium.
- Requested movie.
- Preferred screening date and start time.
- Number of guests.
- Company name and Finnish Business ID (Y-tunnus).
- Contact person's name, email address and phone number.
- Catering preferences and additional notes.

The frontend validates the submitted information before displaying a review screen. The customer must confirm the details and complete CAPTCHA verification before the request is submitted.

The backend performs its own validation, including checking the movie, guest count, email address, business ID, location, catering option and requested date.

There are two ways to request a corporate screening:

- **Normal advance request:** The company selects a preferred date at least 15 days in advance.
- **Early-date request:** The company requests a screening sooner than the normal 15-day scheduling period. In this case, the preferred date is left empty so that the administrator can discuss an available date with the company.

Submitting a request does not automatically confirm a screening or require immediate payment. The customer is informed that the cinema team will contact them to discuss availability and pricing.

### 15.2 Administrator Review and Scheduling

Administrators can view submitted private screening requests through the administrative interface. They can review the company's information, requested movie, guest count, preferred date and other requirements.

For early-date requests, the administrator can use the **Admin Showtime Scheduler** and its **Master Time Line** to inspect the existing cinema timetable. This helps the administrator identify available dates and time slots while considering already scheduled screenings.

The administrator can then contact the company by email and suggest suitable dates and times. Once the company agrees on a screening date and time, the administrator can proceed with the invoicing process.

The scheduler also provides functionality for creating, viewing, filtering and deleting showtimes. When creating a private screening, the administrator must select the relevant eligible, paid early-date request. This connects the newly created private showtime to the original customer request.

### 15.3 Invoice Creation and Payment

After the screening details and price have been agreed upon, the administrator can create an invoice for the private screening.

The invoice contains information such as:

- Invoice number.
- Private screening request.
- Price and VAT rate.
- Total amount.
- Due date.
- Agreed screening date and time.
- Invoice status.

The administrator can send the invoice to the customer by email. The application generates and sends the invoice, then updates its status to indicate that it has been sent.

The invoice workflow uses a database transaction and locks the invoice record while sending. This helps prevent multiple administrators from simultaneously sending the same invoice.

Once payment has been received, the administrator can record the invoice as paid. Only invoices that have been sent can be marked as paid.

Importantly, recording payment does not automatically confirm the private screening. The administrator must still complete the showtime creation and request approval steps.

### 15.4 Creating and Confirming the Private Screening

For an early-date request, after payment has been recorded, the administrator can return to the Admin Showtime Scheduler and select the **Private screening** option.

The scheduler retrieves eligible early-date requests from the backend. The administrator selects the relevant paid request, chooses the movie, auditorium, date and start time, and creates the private showtime.

After creating the showtime, the administrator can return to the private screening request and approve it. The backend updates the request status and associates the approved request with its scheduled screening.

When approval succeeds, the application sends a final confirmation email to the customer. This informs the company that its private screening has been confirmed.

### 15.5 Database and Backend Support

The private screening workflow is supported by several PostgreSQL tables:

- `private_screening_requests` stores the company's request details, preferred screening information, administrative decisions and associated showtime.
- `private_screening_invoices` stores invoice numbers, prices, VAT, due dates, screening details and payment status.
- `showtimes` stores the scheduled private screening and identifies its screening type.
- `auditoriums` and `movies` provide the cinema and movie information associated with the screening.

The backend uses separate API endpoints for submitting requests, retrieving requests for administrators, creating and retrieving invoices, sending invoices, recording payment, creating showtimes and updating request status.

Administrative endpoints are protected by session-based authentication and an administrator role check. This prevents unauthorised users from accessing the private screening management operations.

The application also handles scheduling conflicts. If the selected auditorium already has a screening during the requested period, the backend can return a conflict response so that the administrator can choose another date, time or auditorium.

Overall, this workflow separates customer requests, administrative scheduling, invoicing, payment recording and final confirmation. This gives the cinema staff control over availability and pricing while keeping the customer informed throughout the corporate booking process.

---

## 16. CI/CD Pipeline and Automated Testing

The project uses GitHub Actions for Continuous Integration (CI) and Render for Continuous Deployment (CD). This workflow helps ensure that backend changes are tested before they are deployed.

### 16.1 Continuous Integration with GitHub Actions

The project contains a GitHub Actions workflow named **CI/CD - Backend Tests**. It automatically runs when code is pushed to the `main` or `master` branch, or when a pull request targets either of these branches.

The workflow runs on an Ubuntu 24.04 environment and performs the following steps:

1. **Repository checkout:** GitHub Actions checks out the latest repository code.
2. **Node.js setup:** Node.js 20.x is installed to provide the runtime environment required by the backend.
3. **Dependency installation:** The workflow runs `npm install` inside the `backend` directory to install the backend dependencies.
4. **Test database setup:** A temporary PostgreSQL 15 database is started as a GitHub Actions service. A health check using `pg_isready` ensures that PostgreSQL is ready before the tests run.
5. **Environment configuration:** Required configuration values, including the database connection, session secret, TMDB key and Stripe key, are supplied through GitHub repository secrets.
6. **Automated testing:** The workflow executes `npm test` inside the backend directory, which runs the project's Jest test suite.

The temporary PostgreSQL service provides a database environment for automated tests without requiring the production database. This helps the tests run in a controlled and separate environment.

### 16.2 Continuous Deployment with Render

Render is used for Continuous Deployment. The Render deployment settings are configured to deploy changes only after the required GitHub checks have passed.

This creates a connection between the testing and deployment stages:

- A code push or pull request triggers the GitHub Actions workflow.
- GitHub Actions installs dependencies, starts the test database and executes the backend tests.
- If the required checks pass, Render is permitted to deploy the changes according to its deployment configuration.
- If the tests fail, the required check does not pass, preventing the deployment from proceeding.

This reduces the risk of deploying backend changes that introduce errors detected by the automated test suite.

### 16.3 Management of Secrets and Configuration

Sensitive configuration values are stored as GitHub repository secrets rather than being written directly into the workflow file.

Examples include:

- `DATABASE_URL`
- `SESSION_SECRET`
- `TMDB_KEY`
- `STRIPE_KEY`
- PostgreSQL connection credentials.

This helps protect sensitive credentials from being exposed in the repository. The workflow supplies these values to the test process through environment variables.

### 16.4 Benefits of the CI/CD Pipeline

The implemented workflow provides several benefits:

- **Early error detection:** Automated tests run when changes are pushed or submitted through pull requests.
- **Consistent testing environment:** The workflow uses a defined Node.js version and a temporary PostgreSQL database.
- **Safer deployments:** Render is configured to wait for the required checks before deploying.
- **Reduced manual work:** Developers do not need to run the entire backend test suite manually for every qualifying code change.
- **Improved collaboration:** Team members can use pull requests and automated test results to identify problems before changes are deployed.

Overall, GitHub Actions and Render provide an automated process that connects backend testing with deployment, improving the reliability of the development workflow.

---

## 17. Scrum and Team Collaboration

### 17.1 Agile Development Approach

The cinema booking application was developed by a two-person team using an Agile development approach based on Scrum principles.

Rather than assigning permanent roles to each team member, we worked collaboratively and shared responsibilities throughout the project. We took turns acting as Scrum Master and Scrum Developer, allowing both team members to experience different responsibilities involved in planning, organising and implementing the project.

This approach encouraged shared ownership, continuous communication and flexibility. Both team members contributed to technical decisions, development tasks, problem-solving and project progress.

The project was organised into seven iterations, each with a clearly defined goal. This allowed us to divide the overall project into smaller development stages and focus on delivering functionality incrementally.

### 17.2 Scrum Roles and Responsibilities

As a pair team, we shared the responsibilities of the Scrum roles.

**Scrum Master responsibilities:**

- Helping organise iteration planning and development activities.
- Monitoring task progress and identifying obstacles.
- Encouraging communication and collaboration.
- Helping ensure that iteration goals remained clear.
- Supporting continuous improvement throughout development.

**Scrum Developer responsibilities:**

- Implementing frontend and backend functionality.
- Designing and maintaining database structures.
- Writing and reviewing code.
- Testing implemented features and fixing defects.
- Collaborating on technical decisions and integration.

We rotated these responsibilities so that both team members gained experience in project coordination and software development.

### 17.3 Product Backlog, Roadmap and Task Management

The project used a detailed task board, a product backlog and a development roadmap to organise the work.

The product backlog contained the features, improvements and tasks required to develop the cinema booking application. Tasks were prioritised and organised into iterations according to the project's development goals.

The roadmap provided an overview of the planned development direction, while the task board helped us monitor ongoing work, completed tasks and outstanding issues.

Each of the seven iterations had a clear goal. This helped maintain focus and made it easier to track progress throughout the five-week development period.

### 17.4 Iteration Planning and Schedule

The project was organised into seven iterations. Each iteration had a clearly defined goal and a structured development schedule.

We followed a two-day break between iterations. This provided time to review completed work, prepare for the next development stage and organise upcoming tasks.

This iterative structure helped us maintain a consistent development rhythm while allowing time to evaluate progress and plan the next set of priorities.

### 17.5 Daily Scrum Meetings

We held daily Scrum meetings at **12:05 on every working day** using Microsoft Teams.

These meetings provided a regular opportunity for both team members to discuss:

- What had been completed since the previous meeting.
- What tasks were planned for the current working day.
- Any technical difficulties or blockers.
- Progress towards the current iteration goal.
- Whether tasks or priorities needed to be adjusted.

The daily meetings helped us maintain communication, coordinate development activities and identify problems early.

Our Microsoft Teams meeting history provides supporting evidence of these regular meetings and their scheduled time.

### 17.6 GitHub Collaboration and Version Control

GitHub was used to manage source code, track development activities and coordinate changes between team members.

During development, the project accumulated approximately:

- **40 pull requests**, supporting collaborative code integration and review.
- **140 commits**, recording incremental development changes.
- **20 known issues**, identified and recorded for future fixing or improvement.

Pull requests provided a structured way to propose and integrate changes into the main codebase. Commits maintained a history of development work, while known issues helped us keep track of defects and improvements that remained outstanding.

The use of GitHub provided transparency into the development process and made it easier to coordinate work in a two-person team.

### 17.7 Communication and Collaboration

Communication and cooperation were important throughout the project. Since we worked as a pair team, we could discuss technical problems, share ideas and make decisions together.

We combined daily Scrum meetings, shared task management and GitHub collaboration to keep both team members informed about the project's progress.

Rotating Scrum responsibilities also helped us understand both the organisational and technical aspects of the project. Both team members remained involved in the overall development process and understood the progress of the application.

### 17.8 Continuous Improvement and Agile Experience

The seven-iteration development process provided opportunities to review progress, identify problems and adjust the remaining work.

The approximately 20 known issues represent work identified for future fixing or improvement. Recording these issues helped us distinguish between completed functionality and areas that could be improved further.

The project provided a genuine practical Agile development experience. We experienced the importance of maintaining a backlog, setting iteration goals, holding daily Scrum meetings, tracking tasks, collaborating through version control and adapting to challenges during development.

Overall, the Scrum-based approach helped us organise a substantial full-stack project within a limited five-week period while maintaining shared responsibility, regular communication and incremental delivery.

---

## 18. Conclusion

The cinema booking application uses a modular full-stack architecture consisting of React, Node.js, Express.js and PostgreSQL.

React provides the user interface, Express handles API requests and backend business logic, and PostgreSQL stores the application's relational data.

Docker Compose provides a consistent development environment, while Stripe and other external services support payment processing, movie information, email delivery and CAPTCHA verification.

Database constraints, transactions, indexes, triggers and configurable business rules support the application's data integrity and booking functionality.

The architecture is designed to separate frontend presentation, backend processing, database storage and external integrations, making the application easier to understand, maintain and extend.
