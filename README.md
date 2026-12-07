# Advanced web project setup

A full-stack, containerized web application featuring a React frontend, Node.js/Express backend, and PostgreSQL database, managed seamlessly with Docker Compose for team collaboration.

---

## Part 1: Installing Docker Desktop on Windows 11 (From Scratch)

Before running the project, your computer needs Docker and its Linux backend set up.

### Step 1: Enable WSL 2 (Windows Subsystem for Linux)

Docker Desktop on Windows requires WSL 2 to run containers smoothly.

- Right-click the Windows Start button and select **Terminal (Admin)** or **PowerShell (Admin)**.
- Run the following command in your terminal:

```bash
wsl --install
```

- **Restart your computer** if prompted so Windows can finish setting up WSL.

### Step 2: Download and Install Docker Desktop

- Go to the official download page: [Official Docker Desktop Download Page](https://docs.docker.com/desktop/setup/install/windows-install/)
- Download the installer and run the `.exe` file.
- Make sure **"Use WSL 2 instead of Hyper-V"** is checked during installation.
- Finish the installation and launch **Docker Desktop** from your Start menu. Wait until the status icon in your taskbar turns **green**.

- **Helpful Video Walkthroughs:**
  - [Docker Desktop for Windows 11: Complete Installation Guide](https://www.youtube.com/watch?v=F-GFS6yRysU)
  - [How to Install Docker on Windows 11 for Beginners](https://www.youtube.com/watch?v=ctgqMd4MToQ)

---

## Part 2: Pulling and Running the Project from GitHub

Once Docker Desktop is running, you can pull your project repository and spin up the full stack.

### Step 1: Clone the Repository

Open your terminal (PowerShell or Git Bash) and run the following commands:

```bash
# 1. Clone your repository (replace with your actual GitHub link)
git clone https://github.com/yasshdk/Advanced-Web-Project

# 2. Move into the project folder
cd your-repo-name

# 3. Switch to your team's initial branch
git checkout chore/initial-setup
```

### Step 2: Start the Stack with Docker Compose

Because everything is containerized, you **do not** need to manually install Node.js, npm, or PostgreSQL on your host machine. Docker builds everything inside isolated environments.

Run this command in your project root folder:

```bash
docker compose up --build
```

_Note: The very first build might take a minute or two as it downloads the base Node and Postgres images._

---

## Part 3: Accessing the Application

Once the terminal logs indicate that the services have booted up successfully, open these addresses in your browser:

| Service                             | URL                                                              | What it is for                                                                                              |
| ----------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 🖥️ **Frontend (React/Vite)**        | [http://localhost:3000](http://localhost:3000)                   | The cinema web app for customers, cashiers and admins                                                       |
| ⚙️ **Backend API (Node/Express)**   | [http://localhost:5000](http://localhost:5000)                   | The API. The root page shows a "Hello World" message and the database connection status                     |
| 📖 **API documentation (Swagger)**  | [http://localhost:5000/api-docs](http://localhost:5000/api-docs) | Interactive documentation of every endpoint, where you can also try requests                                |
| 🗄️ **Database interface (Adminer)** | [http://localhost:8080](http://localhost:8080)                   | Browse and edit the PostgreSQL tables in the browser                                                        |
| ✉️ **Mailpit**                      | [http://localhost:8025](http://localhost:8025)                   | Catches all emails sent in development mode (for example booking confirmations), so no real emails are sent |

### Quick checks

- **Backend is running:** open `http://localhost:5000`. You should see a message saying the database connected successfully.
- **Emails work:** make a booking in the frontend, then open Mailpit. The confirmation email should appear in the inbox there.
- **Data is saved:** open the database interface and look at the `bookings` and `payments` tables after a test booking.

### If something does not open

- Wait a few seconds and refresh. The database and backend can take longer to start than the frontend.
- Check that nothing else on your computer is using ports 3000, 5000, 8080 or 8025.
- Look at the terminal logs for error messages.

---

## Part 4: Stopping the Project

When you are done coding for the day, go to your active terminal window and press **`Ctrl + C`** to stop the logs.

To completely turn off and clean up the containers, run:

```bash
docker-compose down
```

To completely turn off and clean up the containers and delete the volumes, run:

```bash
docker-compose down -v
```

_(Your database data is safely persisted in a Docker volume, meaning your records won't be lost when shutting down.)_

Place .env file in the root of the project under docker-compose.yml

## Environment variables

Create a file named `.env` in the project root (next to `docker-compose.yml`) and fill in these variables. Never commit this file to GitHub.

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

# Google Sheets (email monitoring)
GOOGLE_SHEET_ID=
GOOGLE_APPLICATION_CREDENTIALS=/app/google-service-account.json
```

### What each variable is for

| Variable                         | Used for                                                                             | Where to get it                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `TMDB_KEY`                       | Fetching movie data, posters and trailers                                            | API key from your account settings on [themoviedb.org](https://www.themoviedb.org)                                                         |
| `VITE_API_URL`                   | Address the React app uses to call the backend                                       | Keep `http://localhost:5000` for local development                                                                                         |
| `CLIENT_URL`                     | Address of the frontend, for example where Stripe sends customers back after payment | Keep `http://localhost:3000` for local development                                                                                         |
| `STRIPE_KEY`                     | Creating Stripe Checkout sessions                                                    | Secret test key (starts with `sk_test_`) from the Stripe dashboard                                                                         |
| `STRIPE_WEBHOOK_SECRET`          | Verifying that webhook calls really come from Stripe                                 | Starts with `whsec_`. Run `stripe listen --forward-to localhost:5000/api/stripe/webhook` with the Stripe CLI and copy the secret it prints |
| `SESSION_SECRET`                 | Signing login session cookies. The backend refuses to start without it               | Any long random string, for example from `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`                        |
| `NODE_ENV`                       | `development` locally, `production` when deployed                                    | Keep `development` here                                                                                                                    |
| `BREVO_HOST`, `BREVO_PORT`       | Brevo SMTP server for sending emails                                                 | Keep the values shown                                                                                                                      |
| `BREVO_USER`, `BREVO_PASS`       | SMTP login                                                                           | In your Brevo account, under SMTP & API                                                                                                    |
| `BREVO_SENDER_EMAIL`             | The "from" address of emails                                                         | A sender address you have verified in Brevo                                                                                                |
| `TURNSTILE_SECRET_KEY`           | Backend check of the CAPTCHA on registration                                         | Cloudflare Turnstile dashboard (secret key)                                                                                                |
| `VITE_TURNSTILE_SITE_KEY`        | Shows the CAPTCHA widget in the frontend                                             | Cloudflare Turnstile dashboard (site key)                                                                                                  |
| `GOOGLE_SHEET_ID`                | The Google Sheet used for email monitoring in the admin panel                        | The part of the sheet's URL between `/d/` and `/edit`                                                                                      |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to the Google service account key file, inside the container                    | Keep the value shown, and put the key file in the backend folder as `google-service-account.json`                                          |

### Good to know

- Variables starting with `VITE_` are built into the frontend and visible to anyone using the site, so never put secrets in them.
- Share the Google Sheet with the service account's email address, otherwise the email monitoring page cannot read it.
- Add `.env` and `google-service-account.json` to `.gitignore`.
- Commit a `.env.example` file with the same names and empty values, so new developers know what to fill in.

```



## API documentation

- [API reference](backend/docs/API.md)
- [Interactive Swagger docs](http://localhost:5000/api-docs)



email mocking
http://localhost:8025/

TODO update the readme!!

get stripe webhook key : docker compose logs --tail 50 stripe-cli

https://dash.cloudflare.com/login?utm_source=chatgpt.com explaination https://dash.cloudflare.com/1de75ad39bc917fdefebd4c518c5f739/turnstile?utm_source=chatgpt.com

Todo postgres functions SELECT
routine_schema,
routine_name,
routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
ORDER BY routine_name;

Trigger
SELECT
trigger_name,
event_object_table,
action_timing,
event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public';

Read a function definition
SELECT pg_get_functiondef(
'public.set_showtime_end_time()'::regprocedure
);

[API documentation](/backend/docs/API.md)
```
