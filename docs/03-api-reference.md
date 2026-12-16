# 3. REST API Reference

Base URL: `https://<your-app>.onrender.com` (or `http://localhost:3000` locally).
All bodies are JSON. Errors always look like `{ "error": "A readable message." }`.

**Authentication:** log in with `POST /api/auth/login`; the answer sets an httpOnly cookie named `token`. Send it back on every request (browsers do this automatically). API tools may instead send `Authorization: Bearer <token>`.

| Status | Meaning |
|---|---|
| 200 / 201 | OK / created |
| 400 | Invalid input (the message says what) |
| 401 | Not logged in, or session expired |
| 403 | Logged in, but not allowed (wrong role or not your course) |
| 404 | Not found |
| 409 | Conflict (duplicate username, lecturer still has courses, ...) |
| 429 | Too many login attempts |

## Endpoint summary

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/api/health` | anyone | Server and database status |
| POST | `/api/auth/login` | anyone | Log in |
| POST | `/api/auth/logout` | anyone | Log out |
| GET | `/api/auth/me` | logged in | The current user |
| PUT | `/api/auth/password` | logged in | Change own password |
| GET | `/api/data` | logged in | Everything you may see, in one answer |
| GET | `/api/settings` | logged in | At-risk limit and Late weight |
| PUT | `/api/settings` | admin | Change the rules |
| GET | `/api/lecturers` | admin | List lecturers |
| POST | `/api/lecturers` | admin | Add a lecturer |
| PUT | `/api/lecturers/:username` | admin | Edit a lecturer |
| DELETE | `/api/lecturers/:username` | admin | Delete a lecturer (no courses left) |
| GET | `/api/students` | admin, lecturer | List students (lecturer: own courses only) |
| POST | `/api/students` | admin | Add a student |
| PUT | `/api/students/:id` | admin | Edit a student |
| DELETE | `/api/students/:id` | admin | Delete a student and their attendance |
| GET | `/api/courses` | logged in | Courses you may see |
| POST | `/api/courses` | admin, lecturer | Create a course |
| PATCH | `/api/courses/:id` | admin, owner | Rename; admin can also move it to another lecturer |
| DELETE | `/api/courses/:id` | admin, owner | Delete a course |
| POST | `/api/courses/:id/students` | admin, owner | Add a student to the course (creates the account if new) |
| DELETE | `/api/courses/:id/students/:studentId` | admin, owner | Remove a student from the course |
| PUT | `/api/courses/:id/sessions/:date` | admin, owner | Save or replace the attendance for one date |
| DELETE | `/api/courses/:id/sessions/:date` | admin, owner | Delete a class |
| GET | `/api/courses/:id/report` | admin, owner | Report with percentages |
| GET | `/api/courses/:id/report.csv` | admin, owner | Report as a CSV file |
| GET | `/api/admin/backup` | admin | Download all data |
| POST | `/api/admin/restore` | admin | Replace all data with a backup |
| POST | `/api/admin/sample` | admin | Load the sample school |
| POST | `/api/admin/reset` | admin | Delete everything except admin accounts |
| GET | `/api/admin/logs?limit=100` | admin | Activity log (newest first, max 500) |

*owner* = the lecturer who teaches the course.

---

## Authentication

### `POST /api/auth/login`

```json
{ "role": "lecturer", "username": "lecturer", "password": "1234" }
```

`role` is `admin`, `lecturer` or `student`. For students, `username` is the Student ID (not case sensitive).

**200**
```json
{ "user": { "id": 2, "username": "lecturer", "name": "Dr. Sana Iqbal", "role": "lecturer" } }
```
plus `Set-Cookie: token=...; HttpOnly; SameSite=Lax` (and `Secure` on the live server).
**401** wrong details · **400** missing fields · **429** more than 20 tries in 15 minutes.

### `GET /api/auth/me`
**200** `{ "user": { "id": 2, "username": "lecturer", "name": "Dr. Sana Iqbal", "role": "lecturer" } }`

### `PUT /api/auth/password`
```json
{ "currentPassword": "1234", "newPassword": "a-better-one" }
```
New passwords are 4 to 72 characters. **400** if the current password is wrong.

---

## Data

### `GET /api/data`

The pages use this one call to draw themselves. The content depends on who asks (see the design document, section 2.3).

```json
{
  "settings": { "passMark": 75, "lateWeight": 0.5 },
  "lecturers": [ { "username": "lecturer", "name": "Dr. Sana Iqbal" } ],
  "students":  [ { "id": "S001", "name": "Ayesha Khan" } ],
  "courses": [
    {
      "id": 1, "code": "ICT101", "name": "ICT Lab", "lecturer": "lecturer",
      "studentIds": [ "S001", "S002" ],
      "sessions": [ { "date": "2026-09-07", "records": { "S001": "P", "S002": "L" } } ]
    }
  ]
}
```
`P` = present, `L` = late, `A` = absent.

### `PUT /api/settings` (admin)
```json
{ "passMark": 80, "lateWeight": 0.5 }
```
`passMark` 1 to 100; `lateWeight` 0, 0.5 or 1.

---

## Users (admin)

### `POST /api/lecturers`
```json
{ "username": "drkhan", "name": "Dr. Khan", "password": "optional" }
```
Usernames: 2 to 30 letters, numbers, `.`, `-`, `_`. No password means `1234`. **201**, or **409** if the username is taken.

### `PUT /api/lecturers/:username`
```json
{ "name": "Dr. A. Khan", "password": "" }
```
An empty password keeps the old one.

### `DELETE /api/lecturers/:username`
**409** if the lecturer still teaches courses (move them first with `PATCH /api/courses/:id`).

### `GET /api/students`
```json
{ "students": [ { "id": "S001", "name": "Ayesha Khan", "courses": 3 } ] }
```

### `POST /api/students`, `PUT /api/students/:id`, `DELETE /api/students/:id`
Same pattern as lecturers, with `id` (the Student ID, stored in capitals) instead of `username`. Deleting a student deletes their enrolments and attendance.

---

## Courses

### `POST /api/courses`
```json
{ "code": "AI301", "name": "Intro to AI" }
```
An admin must also send `"lecturer": "drkhan"`. **201** `{ "course": { "id": 7, "code": "AI301", "name": "Intro to AI" } }`

### `PATCH /api/courses/:id`
```json
{ "name": "New name", "code": "NEW1", "lecturer": "lecturer2" }
```
All fields are optional; only the admin may send `lecturer`.

### `POST /api/courses/:id/students`
```json
{ "id": "S009", "name": "Sara Noor", "password": "optional" }
```
If `S009` already exists, they are just enrolled (`name` and `password` are ignored).
**201** `{ "student": { "id": "S009", "name": "Sara Noor" }, "created": true }` · **409** already in the course.

### `PUT /api/courses/:id/sessions/:date`
```json
{ "records": { "S001": "P", "S004": "A", "S005": "L", "S008": "P" } }
```
`date` is `YYYY-MM-DD`. Every student in the course must be marked, and nobody else.
**201** new class · **200** an existing date was replaced (`"updated": true`) · **400** with the reason.

### `GET /api/courses/:id/report`
```json
{
  "course": { "id": 1, "code": "ICT101", "name": "ICT Lab", "lecturer": "lecturer" },
  "settings": { "passMark": 75, "lateWeight": 0.5 },
  "summary": { "students": 8, "classes": 8, "average": 79.7, "atRisk": 2 },
  "students": [
    { "id": "S004", "name": "Daniyal Raza", "present": 3, "late": 1, "absent": 4,
      "total": 8, "percent": 43.8, "atRisk": true }
  ]
}
```

### `GET /api/courses/:id/report.csv`
```
Student ID,Name,Present,Late,Absent,Classes,Attendance %,Status
"S004","Daniyal Raza",3,1,4,8,43.8,AT RISK
```

---

## Admin tools

- `GET /api/admin/backup`: `{ "version": 3, "exportedAt": "...", "settings": {...}, "lecturers": [...], "students": [...], "courses": [...] }`. Passwords are included only as bcrypt hashes.
- `POST /api/admin/restore`: send a backup as the body. Version 2 browser backups (plain passwords) are accepted and the passwords are hashed. Admin accounts are kept.
- `POST /api/admin/sample`, `POST /api/admin/reset`: no body.
- `GET /api/admin/logs?limit=50`:
  ```json
  { "logs": [ { "id": 41, "created_at": "2026-12-16T10:02:11.000Z", "username": "lecturer",
                "role": "lecturer", "action": "attendance_saved",
                "details": "{\"course\":\"ICT101\",\"date\":\"2026-12-16\"}" } ] }
  ```

## Trying it from the command line

```bash
# log in and keep the cookie
curl -c cookies.txt -H "Content-Type: application/json" \
     -d '{"role":"lecturer","username":"lecturer","password":"1234"}' \
     http://localhost:3000/api/auth/login

# use it
curl -b cookies.txt http://localhost:3000/api/courses
```
