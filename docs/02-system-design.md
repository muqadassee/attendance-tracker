# 2. System Design

## 2.1 Architecture

A classic **three-tier** web application: browser pages (presentation), an Express REST API (application logic), and a SQL database (data).

```mermaid
flowchart LR
    subgraph Browser["Browser (laptop or phone)"]
        UI["HTML + CSS + JavaScript pages<br/>public/*.html, *.js"]
    end

    subgraph Server["Node.js server (Render web service)"]
        direction TB
        MW["Middleware<br/>Helmet security headers, request logger,<br/>JSON parser, cookie parser"]
        AUTH["Authentication and authorization<br/>JWT check, role check, course ownership"]
        ROUTES["REST API routes<br/>auth, users, courses, admin"]
        SERVICES["Services<br/>stats (percentages), store (data),<br/>audit (activity log), sample"]
        DBL["Database layer<br/>db/index.js"]
        STATIC["Static file server<br/>(the pages)"]
        MW --> AUTH --> ROUTES --> SERVICES --> DBL
    end

    DB[("SQLite (live demo, local, tests)<br/>or PostgreSQL via DATABASE_URL")]
    LOGS["Render logs<br/>(JSON request lines)"]

    UI -- "fetch() JSON over HTTPS<br/>+ httpOnly login cookie" --> MW
    UI -- "GET pages" --> STATIC
    DBL --> DB
    MW -. "one line per request" .-> LOGS
```

### Folder structure

```
server/
├── index.js            starts the server (reads config, opens DB, seeds, listens)
├── app.js              builds the Express app (middleware, routes, static pages)
├── config.js           settings from environment variables
├── db/
│   ├── index.js        database layer: same API for PostgreSQL and SQLite
│   ├── schema.js       CREATE TABLE statements
│   └── seed.js         first admin account + sample school
├── middleware/
│   ├── auth.js         JWT login cookie, authenticate(), authorize(...roles)
│   ├── errors.js       HttpError, input checks, JSON error answers
│   └── logger.js       structured JSON logs, request id
├── routes/
│   ├── auth.js         /api/auth/*
│   ├── users.js        /api/lecturers, /api/students
│   ├── courses.js      /api/courses/* (students, attendance, reports)
│   └── admin.js        /api/data, /api/settings, /api/admin/*
└── services/
    ├── stats.js        attendance percentage rules, CSV
    ├── store.js        snapshot per user, import/export, settings, passwords
    ├── audit.js        activity log
    └── sample.js       fictional sample school
public/                 the web pages (one .html + one .js per page, common.js, style.css)
tests/                  automated tests (Jest + Supertest)
docs/                   this documentation
```

### Technology choices

| Layer | Choice | Why |
|---|---|---|
| Frontend | HTML, CSS, vanilla JavaScript | Kept from V1/V2; light, works on any device, no build step |
| Backend | Node.js 22+ with Express 5 | Same language as the frontend; Express 5 handles errors in async routes |
| Database | SQLite (demo, local, tests) or PostgreSQL (permanent data) | Real relational database with foreign keys and transactions; SQLite (built into Node) means tests need no database server |
| Passwords | bcrypt (bcryptjs), cost 10 | Slow, salted hashes: the standard for storing passwords |
| Sessions | JSON Web Token in an httpOnly, SameSite=Lax cookie | Stateless; page JavaScript cannot read the cookie (protects against XSS token theft) |
| Security headers | Helmet | Content-Security-Policy, nosniff, frame protection, HSTS |
| Abuse protection | express-rate-limit | Stops password guessing on the login endpoint |
| Tests | Jest + Supertest | Calls the real API against a fresh in-memory database |
| Hosting | Render free web service | Free, no card, deploys from GitHub, HTTPS included |

## 2.2 Database design

```mermaid
erDiagram
    USERS ||--o{ COURSES : "teaches (lecturer)"
    USERS ||--o{ ENROLLMENTS : "is enrolled (student)"
    COURSES ||--o{ ENROLLMENTS : has
    COURSES ||--o{ CLASS_SESSIONS : has
    CLASS_SESSIONS ||--o{ ATTENDANCE : records
    USERS ||--o{ ATTENDANCE : "is marked (student)"

    USERS {
        int id PK
        text username UK "login name, or Student ID like S001"
        text name
        text role "admin | lecturer | student"
        text password_hash "bcrypt"
        text created_at
    }
    COURSES {
        int id PK
        text code
        text name
        int lecturer_id FK
        text created_at
    }
    ENROLLMENTS {
        int course_id PK,FK
        int student_id PK,FK
    }
    CLASS_SESSIONS {
        int id PK
        int course_id FK
        text date "YYYY-MM-DD, unique per course"
    }
    ATTENDANCE {
        int session_id PK,FK
        int student_id PK,FK
        text status "P | L | A"
    }
    SETTINGS {
        text key PK "passMark, lateWeight"
        text value
    }
    AUDIT_LOG {
        int id PK
        text created_at
        text username
        text role
        text action
        text details "JSON"
    }
```

**Design decisions**

- **One `users` table with a `role` column.** All three roles log in the same way; a student's username is their Student ID.
- **Normalised attendance.** One row per student per class (`attendance`), so percentages are counted from facts, never stored twice.
- **Integrity in the database itself.** `CHECK` constraints on `role` and `status`, `UNIQUE (course_id, date)`, primary keys on join tables, and `ON DELETE CASCADE` so deleting a course or a student removes their attendance. A lecturer who still teaches courses cannot be deleted (checked by the API).
- **Transactions** wrap multi-step changes (saving a whole class, restoring a backup, removing a student from a course), so a failure never leaves half-saved data.
- **Indexes** on `courses.lecturer_id`, `class_sessions.course_id`, `attendance.student_id` for the per-user queries.

## 2.3 Authentication and authorization

### Login flow

```mermaid
sequenceDiagram
    actor U as User
    participant P as Login page
    participant A as API /api/auth/login
    participant D as Database

    U->>P: role, username, password
    P->>A: POST JSON
    A->>A: rate limit (20 per 15 min)
    A->>D: SELECT user WHERE username AND role
    A->>A: bcrypt.compare(password, hash)
    alt correct
        A->>D: INSERT audit_log "login"
        A-->>P: 200 {user} + Set-Cookie token=JWT (httpOnly, SameSite=Lax, Secure)
        P->>U: go to the dashboard for the role
    else wrong
        A->>D: INSERT audit_log "login_failed"
        A-->>P: 401 "Wrong username, password or role"
    end
```

Every later request sends the cookie. `authenticate()` checks the token's signature and expiry, then **loads the user from the database**, so a deleted account loses access straight away.

### Who may do what

| Action | Admin | Lecturer | Student |
|---|:-:|:-:|:-:|
| See all courses and users | ✅ | ❌ | ❌ |
| See own courses and their students | ✅ | ✅ | ❌ |
| See own attendance only | n/a | n/a | ✅ |
| Create a course | ✅ (for any lecturer) | ✅ (own) | ❌ |
| Rename or delete a course | ✅ | ✅ own only | ❌ |
| Move a course to another lecturer | ✅ | ❌ | ❌ |
| Add or remove students in a course | ✅ | ✅ own only | ❌ |
| Mark or change attendance | ✅ | ✅ own only | ❌ |
| Reports and CSV | ✅ | ✅ own only | ❌ |
| Manage lecturers and students | ✅ | ❌ | ❌ |
| Change rules, backup, restore, reset, sample | ✅ | ❌ | ❌ |
| Activity log | ✅ | ❌ | ❌ |
| Change own password | ✅ | ✅ | ✅ |

Enforced on the server by `authorize(...roles)` and `courseForEditing()` (ownership). The pages hide buttons a user cannot use, but **the server is the real gatekeeper**. The tests in `tests/authorization.test.js` prove each rule.

### Data scoping

`GET /api/data` returns one "snapshot" built by `buildSnapshot()` with SQL `WHERE` clauses per role:

- **admin**: everything;
- **lecturer**: `courses.lecturer_id = me`, and only students enrolled in those courses;
- **student**: only courses they are enrolled in, and **only their own** enrollment and attendance rows. Classmates' marks never leave the server.

## 2.4 Main flow: marking attendance

```mermaid
sequenceDiagram
    actor L as Lecturer
    participant P as attendance.html
    participant A as API
    participant D as Database

    L->>P: choose course and date, "Mark All Present", change exceptions
    L->>P: Save Attendance
    P->>A: PUT /api/courses/12/sessions/2026-11-02 {records: {S001:"P", ...}}
    A->>A: authenticate, authorize(lecturer), owns course 12?
    A->>A: valid date? every enrolled student marked P/L/A? nobody extra?
    A->>D: BEGIN
    A->>D: find or create class_sessions row
    A->>D: DELETE old marks, INSERT new marks
    A->>D: COMMIT
    A->>D: INSERT audit_log "attendance_saved"
    A-->>P: 201 Created (or 200 if the date was changed)
    P->>A: GET /api/data
    A-->>P: fresh data
    P->>L: "Attendance saved"
```

## 2.5 The attendance rule

```
percentage = (Present + LateWeight × Late) ÷ classes marked × 100     (one decimal place)
AT RISK    = percentage < passMark
```

`LateWeight` is 0, 0.5 (default) or 1; `passMark` is 1 to 100 (default 75). Both are admin settings stored in the `settings` table. The same formula is in `server/services/stats.js` (reports, CSV) and `public/common.js` (drawing the pages); both are covered by tests with hand-checked values.

## 2.6 Logging and tracing

- **Request log:** every request prints one JSON line (`time, level, method, path, status, ms, user, id`) to the server output, which Render shows under *Logs*. Each response carries the same id in the `X-Request-Id` header, so a problem a user sees can be matched to its log line.
- **Activity log (audit trail):** logins, failed logins and every change are stored in `audit_log` with who, when and what. The admin sees them on the *Activity Log* page (`GET /api/admin/logs`).
- **Errors:** unexpected errors are logged with their stack trace; the user gets a friendly message without internal details.
- **Health check:** `GET /api/health` runs a database query; Render uses it to restart the service if it stops answering.

## 2.7 Security summary

| Threat | Protection |
|---|---|
| Stolen database | Passwords are bcrypt hashes |
| Password guessing | Login rate limit; same response time for unknown users; failed logins logged |
| Token theft by script (XSS) | Token in an httpOnly cookie; all user text is escaped before it is shown; Content-Security-Policy only allows scripts from this server |
| Cross-site request forgery | SameSite=Lax cookie; the API only accepts JSON bodies |
| Seeing or changing other people's data | Server-side role, ownership and data-scope checks on every request |
| SQL injection | Every query uses parameters (`?`), never string building with user input |
| Bad input | Every field is validated; clear 400 errors |
| Secrets in the code | `JWT_SECRET`, `ADMIN_PASSWORD` and `DATABASE_URL` come from environment variables; the server refuses to start in production without `JWT_SECRET` |
