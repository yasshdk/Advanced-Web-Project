# Movie Theater Booking API

API documentation for cinema showtimes, bookings, and authentication

|                    |                                                             |
| ------------------ | ----------------------------------------------------------- |
| **Version**        | 1.0.0                                                       |
| **Base URL**       | `http://localhost:5000`                                     |
| **Authentication** | Session cookie `connect.sid`, created when the user logs in |

> Access labels are taken from each endpoint's 401 and 403 responses. 🌐 means no login is required.

**Methods:** 🔵 GET · 🟢 POST · 🟠 PUT · 🟡 PATCH · 🔴 DELETE

## Contents

- [Movies](#movies) (4)
- [Movie Administration](#movie-administration) (6)
- [Stripe](#stripe) (2)
- [Showtimes (Public)](#showtimes-public) (1)
- [Showtimes (Admin)](#showtimes-admin) (5)
- [Private Screenings](#private-screenings) (4)
- [Private Screening Invoices](#private-screening-invoices) (4)
- [Mock Age Verification](#mock-age-verification) (1)
- [Master Schedule (Admin)](#master-schedule-admin) (1)
- [Bookings](#bookings) (6)
- [Cashier Bookings](#cashier-bookings) (2)
- [Auditoriums](#auditoriums) (1)
- [Public Settings](#public-settings) (1)
- [Authentication](#authentication) (4)
- [Admin](#admin) (5)
- [Cashier](#cashier) (1)
- [User](#user) (4)

---

## Movies

| Method     | Endpoint                  | Summary                                | Access    |
| ---------- | ------------------------- | -------------------------------------- | --------- |
| 🔵 **GET** | `/api/movies/now-playing` | Get currently showing movies           | 🌐 Public |
| 🔵 **GET** | `/api/movies/upcoming`    | Get upcoming movies                    | 🌐 Public |
| 🔵 **GET** | `/api/movies/movie/{id}`  | Get movie details                      | 🌐 Public |
| 🔵 **GET** | `/api/movies/{id}/images` | Get movie posters, backdrops and logos | 🌐 Public |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/movies/now-playing</code> - Get currently showing movies</summary>

**Access:** 🌐 Public

Returns approved movies currently showing in the cinema. Uses stored Finnish age classification when available, otherwise retrieves Finnish or estimated classification from TMDB.

**Responses**

| Code   | Description                                      |
| ------ | ------------------------------------------------ |
| ✅ 200 | Currently showing movies retrieved successfully. |
| ❌ 500 | Failed to fetch movies.                          |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/movies/upcoming</code> - Get upcoming movies</summary>

**Access:** 🌐 Public

Returns approved upcoming movies. Uses stored Finnish age classification when available, otherwise retrieves Finnish or estimated classification from TMDB.

**Responses**

| Code   | Description                             |
| ------ | --------------------------------------- |
| ✅ 200 | Upcoming movies retrieved successfully. |
| ❌ 500 | Failed to fetch upcoming movies.        |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/movies/movie/{id}</code> - Get movie details</summary>

**Access:** 🌐 Public

Retrieves details, cast and trailer for an approved cinema movie. Uses local database information if TMDB is unavailable.

**Parameters**

| Name | In   | Required | Type    | Description    |
| ---- | ---- | -------- | ------- | -------------- |
| `id` | path | yes      | integer | TMDB movie ID. |

**Responses**

| Code   | Description                                |
| ------ | ------------------------------------------ |
| ✅ 200 | Movie details retrieved successfully.      |
| ⚠️ 400 | Invalid movie ID.                          |
| ⚠️ 404 | Movie has not been approved by the cinema. |
| ❌ 500 | Failed to fetch movie details.             |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/movies/{id}/images</code> - Get movie posters, backdrops and logos</summary>

**Access:** 🌐 Public

Retrieves available movie artwork from TMDB for an approved cinema movie.

**Parameters**

| Name | In   | Required | Type    | Description |
| ---- | ---- | -------- | ------- | ----------- |
| `id` | path | yes      | integer |             |

**Responses**

| Code   | Description                           |
| ------ | ------------------------------------- |
| ✅ 200 | Movie artwork retrieved successfully. |
| ⚠️ 404 | Movie not found.                      |
| ❌ 502 | TMDB artwork service unavailable.     |

</details>

[Back to top](#movie-theater-booking-api)

---

## Movie Administration

| Method        | Endpoint                                   | Summary                             | Access   |
| ------------- | ------------------------------------------ | ----------------------------------- | -------- |
| 🔵 **GET**    | `/api/movies/admin/candidates/now-playing` | Get TMDB now-playing candidates     | 🔒 Admin |
| 🔵 **GET**    | `/api/movies/admin/candidates/upcoming`    | Get TMDB upcoming candidates        | 🔒 Admin |
| 🔵 **GET**    | `/api/movies/admin/imported`               | Get all imported movies             | 🔒 Admin |
| 🟡 **PATCH**  | `/api/movies/admin/{id}/status`            | Enable or disable an imported movie | 🔒 Admin |
| 🟢 **POST**   | `/api/movies/admin/import`                 | Import a movie from TMDB            | 🔒 Admin |
| 🔴 **DELETE** | `/api/movies/admin/{tmdbId}`               | Delete an imported movie            | 🔒 Admin |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/movies/admin/candidates/now-playing</code> - Get TMDB now-playing candidates</summary>

**Access:** 🔒 Admin

Retrieves current now-playing movie candidates directly from TMDB. Admin access required.

**Responses**

| Code   | Description                                   |
| ------ | --------------------------------------------- |
| ✅ 200 | TMDB movie candidates retrieved successfully. |
| ⚠️ 403 | Admin access required.                        |
| ❌ 502 | TMDB service unavailable.                     |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/movies/admin/candidates/upcoming</code> - Get TMDB upcoming candidates</summary>

**Access:** 🔒 Admin

Retrieves upcoming movie candidates directly from TMDB. Admin access required.

**Responses**

| Code   | Description                                      |
| ------ | ------------------------------------------------ |
| ✅ 200 | Upcoming TMDB candidates retrieved successfully. |
| ⚠️ 403 | Admin access required.                           |
| ❌ 502 | TMDB service unavailable.                        |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/movies/admin/imported</code> - Get all imported movies</summary>

**Access:** 🔒 Admin

Returns all movies imported into the cinema database, including inactive movies. Admin access required.

**Responses**

| Code   | Description                             |
| ------ | --------------------------------------- |
| ✅ 200 | Imported movies retrieved successfully. |
| ⚠️ 403 | Admin access required.                  |
| ❌ 500 | Failed to fetch imported movies.        |

</details>

<details>
<summary>🟡 <strong>PATCH</strong> <code>/api/movies/admin/{id}/status</code> - Enable or disable an imported movie</summary>

**Access:** 🔒 Admin

Updates the active status of an imported movie. A movie can only be disabled if it has no associated showtimes, including past, ongoing, and future showtimes. If any showtimes exist, the request is rejected with HTTP 409. Enabling a movie is allowed regardless of its showtimes. Admin access required.

**Parameters**

| Name | In   | Required | Type    | Description                    |
| ---- | ---- | -------- | ------- | ------------------------------ |
| `id` | path | yes      | integer | TMDB ID of the imported movie. |

**Request body**

| Field      | Type    | Required | Description                                          |
| ---------- | ------- | -------- | ---------------------------------------------------- |
| `isActive` | boolean | yes      | Set true to enable the movie or false to disable it. |

**Example request**

```json
{
  "isActive": false
}
```

**Responses**

| Code   | Description                                                   |
| ------ | ------------------------------------------------------------- |
| ✅ 200 | Movie status updated successfully.                            |
| ⚠️ 400 | Invalid TMDB movie ID or invalid isActive value.              |
| ⚠️ 403 | Admin access required.                                        |
| ⚠️ 404 | Movie not found.                                              |
| ⚠️ 409 | Movie cannot be disabled because it has associated showtimes. |
| ❌ 500 | Server error while updating movie status.                     |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/movies/admin/import</code> - Import a movie from TMDB</summary>

**Access:** 🔒 Admin

Imports a movie into the cinema database, retrieves Finnish age classification from KAVI when available, and uses TMDB as a fallback. Admin access required.

**Request body**

| Field             | Type    | Required | Description                                              |
| ----------------- | ------- | -------- | -------------------------------------------------------- |
| `tmdbId`          | integer | yes      | TMDB movie ID.                                           |
| `category`        | string  | yes      | Allowed: on-screen, upcoming.                            |
| `originalPrice`   | number  | no       |                                                          |
| `increaseEnabled` | boolean | yes      | Whether the configured price increase should be applied. |

**Example request**

```json
{
  "tmdbId": 550,
  "category": "upcoming",
  "originalPrice": 14.38,
  "increaseEnabled": false
}
```

**Responses**

| Code   | Description                           |
| ------ | ------------------------------------- |
| ✅ 201 | Movie imported successfully.          |
| ⚠️ 400 | Invalid input or movie import failed. |
| ⚠️ 403 | Admin access required.                |

</details>

<details>
<summary>🔴 <strong>DELETE</strong> <code>/api/movies/admin/{tmdbId}</code> - Delete an imported movie</summary>

**Access:** 🔒 Admin

Permanently deletes an imported movie only if it has no associated showtimes, including past, ongoing, and future showtimes. If any showtimes exist, deletion is rejected with HTTP 409. Admin access required.

**Parameters**

| Name     | In   | Required | Type    | Description                     |
| -------- | ---- | -------- | ------- | ------------------------------- |
| `tmdbId` | path | yes      | integer | TMDB ID of the movie to delete. |

**Responses**

| Code   | Description                                                  |
| ------ | ------------------------------------------------------------ |
| ✅ 200 | Movie deleted successfully.                                  |
| ⚠️ 400 | Invalid TMDB ID.                                             |
| ⚠️ 403 | Admin access required.                                       |
| ⚠️ 404 | Movie not found.                                             |
| ⚠️ 409 | Movie cannot be deleted because it has associated showtimes. |
| ❌ 500 | Internal server error.                                       |

</details>

[Back to top](#movie-theater-booking-api)

---

## Stripe

| Method      | Endpoint                              | Summary                                                        | Access    |
| ----------- | ------------------------------------- | -------------------------------------------------------------- | --------- |
| 🟢 **POST** | `/api/stripe/webhook`                 | Handle Stripe webhook events                                   | 🌐 Public |
| 🟢 **POST** | `/api/stripe/create-checkout-session` | Create a Stripe Checkout session and temporarily reserve seats | 🌐 Public |

<details>
<summary>🟢 <strong>POST</strong> <code>/api/stripe/webhook</code> - Handle Stripe webhook events</summary>

**Access:** 🌐 Public

Verifies Stripe webhook signatures, confirms existing temporary reservations after successful payment, sends booking confirmation emails, and releases matching temporary reservations when Checkout expires or an asynchronous payment fails. Requires the original raw request body.

**Parameters**

| Name               | In     | Required | Type   | Description                                     |
| ------------------ | ------ | -------- | ------ | ----------------------------------------------- |
| `stripe-signature` | header | yes      | string | Stripe webhook signature used for verification. |

**Responses**

| Code   | Description                                        |
| ------ | -------------------------------------------------- |
| ✅ 200 | Webhook event received and processed successfully. |
| ⚠️ 400 | Invalid request body or Stripe signature.          |
| ❌ 500 | Webhook configuration or processing error.         |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/stripe/create-checkout-session</code> - Create a Stripe Checkout session and temporarily reserve seats</summary>

**Access:** 🌐 Public

Validates selected seats and transfers existing temporary seat holds belonging to either a registered user or guest session into a Stripe reservation group. Calculates adult and child ticket prices and creates a Stripe Checkout Session.

**Request body**

| Field           | Type    | Required | Description                                                                 |
| --------------- | ------- | -------- | --------------------------------------------------------------------------- |
| `showtimeId`    | integer | yes      | ID of the selected showtime.                                                |
| `seatNumbers`   | array   | no       | Selected seat numbers.                                                      |
| `seatNumber`    | integer | no       | Single-seat alternative to seatNumbers.                                     |
| `seats`         | array   | no       | Alternative array format for selected seats.                                |
| `basePrice`     | number  | no       | Base adult ticket price in EUR.                                             |
| `childCount`    | integer | no       | Number of child tickets. Children receive the existing 50 percent discount. |
| `email`         | string  | no       | Customer email if not available from the session.                           |
| `customerEmail` | string  | no       | Alternative customer email field.                                           |

**Example request**

```json
{
  "showtimeId": 12,
  "seatNumbers": [1, 2, 3],
  "seatNumber": 1,
  "seats": [1, 2],
  "basePrice": 12,
  "childCount": 1,
  "email": "customer@example.com",
  "customerEmail": "customer@example.com"
}
```

**Responses**

| Code   | Description                                                                             |
| ------ | --------------------------------------------------------------------------------------- |
| ✅ 200 | Stripe Checkout Session created successfully.                                           |
| ⚠️ 400 | Invalid booking request, ticket price, child count, or missing customer email.          |
| ⚠️ 409 | One or more selected seats are unavailable, or the user's temporary holds have expired. |
| ❌ 500 | Failed to create the Stripe Checkout Session or associate it with the reservations.     |

</details>

[Back to top](#movie-theater-booking-api)

---

## Showtimes (Public)

| Method     | Endpoint                         | Summary                                     | Access    |
| ---------- | -------------------------------- | ------------------------------------------- | --------- |
| 🔵 **GET** | `/api/showtimes/movie/{movieId}` | Get showtimes for a specific movie (Public) | 🌐 Public |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/showtimes/movie/{movieId}</code> - Get showtimes for a specific movie (Public)</summary>

**Access:** 🌐 Public

Retrieves active showtimes for a given movie ID. If the auditorium query parameter is omitted or empty, showtimes for all theaters are returned.

**Parameters**

| Name         | In    | Required | Type    | Description                                                                                   |
| ------------ | ----- | -------- | ------- | --------------------------------------------------------------------------------------------- |
| `movieId`    | path  | yes      | integer | The unique TMDB movie ID                                                                      |
| `auditorium` | query | no       | string  | Auditorium identifier filter (e.g., oulu-pohjola). Omit or leave empty to fetch all theaters. |

**Responses**

| Code   | Description                               |
| ------ | ----------------------------------------- |
| ✅ 200 | List of showtimes retrieved successfully. |
| ⚠️ 400 | Invalid movie ID format.                  |
| ❌ 500 | Server error while fetching showtimes.    |

</details>

[Back to top](#movie-theater-booking-api)

---

## Showtimes (Admin)

| Method        | Endpoint                            | Summary                                        | Access   |
| ------------- | ----------------------------------- | ---------------------------------------------- | -------- |
| 🔵 **GET**    | `/api/showtimes/admin/movies`       | Get enabled movies for scheduling (Admin)      | 🔒 Admin |
| 🔴 **DELETE** | `/api/showtimes/admin/{showtimeId}` | Delete a showtime (Admin)                      | 🔒 Admin |
| 🔵 **GET**    | `/api/showtimes/admin/auditoriums`  | Get auditoriums (Admin)                        | 🔒 Admin |
| 🔵 **GET**    | `/api/showtimes/admin/calendar`     | Get scheduling calendar and date range (Admin) | 🔒 Admin |
| 🟢 **POST**   | `/api/showtimes/admin`              | Create a public or private showtime (Admin)    | 🔒 Admin |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/showtimes/admin/movies</code> - Get enabled movies for scheduling (Admin)</summary>

**Access:** 🔒 Admin

Retrieves a list of active movies available for scheduling showtimes. Requires admin session.

**Responses**

| Code   | Description                                    |
| ------ | ---------------------------------------------- |
| ✅ 200 | List of enabled movies retrieved successfully. |
| ⚠️ 401 | Unauthorized (Not logged in).                  |
| ⚠️ 403 | Forbidden (Admin access required).             |
| ❌ 500 | Server error while fetching scheduling movies. |

</details>

<details>
<summary>🔴 <strong>DELETE</strong> <code>/api/showtimes/admin/{showtimeId}</code> - Delete a showtime (Admin)</summary>

**Access:** 🔒 Admin

Deletes a showtime if it has no existing bookings. Showtimes with bookings cannot be deleted to prevent accidental deletion of booking records. Requires admin session.

**Parameters**

| Name         | In   | Required | Type    | Description                       |
| ------------ | ---- | -------- | ------- | --------------------------------- |
| `showtimeId` | path | yes      | integer | The ID of the showtime to delete. |

**Responses**

| Code   | Description                                                  |
| ------ | ------------------------------------------------------------ |
| ✅ 200 | Showtime deleted successfully.                               |
| ⚠️ 400 | Invalid showtime ID.                                         |
| ⚠️ 401 | Unauthorized (Not logged in).                                |
| ⚠️ 403 | Forbidden (Admin access required).                           |
| ⚠️ 404 | Showtime not found.                                          |
| ⚠️ 409 | Showtime cannot be deleted because it has existing bookings. |
| ❌ 500 | Server error while deleting showtime.                        |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/showtimes/admin/auditoriums</code> - Get auditoriums (Admin)</summary>

**Access:** 🔒 Admin

Retrieves all available auditoriums for screening scheduling. Requires admin session.

**Responses**

| Code   | Description                                 |
| ------ | ------------------------------------------- |
| ✅ 200 | List of auditoriums retrieved successfully. |
| ⚠️ 401 | Unauthorized (Not logged in).               |
| ⚠️ 403 | Forbidden (Admin access required).          |
| ❌ 500 | Server error while fetching auditoriums.    |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/showtimes/admin/calendar</code> - Get scheduling calendar and date range (Admin)</summary>

**Access:** 🔒 Admin

Retrieves the permitted scheduling date boundaries and existing showtimes within that range. Requires admin session.

**Responses**

| Code   | Description                              |
| ------ | ---------------------------------------- |
| ✅ 200 | Calendar details retrieved successfully. |
| ⚠️ 401 | Unauthorized (Not logged in).            |
| ⚠️ 403 | Forbidden (Admin access required).       |
| ❌ 500 | Server error while fetching calendar.    |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/showtimes/admin</code> - Create a public or private showtime (Admin)</summary>

**Access:** 🔒 Admin

Creates a new movie showtime in an auditorium. Administrators can create either public showtimes or private screenings. Private screening creation requires a valid private screening request, a paid invoice, and matching movie, auditorium, date and time information. The backend validates scheduling rules, calculates ticket prices and prevents overlapping showtimes in the same auditorium. Requires administrator authentication.

**Request body**

| Field                       | Type    | Required | Description                                                                                                                                                                                    |
| --------------------------- | ------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `movieId`                   | integer | yes      | TMDB ID of the selected active movie.                                                                                                                                                          |
| `auditoriumId`              | string  | yes      | Unique identifier of the selected auditorium.                                                                                                                                                  |
| `showDate`                  | string  | yes      | Screening date in YYYY-MM-DD format.                                                                                                                                                           |
| `startTime`                 | string  | yes      | Screening start time in HH:MM format.                                                                                                                                                          |
| `isPrivate`                 | boolean | no       | Set to true to create a private screening. If omitted, the showtime is public.                                                                                                                 |
| `privateScreeningRequestId` | integer | no       | ID of the associated private screening request. Required when creating a private screening. The invoice must be paid and the selected movie, auditorium, date and time must match the invoice. |

**Example request**

```json
{
  "movieId": 1400837,
  "auditoriumId": "oulu-1",
  "showDate": "2027-01-15",
  "startTime": "18:00",
  "isPrivate": false,
  "privateScreeningRequestId": 12
}
```

**Responses**

| Code   | Description                                                                            |
| ------ | -------------------------------------------------------------------------------------- |
| ✅ 201 | Showtime created successfully.                                                         |
| ⚠️ 400 | Invalid input, invalid auditorium, or private screening request validation failed.     |
| ⚠️ 401 | User is not logged in.                                                                 |
| ⚠️ 403 | Administrator access required.                                                         |
| ⚠️ 404 | Movie not found or is disabled.                                                        |
| ⚠️ 409 | Scheduling conflict, overlapping showtime, or invalid private screening booking state. |
| ❌ 500 | Server error while creating showtime.                                                  |

</details>

[Back to top](#movie-theater-booking-api)

---

## Private Screenings

| Method       | Endpoint                                                | Summary                                            | Access    |
| ------------ | ------------------------------------------------------- | -------------------------------------------------- | --------- |
| 🟢 **POST**  | `/api/private-screenings/requests`                      | Submit a private screening request                 | 🌐 Public |
| 🔵 **GET**   | `/api/private-screenings/admin/requests`                | Get all private screening requests (Admin)         | 🔒 Admin  |
| 🔵 **GET**   | `/api/private-screenings/admin/eligible-early-requests` | Get eligible early-date private screening requests | 🔒 Admin  |
| 🟡 **PATCH** | `/api/private-screenings/admin/requests/{id}/status`    | Update a private screening request status          | 🔒 Admin  |

<details>
<summary>🟢 <strong>POST</strong> <code>/api/private-screenings/requests</code> - Submit a private screening request</summary>

**Access:** 🌐 Public

Submits a private or corporate screening request. Normal requests must be at least 15 days in advance. Customers may alternatively request an earlier date, in which case the cinema will contact them to arrange it.

**Request body**

| Field                 | Type    | Required | Description                                                                                                                                                                                                    |
| --------------------- | ------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auditoriumId`        | string  | yes      | Selected auditorium identifier.                                                                                                                                                                                |
| `movieId`             | integer | yes      | TMDB ID of the selected active movie.                                                                                                                                                                          |
| `requestedMovieTitle` | string  | yes      |                                                                                                                                                                                                                |
| `preferredDate`       | string  | no       | Preferred date in YYYY-MM-DD format. Required unless earlyDateRequested is true.                                                                                                                               |
| `preferredStartTime`  | string  | yes      | Preferred start time, HH:MM.                                                                                                                                                                                   |
| `guestCount`          | integer | yes      | Number of guests. Must not exceed auditorium capacity.                                                                                                                                                         |
| `companyName`         | string  | yes      |                                                                                                                                                                                                                |
| `contactPerson`       | string  | yes      |                                                                                                                                                                                                                |
| `email`               | string  | yes      |                                                                                                                                                                                                                |
| `phone`               | string  | yes      |                                                                                                                                                                                                                |
| `location`            | string  | yes      | Allowed: Oulu, Tampere.                                                                                                                                                                                        |
| `yTunnus`             | string  | yes      | Finnish Business ID.                                                                                                                                                                                           |
| `cateringType`        | string  | yes      | none = no catering, refreshments = popcorn, sweets and soft drinks, buffet = savoury and sweet food, custom = customer describes requirements in additionalNotes. Allowed: none, refreshments, buffet, custom. |
| `earlyDateRequested`  | boolean | no       | Set true if the customer wants to request a date earlier than 14 days from today.                                                                                                                              |
| `additionalNotes`     | string  | no       | Catering preferences, allergies, dietary requirements and other requests.                                                                                                                                      |

**Example request**

```json
{
  "auditoriumId": "string",
  "movieId": 1400837,
  "requestedMovieTitle": "Other Mommy",
  "preferredDate": "string",
  "preferredStartTime": "18:00",
  "guestCount": 1,
  "companyName": "string",
  "contactPerson": "string",
  "email": "string",
  "phone": "string",
  "location": "Oulu",
  "yTunnus": "1234567-8",
  "cateringType": "none",
  "earlyDateRequested": true,
  "additionalNotes": "string"
}
```

**Responses**

| Code   | Description                                       |
| ------ | ------------------------------------------------- |
| ✅ 201 | Private screening request submitted successfully. |
| ⚠️ 400 | Invalid or missing request information.           |
| ❌ 500 | Server error while submitting the request.        |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/private-screenings/admin/requests</code> - Get all private screening requests (Admin)</summary>

**Access:** 🔒 Admin

Retrieves all submitted private screening requests. Requires administrator authentication.

**Responses**

| Code   | Description                                                |
| ------ | ---------------------------------------------------------- |
| ✅ 200 | Successfully retrieved list of private screening requests. |
| ⚠️ 401 | Unauthorized - User is not logged in.                      |
| ⚠️ 403 | Forbidden - User does not have administrator privileges.   |
| ❌ 500 | Server error while fetching private screening requests.    |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/private-screenings/admin/eligible-early-requests</code> - Get eligible early-date private screening requests</summary>

**Access:** 🔒 Admin

Retrieves early-date private screening requests that are still pending, have a paid invoice, and do not yet have an associated showtime. These requests can be selected when an administrator creates a private showtime in the scheduler.

**Responses**

| Code   | Description                                          |
| ------ | ---------------------------------------------------- |
| ✅ 200 | Eligible early-date requests retrieved successfully. |
| ⚠️ 401 | Authentication required.                             |
| ⚠️ 403 | Forbidden - administrator access required.           |
| ❌ 500 | Failed to retrieve eligible requests.                |

</details>

<details>
<summary>🟡 <strong>PATCH</strong> <code>/api/private-screenings/admin/requests/{id}/status</code> - Update a private screening request status</summary>

**Access:** 🔒 Admin

Approves, rejects, or cancels a private screening request. Approval is only possible after the associated invoice has been paid. When approval succeeds, the booking is confirmed in the database before a confirmation email is sent to the customer. If the email fails, the booking remains confirmed and confirmationEmailSent is returned as false.

**Parameters**

| Name | In   | Required | Type    | Description                  |
| ---- | ---- | -------- | ------- | ---------------------------- |
| `id` | path | yes      | integer | Private screening request ID |

**Request body**

| Field                    | Type    | Required | Description                                                                                           |
| ------------------------ | ------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `status`                 | string  | yes      | Allowed: approved, rejected, cancelled.                                                               |
| `adminNotes`             | string  | no       |                                                                                                       |
| `movieId`                | integer | no       | Optional movie ID. The request's saved movie is used if omitted.                                      |
| `privatePrice`           | number  | no       | Optional per-ticket showtime price. This is separate from the total private screening invoice amount. |
| `adminSelectedDate`      | string  | no       | Optional administrator-selected screening date.                                                       |
| `adminSelectedStartTime` | string  | no       | Optional administrator-selected start time in HH:MM format.                                           |

**Example request**

```json
{
  "status": "approved",
  "adminNotes": "Booking confirmed after payment.",
  "movieId": 1400837,
  "privatePrice": 12.5,
  "adminSelectedDate": "string",
  "adminSelectedStartTime": "string"
}
```

**Responses**

| Code   | Description                                                                             |
| ------ | --------------------------------------------------------------------------------------- |
| ✅ 200 | Request status updated successfully.                                                    |
| ⚠️ 400 | Invalid request ID or status.                                                           |
| ⚠️ 403 | Administrator access required.                                                          |
| ⚠️ 404 | Private screening request not found.                                                    |
| ⚠️ 409 | Invoice is unpaid or the auditorium already has a screening scheduled during that time. |
| ❌ 500 | Server error while updating the request.                                                |

</details>

[Back to top](#movie-theater-booking-api)

---

## Private Screening Invoices

| Method      | Endpoint                                                  | Summary                                             | Access   |
| ----------- | --------------------------------------------------------- | --------------------------------------------------- | -------- |
| 🟢 **POST** | `/api/private-screenings/admin/requests/{id}/invoice`     | Create an invoice for an approved private screening | 🔒 Admin |
| 🔵 **GET**  | `/api/private-screenings/admin/requests/{id}/invoice`     | Get the invoice for a private screening request     | 🔒 Admin |
| 🟢 **POST** | `/api/private-screenings/admin/invoices/{invoiceId}/send` | Email an invoice PDF to the customer                | 🔒 Admin |
| 🟢 **POST** | `/api/private-screenings/admin/invoices/{invoiceId}/paid` | Mark a private screening invoice as paid            | 🔒 Admin |

<details>
<summary>🟢 <strong>POST</strong> <code>/api/private-screenings/admin/requests/{id}/invoice</code> - Create an invoice for an approved private screening</summary>

**Access:** 🔒 Admin

**Parameters**

| Name | In   | Required | Type    | Description |
| ---- | ---- | -------- | ------- | ----------- |
| `id` | path | yes      | integer |             |

**Request body**

| Field     | Type   | Required | Description |
| --------- | ------ | -------- | ----------- |
| `price`   | number | yes      |             |
| `vatRate` | number | yes      |             |
| `dueDate` | string | yes      |             |

**Example request**

```json
{
  "price": 250,
  "vatRate": 25.5,
  "dueDate": "2027-01-15"
}
```

**Responses**

| Code   | Description                                              |
| ------ | -------------------------------------------------------- |
| ✅ 201 | Invoice created successfully                             |
| ⚠️ 400 | Invalid invoice information or screening is not approved |
| ⚠️ 403 | Admin access required                                    |
| ⚠️ 404 | Screening request not found                              |
| ⚠️ 409 | An invoice already exists                                |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/private-screenings/admin/requests/{id}/invoice</code> - Get the invoice for a private screening request</summary>

**Access:** 🔒 Admin

**Parameters**

| Name | In   | Required | Type    | Description |
| ---- | ---- | -------- | ------- | ----------- |
| `id` | path | yes      | integer |             |

**Responses**

| Code   | Description                    |
| ------ | ------------------------------ |
| ✅ 200 | Invoice retrieved successfully |
| ⚠️ 403 | Admin access required          |
| ⚠️ 404 | Invoice not found              |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/private-screenings/admin/invoices/{invoiceId}/send</code> - Email an invoice PDF to the customer</summary>

**Access:** 🔒 Admin

Sends the invoice PDF attachment. The invoice is marked as sent only after the email provider accepts the message. Paid or already sent invoices cannot be sent again.

**Parameters**

| Name        | In   | Required | Type    | Description |
| ----------- | ---- | -------- | ------- | ----------- |
| `invoiceId` | path | yes      | integer |             |

**Responses**

| Code   | Description                                                     |
| ------ | --------------------------------------------------------------- |
| ✅ 200 | Email accepted by the email provider and invoice marked as sent |
| ⚠️ 403 | Admin access required                                           |
| ⚠️ 404 | Invoice not found                                               |
| ⚠️ 409 | Invoice has already been sent or paid                           |
| ❌ 502 | Email provider failed to accept the message                     |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/private-screenings/admin/invoices/{invoiceId}/paid</code> - Mark a private screening invoice as paid</summary>

**Access:** 🔒 Admin

Records payment for a previously sent private screening invoice. Only invoices with status 'sent' can be marked as paid. This does not confirm the private screening booking.

**Parameters**

| Name        | In   | Required | Type    | Description                         |
| ----------- | ---- | -------- | ------- | ----------------------------------- |
| `invoiceId` | path | yes      | integer | ID of the private screening invoice |

**Responses**

| Code   | Description                                     |
| ------ | ----------------------------------------------- |
| ✅ 200 | Invoice successfully marked as paid             |
| ⚠️ 400 | Invalid invoice ID or invoice has not been sent |
| ⚠️ 403 | Admin access required                           |
| ❌ 500 | Server error                                    |

</details>

[Back to top](#movie-theater-booking-api)

---

## Mock Age Verification

| Method      | Endpoint                     | Summary                                | Access    |
| ----------- | ---------------------------- | -------------------------------------- | --------- |
| 🟢 **POST** | `/api/mock/age-verification` | Submit customer's mock age declaration | 🌐 Public |

<details>
<summary>🟢 <strong>POST</strong> <code>/api/mock/age-verification</code> - Submit customer's mock age declaration</summary>

**Access:** 🌐 Public

The customer declares whether they meet the movie's Finnish age requirement. The backend retrieves the movie's actual classification and stores the result in the customer's session. Development simulation only; this does not verify real identity or age.

**Request body**

| Field                 | Type    | Required | Description                                               |
| --------------------- | ------- | -------- | --------------------------------------------------------- |
| `movieId`             | integer | yes      | TMDB ID of the movie.                                     |
| `meetsAgeRequirement` | boolean | yes      | Whether the customer declares they meet the required age. |

**Example request**

```json
{
  "movieId": 550,
  "meetsAgeRequirement": true
}
```

**Responses**

| Code   | Description                                             |
| ------ | ------------------------------------------------------- |
| ✅ 200 | Customer's declaration accepted.                        |
| ⚠️ 400 | Invalid request data or movie classification.           |
| ⚠️ 403 | Customer declares they do not meet the age requirement. |
| ⚠️ 404 | Movie not found.                                        |
| ❌ 500 | Server error.                                           |

</details>

[Back to top](#movie-theater-booking-api)

---

## Master Schedule (Admin)

| Method     | Endpoint                                    | Summary                                                   | Access   |
| ---------- | ------------------------------------------- | --------------------------------------------------------- | -------- |
| 🔵 **GET** | `/api/masterSchedule/admin/master-schedule` | Get master cinema schedule timeline for the month (Admin) | 🔒 Admin |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/masterSchedule/admin/master-schedule</code> - Get master cinema schedule timeline for the month (Admin)</summary>

**Access:** 🔒 Admin

Retrieves a unified feed combining public showtimes and approved corporate private screening requests across a 30-day rolling window. Requires an active admin session.

**Responses**

| Code   | Description                                                         |
| ------ | ------------------------------------------------------------------- |
| ✅ 200 | Master schedule data retrieved successfully for the monthly window. |
| ⚠️ 401 | Unauthorized (User is not logged in).                               |
| ⚠️ 403 | Forbidden (Administrator access required).                          |
| ❌ 500 | Server error while fetching master schedule data.                   |

</details>

[Back to top](#movie-theater-booking-api)

---

## Bookings

| Method        | Endpoint                              | Summary                                           | Access             |
| ------------- | ------------------------------------- | ------------------------------------------------- | ------------------ |
| 🟢 **POST**   | `/api/bookings/hold`                  | Temporarily hold seats for a showtime             | 🔒 Logged in       |
| 🔴 **DELETE** | `/api/bookings/hold`                  | Release multiple temporary seat holds             | 🔒 Logged in       |
| 🔵 **GET**    | `/api/bookings/showtime/{showtimeId}` | Fetch booked and reserved seats for a showtime    | 🌐 Public          |
| 🟢 **POST**   | `/api/bookings/reservations`          | Create a Pay Later seat reservation               | 🔒 Logged in       |
| 🟢 **POST**   | `/api/bookings/confirm`               | Verify an existing Stripe booking                 | 🌐 Public          |
| 🟢 **POST**   | `/api/bookings`                       | Create cashier bookings with cash or card payment | 🔒 Cashier / admin |

<details>
<summary>🟢 <strong>POST</strong> <code>/api/bookings/hold</code> - Temporarily hold seats for a showtime</summary>

**Access:** 🔒 Logged in

Temporarily reserves selected seats for a registered user or guest. Holds expire after 3 minutes. Adding more seats does not reset the original expiration time. Regular customers can hold a maximum of 6 seats per showtime. Cashiers and admins are exempt from this limit and can hold any number of available seats. Seat 11 is reserved for staff and cannot be selected.

**Request body**

| Field         | Type    | Required | Description                    |
| ------------- | ------- | -------- | ------------------------------ |
| `showtimeId`  | integer | yes      |                                |
| `seatNumbers` | array   | yes      |                                |
| `email`       | string  | no       | Optional guest customer email. |

**Example request**

```json
{
  "showtimeId": 52,
  "seatNumbers": [12, 13],
  "email": "string"
}
```

**Responses**

| Code   | Description                                       |
| ------ | ------------------------------------------------- |
| ✅ 201 | Seats successfully held for 3 minutes.            |
| ⚠️ 400 | Invalid seat selection or booking rules violated. |
| ⚠️ 404 | Showtime not found.                               |
| ⚠️ 409 | One or more seats are unavailable.                |
| ❌ 500 | Internal server error.                            |

</details>

<details>
<summary>🔴 <strong>DELETE</strong> <code>/api/bookings/hold</code> - Release multiple temporary seat holds</summary>

**Access:** 🔒 Logged in

Releases one or more temporary seat holds belonging to the current registered user or guest session. It cannot release another customer's holds, Pay Later reservations, or confirmed bookings.

**Request body**

| Field         | Type    | Required | Description |
| ------------- | ------- | -------- | ----------- |
| `showtimeId`  | integer | yes      |             |
| `seatNumbers` | array   | yes      |             |

**Example request**

```json
{
  "showtimeId": 1,
  "seatNumbers": [12, 13, 14]
}
```

**Responses**

| Code   | Description                                  |
| ------ | -------------------------------------------- |
| ✅ 200 | Temporary seat holds processed successfully. |
| ⚠️ 400 | Invalid showtime or seat numbers.            |
| ❌ 500 | Server error.                                |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/bookings/showtime/{showtimeId}</code> - Fetch booked and reserved seats for a showtime</summary>

**Access:** 🌐 Public

Returns active reservations and confirmed bookings for the selected showtime, identifying the current user's or guest's own temporary holds.

**Parameters**

| Name         | In   | Required | Type    | Description |
| ------------ | ---- | -------- | ------- | ----------- |
| `showtimeId` | path | yes      | integer |             |

**Responses**

| Code   | Description                                      |
| ------ | ------------------------------------------------ |
| ✅ 200 | Booked and reserved seats returned successfully. |
| ❌ 500 | Failed to retrieve bookings.                     |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/bookings/reservations</code> - Create a Pay Later seat reservation</summary>

**Access:** 🔒 Logged in

Converts the authenticated customer's active 5-minute seat holds into normal Pay Later reservations. Reservations expire two hours before showtime, subject to the existing four-hour reservation cutoff.

**Request body**

| Field         | Type    | Required | Description |
| ------------- | ------- | -------- | ----------- |
| `showtimeId`  | integer | yes      |             |
| `seatNumbers` | array   | yes      |             |
| `adultCount`  | integer | no       |             |
| `childCount`  | integer | no       |             |
| `totalPrice`  | number  | no       |             |

**Example request**

```json
{
  "showtimeId": 1,
  "seatNumbers": [1],
  "adultCount": 1,
  "childCount": 1,
  "totalPrice": 1.5
}
```

**Responses**

| Code   | Description                                                              |
| ------ | ------------------------------------------------------------------------ |
| ✅ 201 | Reservations created successfully.                                       |
| ⚠️ 400 | Invalid seat data or reservation conflict.                               |
| ⚠️ 401 | Authentication required.                                                 |
| ⚠️ 409 | One or more seats are unavailable or their temporary holds have expired. |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/bookings/confirm</code> - Verify an existing Stripe booking</summary>

**Access:** 🌐 Public

Verifies Stripe payment and checks the existing reservation group. This endpoint never inserts or updates bookings. The Stripe webhook is responsible for confirming reservations.

**Request body**

| Field       | Type   | Required | Description                 |
| ----------- | ------ | -------- | --------------------------- |
| `sessionId` | string | yes      | Stripe Checkout Session ID. |

**Example request**

```json
{
  "sessionId": "string"
}
```

**Responses**

| Code   | Description                                                               |
| ------ | ------------------------------------------------------------------------- |
| ✅ 200 | All reservations have been confirmed by the webhook.                      |
| ✅ 202 | Payment succeeded but the webhook has not confirmed the reservations yet. |
| ⚠️ 400 | Invalid session or payment not completed.                                 |
| ⚠️ 404 | Reservation group not found.                                              |
| ⚠️ 409 | Reservation data does not match Stripe metadata.                          |
| ❌ 500 | Verification failed.                                                      |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/bookings</code> - Create cashier bookings with cash or card payment</summary>

**Access:** 🔒 Cashier / admin

Creates confirmed bookings and records manual cash or physical card payment.

**Request body**

| Field               | Type    | Required | Description                                  |
| ------------------- | ------- | -------- | -------------------------------------------- |
| `showtimeId`        | integer | yes      |                                              |
| `seatNumbers`       | array   | yes      |                                              |
| `paymentMethod`     | string  | yes      | Allowed: cash, card.                         |
| `customeremail`     | string  | no       |                                              |
| `externalReference` | string  | no       | Optional receipt or card terminal reference. |

**Example request**

```json
{
  "showtimeId": 1,
  "seatNumbers": [1],
  "paymentMethod": "cash",
  "customeremail": "string",
  "externalReference": "string"
}
```

**Responses**

| Code   | Description                                |
| ------ | ------------------------------------------ |
| ✅ 201 | Payment and bookings created successfully. |
| ⚠️ 400 | Invalid booking or payment data.           |
| ⚠️ 403 | Cashier or admin access required.          |
| ⚠️ 409 | One or more seats are unavailable.         |
| ❌ 500 | Failed to create cashier booking.          |

</details>

[Back to top](#movie-theater-booking-api)

---

## Cashier Bookings

| Method        | Endpoint                                             | Summary                                                      | Access             |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------ | ------------------ |
| 🔴 **DELETE** | `/api/bookings/{reservationGroupId}/cancel`          | Cancel an unpaid customer reservation                        | 🔒 Cashier / admin |
| 🟢 **POST**   | `/api/bookings/{reservationGroupId}/cashier-payment` | Complete an existing reservation with manual cashier payment | 🔒 Cashier / admin |

<details>
<summary>🔴 <strong>DELETE</strong> <code>/api/bookings/{reservationGroupId}/cancel</code> - Cancel an unpaid customer reservation</summary>

**Access:** 🔒 Cashier / admin

Allows an authenticated cashier or administrator to cancel an entire customer reservation group or selected seats. Only active, unpaid reservations can be cancelled. Confirmed bookings and bookings linked to payments cannot be deleted. Cashiers cannot cancel their own reservations. The cancellation reason is validated but is not stored in the database.

**Parameters**

| Name                 | In   | Required | Type   | Description                     |
| -------------------- | ---- | -------- | ------ | ------------------------------- |
| `reservationGroupId` | path | yes      | string | Reservation group ID to cancel. |

**Request body**

| Field         | Type    | Required | Description                                                                              |
| ------------- | ------- | -------- | ---------------------------------------------------------------------------------------- |
| `reason`      | string  | yes      | Reason for cancelling the reservation. Allowed: CUSTOMER_REQUEST, NO_SHOW.               |
| `cancelAll`   | boolean | no       | Set true to cancel the entire reservation group.                                         |
| `seatNumbers` | array   | no       | Seat numbers to cancel when cancelAll is false. Required when cancelling selected seats. |

**Example request**

```json
{
  "reason": "CUSTOMER_REQUEST",
  "cancelAll": false,
  "seatNumbers": [12, 13]
}
```

**Responses**

| Code   | Description                                                                        |
| ------ | ---------------------------------------------------------------------------------- |
| ✅ 200 | Reservation seats cancelled successfully.                                          |
| ⚠️ 400 | Invalid cancellation reason, invalid seats, or reservation cannot be cancelled.    |
| ⚠️ 403 | Cashier or administrator access required, or attempting to cancel own reservation. |
| ⚠️ 404 | Reservation group not found.                                                       |
| ❌ 500 | Internal server error.                                                             |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/bookings/{reservationGroupId}/cashier-payment</code> - Complete an existing reservation with manual cashier payment</summary>

**Access:** 🔒 Cashier / admin

Allows an authenticated cashier or administrator to change the seats of an existing Pay Later reservation and complete payment using cash or a card terminal. Existing booking rows are updated rather than creating duplicate bookings.

**Parameters**

| Name                 | In   | Required | Type   | Description           |
| -------------------- | ---- | -------- | ------ | --------------------- |
| `reservationGroupId` | path | yes      | string | Reservation group ID. |

**Request body**

| Field               | Type    | Required | Description          |
| ------------------- | ------- | -------- | -------------------- |
| `showtimeId`        | integer | yes      |                      |
| `seatNumbers`       | array   | yes      |                      |
| `paymentMethod`     | string  | yes      | Allowed: cash, card. |
| `customerEmail`     | string  | no       |                      |
| `externalReference` | string  | no       |                      |

**Example request**

```json
{
  "showtimeId": 25,
  "seatNumbers": [52, 53],
  "paymentMethod": "cash",
  "customerEmail": "customer@example.com",
  "externalReference": "RECEIPT-12345"
}
```

**Responses**

| Code   | Description                                                 |
| ------ | ----------------------------------------------------------- |
| ✅ 200 | Reservation payment completed successfully.                 |
| ⚠️ 400 | Invalid request, unavailable seats, or expired reservation. |
| ⚠️ 403 | Cashier or administrator access required.                   |
| ⚠️ 404 | Reservation or showtime not found.                          |
| ⚠️ 409 | Reservation has already been processed.                     |
| ❌ 500 | Internal server error.                                      |

</details>

[Back to top](#movie-theater-booking-api)

---

## Auditoriums

| Method     | Endpoint           | Summary             | Access    |
| ---------- | ------------------ | ------------------- | --------- |
| 🔵 **GET** | `/api/auditoriums` | Get all auditoriums | 🌐 Public |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/auditoriums</code> - Get all auditoriums</summary>

**Access:** 🌐 Public

Retrieves a list of all theaters and auditoriums ordered alphabetically by name for selectors and navigation dropdowns.

**Responses**

| Code   | Description                                 |
| ------ | ------------------------------------------- |
| ✅ 200 | List of auditoriums retrieved successfully. |
| ❌ 500 | Server error while fetching auditoriums.    |

</details>

[Back to top](#movie-theater-booking-api)

---

## Public Settings

| Method     | Endpoint               | Summary                    | Access    |
| ---------- | ---------------------- | -------------------------- | --------- |
| 🔵 **GET** | `/api/public-settings` | Get public cinema settings | 🌐 Public |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/public-settings</code> - Get public cinema settings</summary>

**Access:** 🌐 Public

Returns public cinema configuration used by the customer-facing website, including whether Christmas decorations are enabled.

**Responses**

| Code   | Description                         |
| ------ | ----------------------------------- |
| ✅ 200 | Settings retrieved successfully.    |
| ⚠️ 404 | Business settings not found.        |
| ❌ 500 | Failed to retrieve public settings. |

**Example successful response**

```json
{
  "success": true,
  "christmasMode": true
}
```

</details>

[Back to top](#movie-theater-booking-api)

---

## Authentication

| Method      | Endpoint    | Summary                     | Access       |
| ----------- | ----------- | --------------------------- | ------------ |
| 🟢 **POST** | `/register` | Register a new user         | 🌐 Public    |
| 🟢 **POST** | `/login`    | Login user                  | 🔒 Logged in |
| 🔵 **GET**  | `/me`       | Check authentication status | 🔒 Logged in |
| 🟢 **POST** | `/logout`   | Logout user                 | 🌐 Public    |

<details>
<summary>🟢 <strong>POST</strong> <code>/register</code> - Register a new user</summary>

**Access:** 🌐 Public

Creates a new user account after verifying the Cloudflare Turnstile CAPTCHA.

**Request body**

| Field          | Type   | Required | Description                              |
| -------------- | ------ | -------- | ---------------------------------------- |
| `email`        | string | yes      |                                          |
| `phone`        | string | no       |                                          |
| `password`     | string | yes      |                                          |
| `captchaToken` | string | yes      | Cloudflare Turnstile verification token. |

**Example request**

```json
{
  "email": "string",
  "phone": "+358401234567",
  "password": "string",
  "captchaToken": "string"
}
```

**Responses**

| Code   | Description                                  |
| ------ | -------------------------------------------- |
| ✅ 201 | Registration successful                      |
| ⚠️ 400 | Invalid input or CAPTCHA verification failed |
| ⚠️ 409 | Email is already registered                  |
| ❌ 500 | Registration failed                          |
| ❌ 503 | CAPTCHA verification service unavailable     |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/login</code> - Login user</summary>

**Access:** 🔒 Logged in

Authenticates a user and creates an Express session.

**Request body**

| Field      | Type   | Required | Description |
| ---------- | ------ | -------- | ----------- |
| `email`    | string | yes      |             |
| `password` | string | yes      |             |

**Example request**

```json
{
  "email": "user@example.com",
  "password": "Password@123"
}
```

**Responses**

| Code   | Description                                        |
| ------ | -------------------------------------------------- |
| ✅ 200 | Login successful. A session cookie is created.     |
| ⚠️ 401 | Invalid email or password                          |
| ⚠️ 429 | Too many login attempts (maximum 5 per 15 minutes) |
| ❌ 500 | Server error during login                          |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/me</code> - Check authentication status</summary>

**Access:** 🔒 Logged in

Returns the currently authenticated user's session details.

**Responses**

| Code   | Description               |
| ------ | ------------------------- |
| ✅ 200 | User is authenticated     |
| ⚠️ 401 | User is not authenticated |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/logout</code> - Logout user</summary>

**Access:** 🌐 Public

Destroys the current Express session and clears the session cookie.

**Responses**

| Code   | Description       |
| ------ | ----------------- |
| ✅ 200 | Logout successful |
| ❌ 500 | Could not log out |

</details>

[Back to top](#movie-theater-booking-api)

---

## Admin

| Method     | Endpoint                    | Summary                        | Access   |
| ---------- | --------------------------- | ------------------------------ | -------- |
| 🔵 **GET** | `/api/admin/email-events`   | Get email monitoring data      | 🔒 Admin |
| 🔵 **GET** | `/api/admin/dashboard`      | Get admin dashboard statistics | 🔒 Admin |
| 🔵 **GET** | `/api/admin/business-rules` | Get business rules             | 🔒 Admin |
| 🟠 **PUT** | `/api/admin/business-rules` | Update business rules          | 🔒 Admin |
| 🔵 **GET** | `/api/admin/revenue`        | Get revenue dashboard data     | 🔒 Admin |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/admin/email-events</code> - Get email monitoring data</summary>

**Access:** 🔒 Admin

Retrieves email event records from Google Sheets, including summary statistics, paginated email history, and a list of unique email recipients. Admin access is required.

**Parameters**

| Name    | In    | Required | Type    | Description                       |
| ------- | ----- | -------- | ------- | --------------------------------- |
| `page`  | query | no       | integer | Page number for email history.    |
| `limit` | query | no       | integer | Number of email records per page. |

**Responses**

| Code   | Description                                   |
| ------ | --------------------------------------------- |
| ✅ 200 | Email monitoring data retrieved successfully. |
| ⚠️ 403 | Admin access required.                        |
| ❌ 500 | Failed to fetch email monitoring data.        |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/admin/dashboard</code> - Get admin dashboard statistics</summary>

**Access:** 🔒 Admin

Retrieves dashboard statistics for authenticated administrators.

**Responses**

| Code   | Description                                       |
| ------ | ------------------------------------------------- |
| ✅ 200 | Admin dashboard statistics retrieved successfully |
| ⚠️ 403 | Forbidden - Admin access required                 |
| ❌ 500 | Server error fetching admin data                  |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/admin/business-rules</code> - Get business rules</summary>

**Access:** 🔒 Admin

Retrieves the cinema's current business rules. Admin access required.

**Responses**

| Code   | Description                           |
| ------ | ------------------------------------- |
| ✅ 200 | Business rules retrieved successfully |
| ⚠️ 403 | Admin access required                 |
| ⚠️ 404 | Business rules not found              |
| ❌ 500 | Server error                          |

</details>

<details>
<summary>🟠 <strong>PUT</strong> <code>/api/admin/business-rules</code> - Update business rules</summary>

**Access:** 🔒 Admin

Updates the cinema's business rules. Admin access required.

**Request body**

| Field                        | Type    | Required | Description |
| ---------------------------- | ------- | -------- | ----------- |
| `maxSeatsPerBooking`         | integer | yes      |             |
| `seatHoldDuration`           | integer | yes      |             |
| `checkoutHoldDuration`       | integer | yes      |             |
| `childDiscount`              | number  | yes      |             |
| `standardTicketPrice`        | number  | yes      |             |
| `maxUnpaidReservations`      | integer | yes      |             |
| `schedulingWindowDays`       | integer | yes      |             |
| `screeningBufferMinutes`     | integer | yes      |             |
| `reservationClosureHours`    | integer | yes      |             |
| `orphanSeatBypassPercentage` | number  | yes      |             |
| `loyaltyReward`              | integer | yes      |             |
| `loyaltyDiscountPercentage`  | number  | yes      |             |
| `commercialBufferMinutes`    | integer | yes      |             |
| `premiereSurcharge`          | number  | yes      |             |
| `businessTimeZone`           | string  | yes      |             |

**Example request**

```json
{
  "maxSeatsPerBooking": 6,
  "seatHoldDuration": 3,
  "checkoutHoldDuration": 10,
  "childDiscount": 50,
  "standardTicketPrice": 12,
  "maxUnpaidReservations": 6,
  "schedulingWindowDays": 15,
  "screeningBufferMinutes": 15,
  "reservationClosureHours": 4,
  "orphanSeatBypassPercentage": 85,
  "loyaltyReward": 10,
  "loyaltyDiscountPercentage": 50,
  "commercialBufferMinutes": 5,
  "premiereSurcharge": 0,
  "businessTimeZone": "Europe/Helsinki"
}
```

**Responses**

| Code   | Description                         |
| ------ | ----------------------------------- |
| ✅ 200 | Business rules updated successfully |
| ⚠️ 400 | Invalid business rules              |
| ⚠️ 403 | Admin access required               |
| ⚠️ 404 | Business rules not found            |
| ❌ 500 | Server error                        |

</details>

<details>
<summary>🔵 <strong>GET</strong> <code>/api/admin/revenue</code> - Get revenue dashboard data</summary>

**Access:** 🔒 Admin

Returns revenue summaries for today, this week, this month, and this year, along with monthly and daily revenue trends. Only successful EUR payments are included. All date calculations use the Europe/Helsinki timezone.

**Responses**

| Code   | Description                          |
| ------ | ------------------------------------ |
| ✅ 200 | Revenue data retrieved successfully. |
| ⚠️ 403 | Admin access required.               |
| ❌ 500 | Failed to fetch revenue data.        |

</details>

[Back to top](#movie-theater-booking-api)

---

## Cashier

| Method     | Endpoint                 | Summary               | Access             |
| ---------- | ------------------------ | --------------------- | ------------------ |
| 🔵 **GET** | `/api/cashier/dashboard` | Get cashier dashboard | 🔒 Cashier / admin |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/cashier/dashboard</code> - Get cashier dashboard</summary>

**Access:** 🔒 Cashier / admin

Retrieves cashier dashboard information. Access is restricted to authenticated cashiers and admins.

**Responses**

| Code   | Description                               |
| ------ | ----------------------------------------- |
| ✅ 200 | Cashier dashboard retrieved successfully. |
| ⚠️ 401 | Authentication required.                  |
| ⚠️ 403 | Cashier or admin role required.           |
| ❌ 500 | Server error fetching cashier data.       |

</details>

[Back to top](#movie-theater-booking-api)

---

## User

| Method        | Endpoint                                           | Summary                                            | Access       |
| ------------- | -------------------------------------------------- | -------------------------------------------------- | ------------ |
| 🔵 **GET**    | `/api/user/bookings`                               | Get all bookings for the logged-in user            | 🔒 Logged in |
| 🔴 **DELETE** | `/api/user/reservations/{groupId}`                 | Cancel an entire reservation group                 | 🔒 Logged in |
| 🔴 **DELETE** | `/api/user/bookings/{bookingId}`                   | Cancel an individual booking                       | 🔒 Logged in |
| 🟢 **POST**   | `/api/user/reservations/{groupId}/stripe-checkout` | Create Stripe Checkout for an existing reservation | 🔒 Logged in |

<details>
<summary>🔵 <strong>GET</strong> <code>/api/user/bookings</code> - Get all bookings for the logged-in user</summary>

**Access:** 🔒 Logged in

Retrieves all reserved and confirmed bookings belonging to the authenticated user.

**Responses**

| Code   | Description                          |
| ------ | ------------------------------------ |
| ✅ 200 | User bookings retrieved successfully |
| ⚠️ 401 | Unauthorized - Please log in         |
| ❌ 500 | Server error fetching user bookings  |

</details>

<details>
<summary>🔴 <strong>DELETE</strong> <code>/api/user/reservations/{groupId}</code> - Cancel an entire reservation group</summary>

**Access:** 🔒 Logged in

Cancels all reserved seats belonging to a reservation group for the authenticated user.

**Parameters**

| Name      | In   | Required | Type   | Description          |
| --------- | ---- | -------- | ------ | -------------------- |
| `groupId` | path | yes      | string | Reservation group ID |

**Responses**

| Code   | Description                                                |
| ------ | ---------------------------------------------------------- |
| ✅ 200 | Reservation group successfully cancelled                   |
| ⚠️ 401 | Unauthorized                                               |
| ⚠️ 404 | Reservation group not found, already paid, or unauthorized |
| ❌ 500 | Server error cancelling reservation group                  |

</details>

<details>
<summary>🔴 <strong>DELETE</strong> <code>/api/user/bookings/{bookingId}</code> - Cancel an individual booking</summary>

**Access:** 🔒 Logged in

Cancels an individual reserved seat belonging to the authenticated user.

**Parameters**

| Name        | In   | Required | Type    | Description |
| ----------- | ---- | -------- | ------- | ----------- |
| `bookingId` | path | yes      | integer | Booking ID  |

**Responses**

| Code   | Description                                      |
| ------ | ------------------------------------------------ |
| ✅ 200 | Individual booking successfully cancelled        |
| ⚠️ 401 | Unauthorized                                     |
| ⚠️ 404 | Booking not found, already paid, or unauthorized |
| ❌ 500 | Server error cancelling individual booking       |

</details>

<details>
<summary>🟢 <strong>POST</strong> <code>/api/user/reservations/{groupId}/stripe-checkout</code> - Create Stripe Checkout for an existing reservation</summary>

**Access:** 🔒 Logged in

Creates a Stripe Checkout Session for an unpaid reservation group belonging to the authenticated user. Reservation details and price are retrieved from the database.

**Parameters**

| Name      | In   | Required | Type   | Description                    |
| --------- | ---- | -------- | ------ | ------------------------------ |
| `groupId` | path | yes      | string | Existing reservation group ID. |

**Responses**

| Code   | Description                                                         |
| ------ | ------------------------------------------------------------------- |
| ✅ 200 | Stripe Checkout Session created successfully.                       |
| ⚠️ 401 | User is not authenticated.                                          |
| ⚠️ 404 | Reservation group not found.                                        |
| ⚠️ 409 | Reservation is expired, already paid, or not eligible for checkout. |
| ❌ 500 | Failed to create Stripe Checkout Session.                           |

</details>

[Back to top](#movie-theater-booking-api)

---
