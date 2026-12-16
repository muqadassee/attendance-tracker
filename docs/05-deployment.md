# 5. Deployment

The app is deployed on **[Render](https://render.com)** as one free *web service*. Render builds it straight from the GitHub repository and gives it a free HTTPS address. No payment card is needed.

```mermaid
flowchart LR
    Dev["Developer"] -- "git push" --> GH["GitHub<br/>muqadassee/attendance-tracker"]
    GH -- "auto-deploy on every commit" --> WS["Render web service (free)<br/>npm install, npm start"]
    WS --- DB[("SQLite database file<br/>(or PostgreSQL via DATABASE_URL)")]
    Users["Lecturers, students, admin"] -- "HTTPS" --> WS
    WS -. "health check /api/health" .- Render["Render platform<br/>logs, restarts"]
```

## 5.1 Which database the live site uses

The server supports two databases through the same code (`server/db/index.js`):

| Mode | When | Data kept? | Cost |
|---|---|---|---|
| **Demo mode: SQLite** (used for the class demo) | `DATABASE_URL` is **not** set | Until the service restarts or wakes from sleep, then it **resets to the sample school** (Render's free disk is temporary) | Free, no card |
| **Permanent: PostgreSQL** | `DATABASE_URL` is set | Permanently | Free on Neon or Supabase; Render's own database needs a card |

Demo mode is ideal for presenting: the site always starts with the same sample school, and every change made during the demo (marking attendance, adding students, ...) is stored in the real SQL database and works exactly like in production.

## 5.2 Deploying (demo mode)

1. Sign in to https://dashboard.render.com with GitHub.
2. **New → Web Service**, choose the `attendance-tracker` repository.
3. Settings:
   - Language / Runtime: **Node**
   - Branch: `main`
   - Build Command: `npm install --omit=dev`
   - Start Command: `npm start`
   - Instance Type: **Free**
4. **Environment Variables:**

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_SECRET` | click **Generate** (a long random value) |
| `ADMIN_PASSWORD` | the admin password for the live site (not `admin@1`) |

5. **Advanced → Health Check Path:** `/api/health`
6. **Deploy Web Service.** When the status is **Live**, open the address shown (`https://attendance-tracker-xxxx.onrender.com`).
7. Check `https://<address>/api/health`. It should answer `{"status":"ok","database":"sqlite",...}`.
8. Log in as `lecturer` / `1234` to see the sample school.

(Alternatively, **New → Blueprint** with [`render.yaml`](../render.yaml) creates the same service. If Render asks for a card there, use the steps above instead.)

## 5.3 Switching to permanent data (optional)

1. Create a free PostgreSQL database, for example at https://neon.tech (sign in with GitHub, create a project, copy the connection string).
2. In Render → the service → **Environment**, add `DATABASE_URL` = that connection string, then save. Render redeploys.
3. `/api/health` now answers `"database":"postgres"`. The tables and sample school are created automatically on first start.

## 5.4 What happens on start

1. `server/index.js` reads the settings and opens the database (SQLite file, or PostgreSQL with SSL).
2. The tables are created if they don't exist (`server/db/schema.js`).
3. If there is no admin yet, one is created from `ADMIN_USERNAME` (default `admin`) / `ADMIN_PASSWORD`.
4. If there are no lecturers and `SEED_SAMPLE` isn't `false`, the sample school is loaded.
5. The server listens on the port Render gives it (`PORT`).

## 5.5 Updating the live site

Every new commit on the `main` branch is deployed automatically:

```bash
git add .
git commit -m "Describe the change"
git push
```

## 5.6 Monitoring

- **Logs:** Render dashboard → the service → **Logs**. Every request is one JSON line, for example:
  `{"time":"...","level":"info","msg":"request","method":"PUT","path":"/api/courses/1/sessions/2026-12-16","status":201,"ms":18.4,"user":"lecturer","id":"..."}`
- **Activity log:** log in as admin → Activity Log.
- **Health:** `/api/health`. Render restarts the service if it stops answering.

## 5.7 Before the class demo

- A free service **sleeps after about 15 minutes without visitors**. The first visit then takes about a minute. **Open the site 2–3 minutes before you present.**
- Waking up starts a fresh copy, so the data is back to the sample school. That's handy: every demo starts clean.
- Have the logins ready: `lecturer` / `1234`, `S004` / `1234` (an at-risk student), `admin` / your `ADMIN_PASSWORD`.

## 5.8 Live demo from your own computer (used for the class demonstration)

`start-demo.ps1` runs the server in production mode on port 4000, with its own SQLite file and a random admin password (both in `demo-data/`, which is not uploaded to GitHub). It then opens a free public tunnel through **localhost.run** (Windows' built-in SSH, no account needed):

```powershell
powershell -ExecutionPolicy Bypass -File .\start-demo.ps1
```

- The window prints the admin password and the public address `https://xxxxxxxx.lhr.life`. Anyone on the internet can open that address, with HTTPS included.
- Keep the window open and the computer awake during the demo. Press Ctrl+C to stop.
- The address changes each run, so start it before class and share the new link.
- Use `-Tunnel cloudflare` to use a Cloudflare quick tunnel instead (needs `cloudflared`).

## 5.9 Running it on your own computer

Needs **Node.js 22.13 or newer** (https://nodejs.org, LTS version).

```bash
npm install
npm start            # http://localhost:3000, data in data/attendance.db (SQLite, kept between runs)
```
