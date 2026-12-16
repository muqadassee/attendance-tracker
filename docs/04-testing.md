# 4. Testing

## 4.1 Strategy

| Level | What | Tool | Where |
|---|---|---|---|
| Unit | The percentage formula, "classes needed", CSV output | Jest | `tests/stats.test.js` |
| API / integration | Every endpoint, against a fresh in-memory database with the sample school | Jest + Supertest | `tests/*.test.js` |
| Security | Login, sessions, roles, course ownership, data privacy, hashed passwords, headers | Jest + Supertest | `tests/auth.test.js`, `tests/authorization.test.js` |
| Manual / end-to-end | Real browser on laptop and phone, each role's full journey | Checklist below | Live site |

Each test file starts from a **new database** (SQLite in memory), so tests never depend on each other or on the live data.

## 4.2 Running the tests

```bash
npm install
npm test                # all tests
npm run test:coverage   # plus a coverage report in coverage/
```

## 4.3 What the automated tests check

| File | Checks |
|---|---|
| `stats.test.js` | Formula with hand-worked values (e.g. P A P A A P L A = 43.8%), no classes yet, Late weight 0 / 0.5 / 1, exactly-on-the-limit is not at risk, classes needed to recover, CSV quoting |
| `auth.test.js` | Login for each role; httpOnly + SameSite cookie; wrong password / wrong role / unknown user refused; missing fields; failed logins logged; passwords stored as bcrypt hashes; `/me`; Bearer tokens; forged token refused; logout; deleted user locked out; change password |
| `authorization.test.js` | Every protected endpoint answers 401 without login; students and lecturers get 403 on admin endpoints; students cannot create courses or mark attendance; a lecturer cannot touch another lecturer's course; `/api/data` scope for admin, lecturer and student (a student never receives classmates' marks); no password or hash in any answer |
| `users.test.js` | Add / edit / delete lecturers and students; default password; keeping the password when editing; unique usernames across roles; username rules; cannot delete a lecturer who still has courses; deleting a student removes their enrolments and attendance; lecturer sees only own students |
| `courses.test.js` | Create course (lecturer, admin); move course; delete course cascades; 404 / 400 ids; enrol new and existing students; duplicate enrolment; staff account cannot be enrolled; remove student; save attendance (201) and replace (200); every student must be marked; only P/L/A; strangers refused; invalid dates (2026-02-30) refused; delete a class; student sees new mark immediately; report numbers; changing the limit changes the report; CSV download |
| `admin.test.js` | Settings read/write and validation; backup → reset → restore round trip; importing a Version 2 browser backup; invalid backup refused without deleting anything; broken JSON; reset and sample; sample keeps the rules; activity log entries; health check; 404 JSON; pages served with security headers; request id header |

## 4.4 Results

Run on 16 December 2026, Node.js v26.15.0, Windows 10:

```
Test Suites: 6 passed, 6 total
Tests:       94 passed, 94 total
Time:        41.6 s
```

Coverage (`npm run test:coverage`):

| | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| **All server code** | **93.4%** | **77.6%** | **91.7%** | **95.0%** |
| routes (auth, users, courses, admin) | 95–100% | 75–94% | 100% | 99–100% |
| services (stats, store, audit, sample) | 96–100% | 63–100% | 100% | 100% |

Not covered by the automated tests: the PostgreSQL connection code in `server/db/index.js` (the tests use SQLite). It is used only when `DATABASE_URL` is set (see the deployment doc); the class demo runs on SQLite, which the tests cover. Also not covered: `server/index.js` is the start-up script.

## 4.5 Manual test checklist

Run on the live site, on a laptop browser and on a phone.

| # | Steps | Expected | Pass? |
|---|---|---|---|
| M1 | Open the site, log in as `lecturer` / `1234` | Lecturer dashboard with 2 courses, Daniyal and Farhan in "Students to Watch" | |
| M2 | Mark Attendance → ICT101 → today → Mark All Present → set S004 Absent → Save | "Attendance saved"; the counter shows 7 present, 1 absent | |
| M3 | Choose the same date again | "Already saved" notice; the saved marks are pre-selected | |
| M4 | Reports → Download CSV | A CSV file opens in Excel with 8 students | |
| M5 | Log out; log in as student `S004` / `1234` | Only Daniyal's own courses, red warning, class history includes today | |
| M6 | As S004, try `GET /api/courses/1/report` in the address bar | 403 error (students can't see reports) | |
| M7 | Log in as `lecturer2`; open Reports | Only MTH101 is listed | |
| M8 | Log in as admin → Manage Users → add student S100 → lecturer adds S100 to WEB201 | S100 appears in the course; S100 can log in with 1234 | |
| M9 | Admin → Settings → limit 90 → Save; open a lecturer report | More students are AT RISK | |
| M10 | Admin → Activity Log | All the actions above are listed with user and time | |
| M11 | Log in with a wrong password 3 times | Error each time; "Failed login" rows in the Activity Log | |
| M12 | Phone: all pages | Menus, tables and forms usable without zooming | |
| M13 | Close the browser, open the site on another device | Same data (it lives on the server now) | |
