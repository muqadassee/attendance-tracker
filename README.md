# Student Attendance Tracker (Version 2)

A web app where lecturers mark attendance for their classes, the system works out each student's attendance percentage automatically, and anyone below **75%** is flagged **AT RISK** in red. Students log in to see their own record, and an admin manages the whole system.

Built with **only HTML, CSS and vanilla JavaScript**. No backend, no database, no frameworks. Data is saved in the browser using `localStorage`.

This is my ICT Lab project, built from the approved proposal *"Student Attendance Tracker System – A Smarter Way to Track Class Attendance"*.

**What changed in Version 2?** The first version had two roles on two pages. This version adds an **Admin role**, separate pages with a dashboard "hub" for each role, a **Manage Users** page, a **Settings** page, a **daily summary** with an absent list, charts, search/sort/filter and more. These ideas were inspired by the layout and features of Template 1.

---

## 1. Which PPT features does it cover?

| PPT feature | Priority in PPT | Status | Where |
|---|---|---|---|
| Role-based login | Must have | Done (simplified) | `index.html`, `login.js` |
| Courses and students | Must have | Done | `courses.html` |
| Attendance marking (Present / Late / Absent) | Must have | Done | `attendance.html` |
| Reports | Must have | Done | `report.html` |
| At-risk flag (below 75%) | Must have | Done | Red rows, badges, chart, watch list |
| "Mark all present" button | Nice to have | Done | `attendance.html` |
| Student view | Nice to have | Done | `student.html` |
| CSV export | Nice to have | Done | `report.html` |
| Works on laptop and phone | Usability | Done | Responsive CSS in `style.css` |
| Saved after every change | Reliability | Done | `saveData()` in `common.js` |
| Backed up before testing | Reliability | Done | Backup / Restore in `settings.html` |
| Test with a fictional sample class | Risk plan | Done | "Load Sample School" button |

### Extra features added in Version 2 (not in the PPT)
- **Admin role** with dashboard, Manage Users (add / edit / delete lecturers and students, move courses between lecturers) and Settings.
- **Each lecturer only sees their own courses.**
- **Dashboards** with big number boxes and link cards for every role.
- **Report extras:** search, sort, "at-risk only" filter, bar chart, daily summary with absent list, print button.
- **Live counter** while marking attendance (Present / Late / Absent / Not marked).
- **Students:** average attendance, a warning telling them how many classes in a row will get them back on track, class history, change password.
- **Settings:** change the 75% limit and how much a Late counts, backup and restore as a file.

---

## 2. File structure

```
final_drafted_project/
├── index.html        Login page (open this first)
├── login.js          Code for the login page
│
├── admin.html / admin.js         Admin dashboard (system numbers, all courses)
├── users.html / users.js         Admin: manage lecturers, students and courses
├── settings.html / settings.js   Admin: rules, backup/restore, sample data, reset
│
├── lecturer.html / lecturer.js   Lecturer dashboard (stats, my courses, students to watch)
├── courses.html / courses.js     Lecturer: add courses, add/remove students
├── attendance.html / attendance.js   Lecturer: mark attendance
├── report.html / report.js       Lecturer: report table, chart, daily summary, CSV
│
├── student.html / student.js     Student: own attendance only
│
├── common.js         Code shared by ALL pages (see below)
├── style.css         All the styling (colours from the PPT, responsive)
└── README.md         This file
```

**How the pages connect:** `index.html` → (login) → the dashboard for your role. The menu bar at the top (drawn by `drawHeader()` in `common.js`) links the pages for that role.

**What is inside `common.js`:**
- `loadData()` / `saveData()` – read and write everything in `localStorage`
- `setLogin()`, `getLogin()`, `requireLogin()`, `logout()` – who is logged in
- `drawHeader()` – the menu bar
- `calcStats()` and `courseSummary()` – the attendance percentage maths
- `loadSampleData()` – the fictional demo school
- small helpers: `escapeHtml()`, `downloadFile()`, `statBoxes()`, …

**How the data is stored:** one `localStorage` item called `attendanceData`. The structure is drawn in the comments at the top of `common.js`.

---

## 3. How to run it

1. Keep all the files in the **same folder**.
2. Double-click **`index.html`**. It opens in your browser (Chrome, Edge or Firefox).

No installation, no server.

> **Note:** `localStorage` is saved per browser. Data saved in Chrome will not appear in Edge. Clearing the browser's site data erases it.

---

## 4. Login details

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin@1` |
| Lecturer | `lecturer` | `1234` (a default lecturer always exists; the sample adds `lecturer2` / `1234`) |
| Student | Student ID, e.g. `S001` | whatever the lecturer or admin set (default `1234`) |

Click **Load a Sample School** on the login page to create 2 lecturers, 8 students, 3 courses and 8 classes each. Daniyal (S004) and Farhan (S006) are below 75%, so you can see the at-risk flag straight away.

---

## 5. How to use it

### As an admin
1. Log in as `admin` / `admin@1`.
2. **Dashboard:** see the number of lecturers, students, courses, classes and at-risk students, plus a table of every course.
3. **Manage Users:**
   - *Lecturers tab:* add a lecturer (username, name, password). Click **Edit** to change a name or password. A lecturer who still has courses can't be deleted; move the courses first.
   - *Students tab:* add, edit, search or delete students. Deleting a student also removes their attendance.
   - *Courses tab:* move a course to a different lecturer with the drop-down, or delete a course.
4. **Settings:**
   - Change the **at-risk limit** (default 75%) and how much a **Late** counts.
   - **Download Backup** saves everything as a `.json` file. **Restore** loads it back.
   - **Load Sample School** or **Delete Everything** (both ask you to confirm first).

### As a lecturer
1. Log in as `lecturer` / `1234`.
2. **Dashboard:** your stats, your courses (with **Report** and **Mark** shortcuts), and a *Students to Watch* list.
3. **Courses & Students:** add a course, pick it in the drop-down, then add students (ID, name, password). If the ID already exists, the student is just added to this course.
4. **Mark Attendance:**
   - Choose the course and date.
   - Click **Mark All Present**, then change only the students who were Late or Absent.
   - Watch the live counter, then click **Save Attendance**. Every student must be marked.
   - To fix a mistake, pick the same date again, change it and save.
5. **Reports** (three tabs):
   - *Report Table:* counts and percentage for each student; search, sort, "at-risk only"; **Download CSV**; **Print Report**.
   - *Chart:* a bar for each student with a line at the at-risk limit.
   - *Daily Summary:* choose a date to see who was present, late and absent.

### As a student
1. Log in with your Student ID (e.g. `S001`) and password.
2. For each course you are in you see your percentage (green or red), a progress bar with the at-risk line, your counts, your class history, and a warning with how many classes in a row you need to attend to get back on track.
3. You can only see **your own** attendance. You can also change your password at the bottom of the page.

### How the percentage is calculated
```
percentage = (Present + LateWeight × Late) ÷ total classes × 100
```
`LateWeight` is **0.5** by default (a Late counts as half a present). The admin can change it in Settings.

---

## 6. What was simplified or left out (and why that's fine)

| PPT item | What I did instead | Why it's OK for semester 1 |
|---|---|---|
| **Hashed passwords** | Passwords are plain text. The admin login is hardcoded (`admin` / `admin@1`). | Hashing needs a security library and a server. The brief says real security isn't needed. I understand a real system must never store plain-text passwords. |
| **"Each user sees only their own data"** | Pages only look up the logged-in user's data, but someone using browser dev tools could read `localStorage`. | Real privacy needs a server that checks every request. The app *behaves* correctly for normal users. |
| **Real database** | `localStorage` with one JSON object. | A database needs a backend language, which we haven't studied. `localStorage` is enough for one school on one browser. |
| **WCAG 2.1 AA accessibility** | Basics only: labels on inputs, readable colours, visible keyboard focus, menus and forms usable with the Tab key. No full audit. | A full audit needs special tools and screen-reader testing. |
| **Sharing data between devices** | Data lives in one browser on one computer. Backup / Restore lets you move it by hand. | Sharing needs a server. |
| **Time goals** (< 3 min for 40 students, < 2 sec to save) | Not formally measured. "Mark All Present" means you only click the exceptions, and saving to `localStorage` is instant. | Met by design; I haven't written a formal test report. |
| **Login template / real sessions** | A simple "who is logged in" note in `localStorage`. | Real sessions need a server. |

Other simplifications:
- A student's ID is their username.
- Pages are protected only by a JavaScript check (`requireLogin()`), which is fine for a demo.
- Late counts as half a present (the PPT doesn't say, so I made it a setting).

---

## 7. Future improvements (the PPT's "grow later" ideas)

- **Email alerts** to students when they fall below 75%.
- **University system integration** (import class lists).
- **Mobile app** (or an installable web app).
- **Real backend and database** so data is shared across devices.
- **Hashed passwords** and proper login sessions.
- **Full WCAG 2.1 AA** accessibility check.
- Edit or delete individual class sessions, and filter reports by date range.
- **Timetable / schedule** for lecturers (Template 1 has a schedule page).
- Attendance **trend charts** over time.

---

## 8. Troubleshooting

- **"Wrong username, password or role"** – check the role drop-down, and make sure the student was added (or the sample loaded) in the *same browser*.
- **My data disappeared** – you may have cleared browser data or used another browser. Use Settings → Download Backup regularly.
- **CSV or backup does not download** – check that your browser isn't blocking downloads from local files.
- **A lecturer sees no courses** – each lecturer only sees courses assigned to them. The admin can move courses in Manage Users → Courses.
