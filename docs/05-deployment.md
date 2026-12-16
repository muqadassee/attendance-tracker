# 5. Deployment

The app is deployed on **[Render](https://render.com)**: one *web service* (the Node.js server) and one *PostgreSQL* database. Render builds straight from the GitHub repository and gives the site a free HTTPS address.

```mermaid
flowchart LR
    Dev["Developer"] -- "upload / git push" --> GH["GitHub<br/>muqadassee/attendance-tracker"]
    GH -- "auto-deploy on every commit" --> WS["Render web service<br/>npm install, npm start"]
    WS -- "DATABASE_URL" --> PG[("Render PostgreSQL")]
    Users["Lecturers, students, admin"] -- "HTTPS" --> WS
    WS -. "health check /api/health" .- Render["Render platform<br/>logs, restarts"]
```

## 5.1 One-time setup with the Blueprint (recommended)

The file [`render.yaml`](../render.yaml) describes everything.

1. Sign in to https://dashboard.render.com with the GitHub account that owns the repository.
2. **New → Blueprint**, choose the `attendance-tracker` repository, and click **Apply**.
3. When asked, type an **`ADMIN_PASSWORD`**. This becomes the admin login. Don't use `admin@1` on the live site.
4. Wait for the build to finish (a few minutes). The site address looks like `https://attendance-tracker-xxxx.onrender.com`.
5. Open `https://<address>/api/health`. It should answer `{"status":"ok","database":"postgres",...}`.
6. Log in as `lecturer` / `1234` to check the sample school is there.

## 5.2 Manual setup (if you don't use the Blueprint)

1. **New → PostgreSQL**, free plan. Copy its **Internal Database URL**.
2. **New → Web Service**, connect the repository, then set:
   - Runtime: **Node**
   - Build command: `npm install --omit=dev`
   - Start command: `npm start`
   - Health check path: `/api/health`
3. Environment variables:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | the Internal Database URL |
| `JWT_SECRET` | a long random string (Render's "Generate" button) |
| `ADMIN_PASSWORD` | your admin password |
| `SEED_SAMPLE` | `true` to start with the sample school, `false` to start empty |

## 5.3 What happens on start

1. `server/index.js` reads the settings and connects to PostgreSQL (with SSL).
2. The tables are created if they don't exist (`server/db/schema.js`).
3. If there is no admin yet, one is created from `ADMIN_USERNAME` / `ADMIN_PASSWORD`.
4. If there are no lecturers and `SEED_SAMPLE` isn't `false`, the sample school is loaded.
5. The server listens on the port Render gives it (`PORT`).

## 5.4 Updating the live site

Every new commit on the `main` branch is deployed automatically. With the GitHub website, upload changed files and commit them. With Git:

```bash
git add .
git commit -m "Describe the change"
git push
```

## 5.5 Monitoring

- **Logs:** Render dashboard → the service → **Logs**. Every request is one JSON line, for example:
  `{"time":"...","level":"info","msg":"request","method":"PUT","path":"/api/courses/1/sessions/2026-12-16","status":201,"ms":18.4,"user":"lecturer","id":"..."}`
- **Activity log:** log in as admin → Activity Log.
- **Health:** `/api/health`. Render restarts the service if it stops answering.

## 5.6 Free-plan limits (know them before the demo)

- A free web service **sleeps after about 15 minutes without visitors**. The first visit after that takes about a minute to wake it. **Open the site a couple of minutes before you present.**
- A free Render PostgreSQL database **expires after 30 days**. To keep the site longer, download a backup (Admin → Settings), then create a new database or use another free PostgreSQL host such as Neon or Supabase, change `DATABASE_URL`, and restore the backup.

## 5.7 Running it on your own computer

Needs **Node.js 22.13 or newer** (https://nodejs.org, LTS version).

```bash
npm install
npm start            # http://localhost:3000, data in data/attendance.db (SQLite)
```

To use PostgreSQL locally, set `DATABASE_URL` (see `.env.example`) and run `npm run dev`.
