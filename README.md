# Student Attendance Tracker (Version 3)

A full-stack web app where lecturers mark attendance, the system works out each student's attendance percentage automatically, and anyone below **75%** is flagged **AT RISK** in red. Students log in to see their own record, and an admin manages the whole system.

**Live demo:** run `powershell -ExecutionPolicy Bypass -File .\start-demo.ps1`. It starts the server in production mode and publishes it on a free public HTTPS address (`https://….lhr.life`) that anyone can open from a phone or laptop. The address changes on each run. **Health check:** `<live URL>/api/health`. For an always-on host, see [docs/05-deployment.md](docs/05-deployment.md) (Render).

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript (responsive, works on phones) |
| Backend | Node.js 22+, Express 5, REST API (JSON) |
| Database | SQL: SQLite (live class demo, local and tests) or PostgreSQL (set `DATABASE_URL`) |
| Authentication | bcrypt password hashes, JWT in an httpOnly cookie, rate-limited login |
| Authorization | Role-based (admin / lecturer / student) + course ownership, checked on the server |
| Logging | JSON request logs with request ids, activity (audit) log in the database |
| Testing | Jest + Supertest (unit and API tests) |
| Deployment | Render free web service, auto-deployed from this GitHub repository |

Built from the approved proposal *"Student Attendance Tracker System: A Smarter Way to Track Class Attendance"* ([PPT](docs/Attendance_Tracker_Approval_Presentation.pptx)).

---

## Documentation

| Document | Contents |
|---|---|
| [1. Project plan](docs/01-project-plan.md) | Problem, goals, scope, requirements, timeline, risks, success criteria |
| [2. System design](docs/02-system-design.md) | Architecture diagram, database (ER) diagram, auth flow, permissions, security |
| [3. API reference](docs/03-api-reference.md) | Every endpoint with examples |
| [4. Testing](docs/04-testing.md) | Test strategy, what is tested, results, manual checklist |
| [5. Deployment](docs/05-deployment.md) | Deploying to Render, environment variables, monitoring |

---

## Features

**Lecturer**
- Dashboard: own courses, number of students and classes, average attendance, *Students to Watch* list
- Courses & Students: add courses; add students by ID (new accounts are created automatically)
- Mark Attendance: Present / Late / Absent, **Mark All Present**, live counter, edit any past date
- Reports: table with search, sort and "at-risk only" filter; bar chart with the limit line; daily summary with absent list; **CSV export**; print

**Student**
- Own attendance per course with a progress bar, counts and class history
- A warning saying how many classes in a row will bring them back above the limit
- Change password. **Only their own data ever reaches their browser.**

**Admin**
- System dashboard; Manage Users (lecturers, students, move courses between lecturers)
- Settings: at-risk limit, how much a Late counts, backup / restore, sample school, reset
- **Activity Log**: every login, failed login and change, with who and when

### What changed in Version 3

Versions 1 and 2 ran only in the browser (`localStorage`), with plain-text passwords and checks that could be bypassed. Version 3 adds:

- a **Node.js + Express backend** and a **REST API** (`/api/...`),
- a real **SQL database** with foreign keys, constraints and transactions,
- **secure authentication** (bcrypt, httpOnly JWT cookie, rate limiting) and **server-side authorization**,
- data shared across devices, an **activity log**, structured logs, a health check,
- **automated tests**, full **documentation**, and **deployment** to a live server.

The pages look and work the same as Version 2.

---

## Project structure

```
attendance-tracker/
├── server/                 backend (see docs/02-system-design.md)
│   ├── index.js            starts the server
│   ├── app.js              Express app: middleware, API routes, static pages
│   ├── config.js           environment variables
│   ├── db/                 database layer, schema, first-start seed
│   ├── middleware/         auth (JWT, roles), errors, logger
│   ├── routes/             auth, users, courses, admin
│   └── services/           stats (percentages), store (data), audit, sample
├── public/                 frontend pages (HTML + JS per page, common.js, style.css)
├── tests/                  automated tests
├── docs/                   project documentation and the approved PPT
├── package.json
├── render.yaml             Render deployment blueprint
└── .env.example            environment variables
```

---

## Running it locally

Needs **Node.js 22.13 or newer** (https://nodejs.org, LTS version).

```bash
npm install
npm start
```

Open http://localhost:3000. The data is stored in `data/attendance.db` (SQLite). To use PostgreSQL, set `DATABASE_URL` (see [.env.example](.env.example)).

```bash
npm test               # run the automated tests
npm run test:coverage  # tests + coverage report
npm run dev            # restart automatically when files change (reads .env if present)
```

## Demo accounts

On first start the database is filled with a fictional sample school (2 lecturers, 8 students, 3 courses, 8 classes each). All sample passwords are **1234**.

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin@1` locally; on the live site, the `ADMIN_PASSWORD` set on Render |
| Lecturer | `lecturer` (ICT101, WEB201) or `lecturer2` (MTH101) | `1234` |
| Student | `S001` to `S008`. Daniyal (`S004`) and Farhan (`S006`) are below 75% | `1234` |

---

## How the percentage is calculated

```
percentage = (Present + LateWeight × Late) ÷ classes marked × 100
AT RISK    = percentage < at-risk limit (default 75%)
```

`LateWeight` is **0.5** by default (a Late counts as half a present). The admin can change both values in Settings.

---

## Security at a glance

- Passwords are stored as **bcrypt hashes**, never as text, and never sent back by the API.
- The login token is in an **httpOnly, SameSite** cookie (HTTPS-only on the live site).
- **Every request is checked on the server**: role, course ownership, and what data the user may see.
- Login is **rate-limited** (20 tries per 15 minutes); failed logins are logged.
- **Helmet** security headers, including a Content-Security-Policy.
- All SQL uses **parameters**; all user text is **escaped** before it is shown.
- Secrets (`JWT_SECRET`, `ADMIN_PASSWORD`, `DATABASE_URL`) come from environment variables.

---

## Future improvements

- Email alerts to students when they drop below the limit
- Importing class lists from the university system
- Installable mobile app (PWA)
- Attendance trend charts over time, filter reports by date range
- Timetable / schedule for lecturers
- Full WCAG 2.1 AA accessibility audit

## Troubleshooting

- **"Wrong username, password or role"**: check the role drop-down. Student IDs look like `S001`.
- **The live site takes a minute to open**: the free server sleeps when nobody uses it. Wait, and it wakes up.
- **"Cannot reach the server"**: check your internet connection; the pages need the server now.
- **A lecturer sees no courses**: each lecturer only sees their own courses. The admin can move courses in Manage Users → Courses.
