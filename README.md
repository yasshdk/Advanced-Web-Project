# Advanced Web Project Setup

A full-stack, containerized cinema booking application featuring a React frontend, Node.js/Express backend, and PostgreSQL database, managed with Docker Compose.

---

## Part 1: Installing Docker Desktop on Windows 11

Before running the project, your computer needs Docker and its Linux backend configured.

### Step 1: Enable WSL 2

Docker Desktop on Windows uses WSL 2 to run Linux containers.

1. Right-click the Windows Start button and select **Terminal (Admin)** or **PowerShell (Admin)**.
2. Run:

```bash
wsl --install
```

3. Restart your computer if prompted.

### Step 2: Download and Install Docker Desktop

1. Visit the [official Docker Desktop download page](https://docs.docker.com/desktop/setup/install/windows-install/).
2. Download and run the installer.
3. Make sure **Use WSL 2 instead of Hyper-V** is selected, if prompted.
4. Finish the installation and launch Docker Desktop.
5. Wait until Docker Desktop indicates that it is running.

Helpful video walkthroughs:

- [Docker Desktop for Windows 11: Complete Installation Guide](https://www.youtube.com/watch?v=F-GFS6yRysU)
- [How to Install Docker on Windows 11 for Beginners](https://www.youtube.com/watch?v=ctgqMd4MToQ)

---

## Part 2: Cloning and Running the Project

Once Docker Desktop is running, clone the repository and start the application.

### Step 1: Clone the Repository

Open PowerShell or Git Bash and run:

```bash
git clone https://github.com/yasshdk/Advanced-Web-Project.git
cd Advanced-Web-Project
```

Switch to the initial setup branch if required:

```bash
git checkout chore/initial-setup
```

Check the repository for the correct branch if the project has since moved to another branch.

### Step 2: Configure Environment Variables

Create a `.env` file in the project root, next to `docker-compose.yml`.

See [Environment Variables](#environment-variables) below for the required configuration.

### Step 3: Start the Application

Run this command from the project root:

```bash
docker compose up --build
```

The first build may take a few minutes while Docker downloads the required images and builds the application containers.

You do not need to install Node.js, npm or PostgreSQL directly on your computer for the Docker-based development setup.

---

## Part 3: Accessing the Application

Once the containers have started successfully, access the services through your browser.

| Service                    | URL                                                              | Purpose                                                       |
| :------------------------- | :--------------------------------------------------------------- | :------------------------------------------------------------ |
| Frontend (React/Vite)      | [http://localhost:3000](http://localhost:3000)                   | Cinema application for customers, cashiers and administrators |
| Backend API (Node/Express) | [http://localhost:5000](http://localhost:5000)                   | Backend API and database connection status                    |
| Swagger API documentation  | [http://localhost:5000/api-docs](http://localhost:5000/api-docs) | Interactive API documentation                                 |
| Adminer                    | [http://localhost:8080](http://localhost:8080)                   | PostgreSQL database administration                            |
| Mailpit                    | [http://localhost:8025](http://localhost:8025)                   | Development email inbox                                       |

### Quick Checks

- **Backend:** Open [http://localhost:5000](http://localhost:5000) and check the response and database connection status.
- **Emails:** Complete a test booking and inspect the email in [Mailpit](http://localhost:8025).
- **Database:** Open [Adminer](http://localhost:8080) and inspect the `bookings` and `payments` tables after a test booking.

### If Something Does Not Open

- Wait a few seconds and refresh the page.
- Check that ports 3000, 5000, 8080 and 8025 are not being used by other applications.
- Inspect the Docker Compose terminal output for error messages.
- Check that Docker Desktop is running.

---

## Part 4: User Role Management (Admin and Cashier)

Users can register through the cinema application using the browser. By default, newly registered users receive the standard user role.

To assign additional permissions, an existing user's role can be changed directly in the PostgreSQL database using Docker Compose and Windows PowerShell.

### Step 1: Register a User

1. Open the cinema application at [http://localhost:3000](http://localhost:3000).
2. Register a new account using the desired email address.
3. Make sure the registration is successful before proceeding.

### Step 2: Assign an Admin or Cashier Role

Open Windows PowerShell in the project root directory (where `docker-compose.yml` is located).

**To make a user an Administrator**, run:

```powershell
docker compose exec postgres psql -U theater_user -d movie_theater_db -c "UPDATE users SET role = 'admin' WHERE email = 'user@example.com';"
```

**To make a user a Cashier**, run:

```powershell
docker compose exec postgres psql -U theater_user -d movie_theater_db -c "UPDATE users SET role = 'cashier' WHERE email = 'user@example.com';"
```

Replace `user@example.com` with the email address of the registered account.

### Step 3: Verify the User's Role

To check that the role was successfully updated, run:

```powershell
docker compose exec postgres psql -U theater_user -d movie_theater_db -c "SELECT email, role FROM users WHERE email = 'user@example.com';"
```

The result should display the user's email address and assigned role (`admin` or `cashier`).

### Important Notes

- The user must register through the application before their role can be changed.
- Role changes are performed directly in PostgreSQL and do not require changes to the application source code.
- The user may need to log out and log back in for the updated permissions to take effect, depending on how the application manages authentication sessions.
- Only trusted administrators should be given Admin privileges.
- These commands assume the database uses a `users` table with a `role` column and supports the values `admin` and `cashier`.

---

## Part 5: Stopping the Application

To stop the running application, press `Ctrl + C` in the terminal running Docker Compose.

To stop and remove the containers:

```bash
docker compose down
```

This normally preserves named Docker volumes, including persisted database data.

To also remove the associated Compose volumes:

```bash
docker compose down -v
```

**Warning:** Removing the volumes deletes the persisted database data.

---

## Environment Variables

Create a `.env` file in the project root, alongside `docker-compose.yml`.

Never commit your actual `.env` file or private credentials to GitHub.

### Part 6 :Environment Configuration

```env
# Movie data (TMDB)
TMDB_KEY=

# Frontend and backend addresses
VITE_API_URL=http://localhost:5000
CLIENT_URL=http://localhost:3000

# Stripe payments (use test keys)
STRIPE_KEY=
STRIPE_WEBHOOK_SECRET=

# Backend
SESSION_SECRET=
NODE_ENV=development

# Email (Brevo SMTP)
BREVO_HOST=smtp-relay.brevo.com
BREVO_PORT=587
BREVO_USER=
BREVO_PASS=
BREVO_SENDER_EMAIL=

# CAPTCHA (Cloudflare Turnstile)
TURNSTILE_SECRET_KEY=
VITE_TURNSTILE_SITE_KEY=

# Google Sheets
GOOGLE_SHEET_ID=
GOOGLE_APPLICATION_CREDENTIALS=/app/google-service-account.json
```

### Environment Variable Reference

| Variable                         | Purpose                                                         | Where to get it                                                                |
| :------------------------------- | :-------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| `TMDB_KEY`                       | Fetches movie information, posters and trailers                 | API key from your [TMDB account](https://www.themoviedb.org/)                  |
| `VITE_API_URL`                   | Backend URL used by the React frontend                          | Keep `http://localhost:5000` for local development                             |
| `CLIENT_URL`                     | Frontend URL used by the backend                                | Keep `http://localhost:3000` for local development                             |
| `STRIPE_KEY`                     | Creates Stripe Checkout sessions                                | Stripe test secret key, beginning with `sk_test_`                              |
| `STRIPE_WEBHOOK_SECRET`          | Verifies Stripe webhook signatures                              | Generated by Stripe CLI or available through your Stripe webhook configuration |
| `SESSION_SECRET`                 | Express session secret                                          | Generate a long random value                                                   |
| `NODE_ENV`                       | Defines the application environment                             | Use `development` locally                                                      |
| `BREVO_HOST`                     | Brevo SMTP server                                               | `smtp-relay.brevo.com`                                                         |
| `BREVO_PORT`                     | SMTP port                                                       | `587`                                                                          |
| `BREVO_USER` and `BREVO_PASS`    | SMTP authentication                                             | Brevo SMTP & API settings                                                      |
| `BREVO_SENDER_EMAIL`             | Sender email address                                            | A verified sender address in Brevo                                             |
| `TURNSTILE_SECRET_KEY`           | Backend CAPTCHA verification                                    | [Cloudflare Turnstile dashboard](https://dash.cloudflare.com/)                 |
| `VITE_TURNSTILE_SITE_KEY`        | Displays the CAPTCHA widget in the frontend                     | [Cloudflare Turnstile dashboard](https://dash.cloudflare.com/)                 |
| `GOOGLE_SHEET_ID`                | Identifies the Google Sheet                                     | The ID between `/d/` and `/edit` in the spreadsheet URL                        |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to Google service account credentials inside the container | Keep the configured path and provide the JSON key file                         |

### Generating a Session Secret

You can generate a random session secret using Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Stripe Webhook Configuration

For local development, the Stripe CLI can forward webhook events to your backend:

```bash
stripe listen --forward-to localhost:5000/api/stripe/webhook
```

Copy the webhook signing secret printed by the CLI (beginning with `whsec_`) into `STRIPE_WEBHOOK_SECRET`.

If you need to retrieve the Stripe CLI output again, run:

```bash
docker compose logs --tail 50 stripe-cli
```

This displays the latest 50 log lines from the Stripe CLI container, where the webhook signing secret may be printed.

### Google Sheets Configuration

### 1. Enable the Google Sheets API and Create a Service Account JSON Key

Follow Google's official guides to set up your project and credentials:

1. **Enable the API:** [Google Workspace — Enable Google Workspace APIs](https://developers.google.com/workspace/guides/enable-apis) (select or create a project in Google Cloud Console, go to **APIs & Services > Library**, search for **Google Sheets API**, and click **Enable**).
2. **Create the Service Account & JSON Key:** [Google Workspace — Create Access Credentials](https://developers.google.com/workspace/guides/create-credentials) (go to **IAM & Admin > Service Accounts**, create a service account, open the account's **Keys** tab, click **Add key > Create new key**, choose **JSON**, and download the key file).

### 2. Save the JSON Key File Locally

Place your downloaded service account JSON key file in the `backend` folder as:

```text
backend/google-service-account.json
```

Make sure .env and google-service-account.json are listed in .gitignore so secrets are never committed to GitHub.

### 3. Share the Google Sheet with the Service Account Email

Open google-service-account.json and copy the client_email address (it looks like your-service-account@your-project.iam.gserviceaccount.com).

Open your target Google Sheet (using the spreadsheet ID from its URL for GOOGLE_SHEET_ID), click Share, paste the service account's client_email address, set the permission to Editor, and share it so the backend can read and append rows.

### 4. Configure Worksheet Tab Names (Sheet1 and Payments) and Required Fields

Inside that Google Sheet, set up the worksheet tabs and column order (A onward) expected by the backend code:

Sheet1 — Used for email event logging (A:K, 11 columns; or set GOOGLE_SHEET_TAB in .env if you use a different tab name for email events):

A: eventId (generated via crypto.randomUUID())

B: timestamp (ISO string)

C: environment (NODE_ENV, defaults to development)

D: provider

E: event / eventType

F: recipient / to (used to build the mailing list)

G: subject

H: messageId

I: status (e.g., accepted or failed)

J: bookingId / bookingIds (comma-separated)

K: details

Payments — Used for Stripe payment event logging (A:M, 13 columns; hardcoded as Payments in the payment logger):

A: stripeEventId (or generated UUID if missing; checked on Payments!A2:A to prevent duplicates)

B: timestamp (ISO string)

C: bookingId

D: customerEmail

E: amount

F: currency (defaults to eur)

G: paymentStatus

H: provider (hardcoded as Stripe)

I: transactionId

J: refundAmount

K: failureReason

L: environment (NODE_ENV, defaults to development)

M: details

Ensure both tabs exist with matching names and column headers in row 1 (A1:K1 for Sheet1 and A1:M1 for Payments) so row 2 reads and row appends line up properly.

### Important Security Notes

- Variables beginning with `VITE_` are included in the frontend bundle and are visible to users. Never store private keys or secrets in them.
- Add `.env` and `google-service-account.json` to `.gitignore`.
- Maintain a `.env.example` file with the same variable names and empty placeholder values.
- Never commit actual API keys, passwords, session secrets or service account credentials.

---

## Part 7 : Documentation

The project includes additional technical documentation explaining the application's architecture, design decisions, database structure, integrations and development process.

---

---

## Documentation

Additional technical documentation is available in the `backend/docs/` folder.

- [Technical Architecture and Design](backend/docs/technical-architecture.md)
- [API Documentation](backend/docs/API.md)

Interactive API documentation is also available through Swagger:

[Open Swagger API Documentation](http://localhost:5000/api-docs)

System architecture, database and functional workflow diagrams are available in the project's Miro workspace.

System architecture, database and functional workflow diagrams are available in the project's Miro workspace.

## Part 8: Testing

Rio Cinema uses a combination of automated and manual testing to ensure application functionality, reliability and quality.

### Test Plan

The test plan documents the requirements, priorities, test types, test descriptions and expected results across the five Rio Cinema user categories: Guest User, Registered User, Cashier, Admin and Private Screening Customer.

[**View Comprehensive Test Plan →**](backend/docs/testing/TEST-PLAN.md)

### Test Results

The test results document records executed tests, actual results, pass/fail status, identified issues and supporting evidence.

[**View Test Results and Evidence →**](backend/docs/testing/TEST-RESULTS.md)

### Automated Testing and CI/CD

Backend automated tests are implemented using **Jest** and **Supertest** and are executed through **GitHub Actions** as part of the CI/CD pipeline.

The workflow automatically runs the configured test suite when code is pushed or a pull request is opened against the specified branches.

## Documentation, Testing & Risk Assessment

All supporting project artifacts are hosted on our Miro board and have been shared directly with the project evaluators:

- **Project Diagrams:** System workflows, UI/UX wireframes, and ER diagrams
- **Software Architecture Diagram:** High-level frontend, backend, and database architecture
- **Test Cases & Results:** Functional test scenarios, execution logs, and verification outcomes
- **Risk Assessment:** Identified project risks, impact analysis, and mitigation strategies

> **Access:** The Miro board has already been shared with the evaluators. You can access it directly via the [Project Miro Board]([Insert Miro Board Link Here]).
