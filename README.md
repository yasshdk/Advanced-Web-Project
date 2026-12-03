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

Once the terminal logs indicate that the services have booted up successfully:

- 🖥️ **Frontend (React/Vite):** Open your browser and go to [http://localhost:3000](http://localhost:3000)
- ⚙️ **Backend API (Node/Express):** You can test the backend at [http://localhost:5000](http://localhost:5000)
- ** DB graphical interface ** You can test the db interface at [http://localhost:8080] (http://localhost:8080)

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

Make sure the env file file contain these variables :

```
TMDB_KEY=your-tmdb-key
VITE_API_URL=http://localhost:5000
STRIPE_KEY=your-stripe-key
CLIENT_URL=http://localhost:3000
```

Backend API documentation swaggers
http://localhost:5000/api-docs/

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
