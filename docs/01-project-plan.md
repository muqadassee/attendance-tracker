# 1. Project Plan: Student Attendance Tracker

*A smarter way to track class attendance.*

| | |
|---|---|
| **Project** | Student Attendance Tracker (Version 3, full-stack) |
| **Type** | Web application (not AI-based) |
| **Repository** | https://github.com/muqadassee/attendance-tracker |
| **Approved proposal** | [`Attendance_Tracker_Approval_Presentation.pptx`](Attendance_Tracker_Approval_Presentation.pptx) |

---

## 1.1 Problem statement

Lecturers take attendance on paper or in spreadsheets. Percentages are worked out by hand, mistakes are common, and students often find out too late that they are below the attendance limit (75%). Nobody gets an early warning.

## 1.2 Goal

Build a web system where:

1. **lecturers** mark attendance quickly (Present / Late / Absent),
2. **the system** works out every student's percentage automatically and flags anyone below the limit as **AT RISK**,
3. **students** log in to see their own record and an early warning,
4. **an admin** manages users, courses and the rules for the whole school.

## 1.3 Stakeholders and users

| Stakeholder | Needs |
|---|---|
| Lecturer | Mark a class of 40 in under 3 minutes, see who is at risk, export reports |
| Student | See own attendance and how many classes are needed to get back on track |
| Admin | Manage lecturers, students and courses; set the at-risk limit; back up data; see who changed what |
| Institution | Correct, private, always-available records |

## 1.4 Scope

**In scope (delivered)**

- Role-based login (admin, lecturer, student) with hashed passwords
- Course and student management, enrolment
- Attendance marking with "Mark All Present", editing a past date, deleting a class
- Automatic percentages, at-risk flag, configurable limit and Late weight
- Reports: table with search/sort/filter, bar chart, daily summary, CSV export, print
- Student dashboard with warning and class history
- Admin: dashboards, manage users, move courses, settings, backup/restore, sample data, activity log
- REST API, SQL database, automated tests, documentation, live deployment

**Out of scope (future work)**: email alerts, importing class lists from a university system, mobile app, timetable, trend charts over time, single sign-on.

## 1.5 Requirements

### Functional requirements

| ID | Requirement | Priority | Done in |
|---|---|---|---|
| FR1 | Users log in with a role, username and password | Must | `POST /api/auth/login`, `index.html` |
| FR2 | Each role only sees and changes its own data | Must | `middleware/auth.js`, `services/store.js` |
| FR3 | Lecturers create courses and add students | Must | `/api/courses`, `courses.html` |
| FR4 | Lecturers mark P / L / A for a date; every student must be marked | Must | `PUT /api/courses/:id/sessions/:date`, `attendance.html` |
| FR5 | Percentage = (Present + LateWeight × Late) ÷ classes × 100 | Must | `services/stats.js` |
| FR6 | Students below the limit are flagged AT RISK | Must | reports, dashboards, student page |
| FR7 | Reports with CSV export | Must | `GET /api/courses/:id/report(.csv)`, `report.html` |
| FR8 | Students see only their own attendance | Must | `GET /api/data` (student scope), `student.html` |
| FR9 | Admin manages lecturers, students and courses | Should | `/api/lecturers`, `/api/students`, `users.html` |
| FR10 | Admin changes the limit and Late weight | Should | `PUT /api/settings`, `settings.html` |
| FR11 | Backup and restore | Should | `/api/admin/backup`, `/api/admin/restore` |
| FR12 | Activity log of logins and changes | Should | `audit_log` table, `logs.html` |
| FR13 | Users change their own password | Could | `PUT /api/auth/password` |

### Non-functional requirements

| ID | Requirement | How it is met |
|---|---|---|
| NFR1 Security | No plain-text passwords; server-side access checks | bcrypt hashes, JWT in httpOnly cookie, role and ownership checks on every request, Helmet headers, login rate limit |
| NFR2 Privacy | Students never receive classmates' data | The server filters data per user (tested) |
| NFR3 Reliability | Data is shared between devices and protected by constraints | SQL database on the server (SQLite for the demo, PostgreSQL for permanent data); backups |
| NFR4 Performance | Saving attendance < 2 s; marking 40 students < 3 min | One request per class; "Mark All Present" |
| NFR5 Usability | Works on laptop and phone | Responsive CSS, labelled forms, keyboard navigation |
| NFR6 Maintainability | Clear structure, tests | Layered server (routes / services / db), automated test suite |
| NFR7 Observability | Problems can be traced | JSON request logs with request id, audit log, `/api/health` |

## 1.6 Method

An **iterative** approach in three versions, each one working and demonstrable:

| Version | What it added |
|---|---|
| V1 | Lecturer and student pages, attendance marking, percentages, browser storage |
| V2 | Admin role, dashboards, manage users, settings, reports with chart and daily summary |
| V3 (this) | Node.js + Express backend, SQL database, REST API, secure authentication and authorization, activity log, automated tests, documentation, deployment |

## 1.7 Timeline

> **TODO (owner):** the dates below are placeholders. Change them to your real semester dates before submitting.

```mermaid
gantt
    title Attendance Tracker timeline
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    section Planning
    Proposal and approval          :done, p1, 2026-09-01, 10d
    Requirements and plan          :done, p2, after p1, 5d
    section Design
    UI layout (V1/V2)              :done, d1, 2026-09-14, 7d
    Database and API design (V3)   :done, d2, 2026-11-20, 5d
    section Development
    V1 browser version             :done, v1, 2026-09-21, 14d
    V2 admin and reports           :done, v2, 2026-10-05, 21d
    V3 backend, database, auth     :done, v3, 2026-11-25, 14d
    section Testing
    Automated API tests            :done, t1, 2026-12-08, 5d
    Manual testing on devices      :t2, 2026-12-13, 4d
    section Deployment
    Deploy to Render               :dep, 2026-12-16, 2d
    Final demo                     :milestone, 2026-12-20, 0d
```

## 1.8 Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Data loss | Low | High | Server database, backup/restore, transactions for multi-step changes |
| Unauthorised access to records | Medium | High | Hashed passwords, httpOnly cookies, server-side role and ownership checks, rate-limited login, tests for every rule |
| Password guessing | Medium | Medium | 20 attempts per 15 minutes per address; failed logins logged |
| Free hosting sleeps or database expires | Medium | Medium | Health check, automatic sample data on an empty database, documented steps to move to another PostgreSQL host |
| Wrong percentage maths | Low | High | One shared formula, unit tests with hand-checked values |
| Running out of time | Medium | Medium | Iterative versions: each version is already usable |

## 1.9 Success criteria

- All "Must" requirements work in the live demo.
- All automated tests pass.
- A student cannot see another student's data, and a lecturer cannot change another lecturer's course (proved by tests).
- The app is on GitHub and running on a public URL.

## 1.10 How this maps to the marking scheme

| Criterion | Weight | Evidence |
|---|---|---|
| Project planning | 20% | This document, the approved proposal (PPT) |
| System design | 10% | [02-system-design.md](02-system-design.md), [03-api-reference.md](03-api-reference.md) |
| Development and implementation | 50% | `server/` (backend, database, API, auth), `public/` (frontend), [04-testing.md](04-testing.md) |
| Deployment | 20% | [05-deployment.md](05-deployment.md), `render.yaml`, the live URL in the README |
