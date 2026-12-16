// ============================================================
// routes/courses.js - courses, students in courses, attendance
//
//   GET    /api/courses                             any role (only the courses you may see)
//   POST   /api/courses                             lecturer (own course) or admin { code, name, lecturer? }
//   PATCH  /api/courses/:id                         owner lecturer: { code, name }  admin: also { lecturer }
//   DELETE /api/courses/:id                         owner lecturer or admin
//
//   POST   /api/courses/:id/students                owner/admin { id, name?, password? }
//   DELETE /api/courses/:id/students/:studentId     owner/admin
//
//   PUT    /api/courses/:id/sessions/:date          owner/admin { records: { S001: "P", ... } }
//   DELETE /api/courses/:id/sessions/:date          owner/admin
//
//   GET    /api/courses/:id/report                  owner/admin (JSON)
//   GET    /api/courses/:id/report.csv              owner/admin (CSV download)
// ============================================================
const express = require("express");
const { authenticate, authorize } = require("../middleware/auth");
const { HttpError, requireText, optionalPassword, requireId } = require("../middleware/errors");
const { buildSnapshot, getSettings, isValidDate } = require("../services/store");
const { courseReport, reportToCsv } = require("../services/stats");
const { logAction } = require("../services/audit");
const { createUser } = require("./users");

const router = express.Router();
router.use(authenticate);

// Loads a course and checks the user may change it:
// an admin may change any course, a lecturer only their own.
async function courseForEditing(req) {
  const id = requireId(req.params.id, "course id");
  const course = await req.app.locals.db.get(
    `SELECT c.id, c.code, c.name, c.lecturer_id, u.username AS lecturer
       FROM courses c JOIN users u ON u.id = c.lecturer_id WHERE c.id = ?`, [id]);
  if (!course) throw new HttpError(404, "Course not found.");
  if (req.user.role === "lecturer" && Number(course.lecturer_id) !== req.user.id) {
    throw new HttpError(403, "This course belongs to another lecturer.");
  }
  return { ...course, id: Number(course.id), lecturer_id: Number(course.lecturer_id) };
}

async function lecturerIdFor(db, username) {
  const row = await db.get("SELECT id FROM users WHERE username = ? AND role = 'lecturer'", [username]);
  if (!row) throw new HttpError(400, "Lecturer " + username + " does not exist.");
  return Number(row.id);
}

// ---------- COURSES ----------
router.get("/", async (req, res) => {
  const snapshot = await buildSnapshot(req.app.locals.db, req.user);
  res.json({ courses: snapshot.courses });
});

router.post("/", authorize("admin", "lecturer"), async (req, res) => {
  const db = req.app.locals.db;
  const code = requireText(req.body.code, "Course code", 20);
  const name = requireText(req.body.name, "Course name");
  let lecturerId = req.user.id;
  if (req.user.role === "admin") {
    lecturerId = await lecturerIdFor(db, requireText(req.body.lecturer, "Lecturer"));
  }
  const row = await db.get(
    "INSERT INTO courses (code, name, lecturer_id, created_at) VALUES (?, ?, ?, ?) RETURNING id",
    [code, name, lecturerId, new Date().toISOString()]);
  await logAction(db, req.user, "course_added", { id: Number(row.id), code });
  res.status(201).json({ course: { id: Number(row.id), code, name } });
});

router.patch("/:id", authorize("admin", "lecturer"), async (req, res) => {
  const db = req.app.locals.db;
  const course = await courseForEditing(req);
  const code = req.body.code === undefined ? course.code : requireText(req.body.code, "Course code", 20);
  const name = req.body.name === undefined ? course.name : requireText(req.body.name, "Course name");
  let lecturerId = course.lecturer_id;
  if (req.body.lecturer !== undefined) {
    if (req.user.role !== "admin") throw new HttpError(403, "Only the admin can move a course to another lecturer.");
    lecturerId = await lecturerIdFor(db, requireText(req.body.lecturer, "Lecturer"));
  }
  await db.run("UPDATE courses SET code = ?, name = ?, lecturer_id = ? WHERE id = ?", [code, name, lecturerId, course.id]);
  await logAction(db, req.user, "course_updated", { id: course.id, code, lecturer: req.body.lecturer });
  res.json({ course: { id: course.id, code, name } });
});

router.delete("/:id", authorize("admin", "lecturer"), async (req, res) => {
  const db = req.app.locals.db;
  const course = await courseForEditing(req);
  await db.run("DELETE FROM courses WHERE id = ?", [course.id]); // students' enrollments and sessions go too
  await logAction(db, req.user, "course_deleted", { id: course.id, code: course.code });
  res.json({ ok: true });
});

// ---------- STUDENTS IN A COURSE ----------
// If the Student ID already exists, that student is simply added to the course.
// Otherwise a new student account is created (name needed).
router.post("/:id/students", authorize("admin", "lecturer"), async (req, res) => {
  const db = req.app.locals.db;
  const course = await courseForEditing(req);
  const studentId = requireText(req.body.id, "Student ID", 30).toUpperCase();

  let student = await db.get("SELECT id, username, name, role FROM users WHERE username = ?", [studentId]);
  let created = false;
  if (student && student.role !== "student") {
    throw new HttpError(409, studentId + " is not a student account.");
  }
  if (!student) {
    student = await createUser(db, {
      username: studentId,
      name: requireText(req.body.name, "Name"),
      password: optionalPassword(req.body.password),
      role: "student"
    });
    created = true;
  }

  const already = await db.get("SELECT 1 AS yes FROM enrollments WHERE course_id = ? AND student_id = ?", [course.id, Number(student.id)]);
  if (already) throw new HttpError(409, "Student " + studentId + " is already in this course.");

  await db.run("INSERT INTO enrollments (course_id, student_id) VALUES (?, ?)", [course.id, Number(student.id)]);
  await logAction(db, req.user, "student_enrolled", { course: course.code, id: studentId, created });
  res.status(201).json({ student: { id: student.username, name: student.name }, created });
});

router.delete("/:id/students/:studentId", authorize("admin", "lecturer"), async (req, res) => {
  const db = req.app.locals.db;
  const course = await courseForEditing(req);
  const student = await db.get("SELECT id FROM users WHERE username = ? AND role = 'student'", [req.params.studentId.toUpperCase()]);
  if (!student) throw new HttpError(404, "Student not found.");

  await db.transaction(async (tx) => {
    const removed = await tx.run("DELETE FROM enrollments WHERE course_id = ? AND student_id = ?", [course.id, Number(student.id)]);
    if (removed.changes === 0) throw new HttpError(404, "That student is not in this course.");
    // their marks for this course are removed as well
    await tx.run(
      "DELETE FROM attendance WHERE student_id = ? AND session_id IN (SELECT id FROM class_sessions WHERE course_id = ?)",
      [Number(student.id), course.id]);
  });
  await logAction(db, req.user, "student_removed", { course: course.code, id: req.params.studentId.toUpperCase() });
  res.json({ ok: true });
});

// ---------- ATTENDANCE ----------
// Saves (or replaces) the attendance for one class date. Every student in
// the course must be marked P (present), L (late) or A (absent).
router.put("/:id/sessions/:date", authorize("admin", "lecturer"), async (req, res) => {
  const db = req.app.locals.db;
  const course = await courseForEditing(req);
  const date = req.params.date;
  if (!isValidDate(date)) throw new HttpError(400, "The date must look like 2026-09-07.");

  const records = req.body.records;
  if (!records || typeof records !== "object" || Array.isArray(records)) {
    throw new HttpError(400, "records must be an object like { \"S001\": \"P\" }.");
  }

  const enrolled = await db.all(
    "SELECT u.id, u.username FROM enrollments e JOIN users u ON u.id = e.student_id WHERE e.course_id = ?", [course.id]);
  if (enrolled.length === 0) throw new HttpError(400, "This course has no students to mark.");

  const idByUsername = new Map(enrolled.map((s) => [s.username, Number(s.id)]));
  for (const key of Object.keys(records)) {
    if (!idByUsername.has(key)) throw new HttpError(400, key + " is not in this course.");
  }
  for (const s of enrolled) {
    if (!["P", "L", "A"].includes(records[s.username])) {
      throw new HttpError(400, "Please mark every student (" + s.username + " is not marked).");
    }
  }

  const existed = await db.transaction(async (tx) => {
    const old = await tx.get("SELECT id FROM class_sessions WHERE course_id = ? AND date = ?", [course.id, date]);
    let sessionId;
    if (old) {
      sessionId = Number(old.id);
      await tx.run("DELETE FROM attendance WHERE session_id = ?", [sessionId]);
    } else {
      sessionId = Number((await tx.get(
        "INSERT INTO class_sessions (course_id, date) VALUES (?, ?) RETURNING id", [course.id, date])).id);
    }
    for (const s of enrolled) {
      await tx.run("INSERT INTO attendance (session_id, student_id, status) VALUES (?, ?, ?)",
        [sessionId, Number(s.id), records[s.username]]);
    }
    return Boolean(old);
  });

  await logAction(db, req.user, existed ? "attendance_updated" : "attendance_saved", { course: course.code, date });
  res.status(existed ? 200 : 201).json({ ok: true, date, updated: existed });
});

router.delete("/:id/sessions/:date", authorize("admin", "lecturer"), async (req, res) => {
  const db = req.app.locals.db;
  const course = await courseForEditing(req);
  const result = await db.run("DELETE FROM class_sessions WHERE course_id = ? AND date = ?", [course.id, req.params.date]);
  if (result.changes === 0) throw new HttpError(404, "No class was saved on that date.");
  await logAction(db, req.user, "attendance_deleted", { course: course.code, date: req.params.date });
  res.json({ ok: true });
});

// ---------- REPORTS ----------
async function buildReport(req) {
  const db = req.app.locals.db;
  const course = await courseForEditing(req);
  const snapshot = await buildSnapshot(db, req.user);
  const full = snapshot.courses.find((c) => c.id === course.id);
  const names = Object.fromEntries(snapshot.students.map((s) => [s.id, s.name]));
  const settings = await getSettings(db);
  return { course: full, settings, rows: courseReport(full, names, settings) };
}

router.get("/:id/report", authorize("admin", "lecturer"), async (req, res) => {
  const { course, settings, rows } = await buildReport(req);
  const marked = rows.filter((r) => r.total > 0);
  res.json({
    course: { id: course.id, code: course.code, name: course.name, lecturer: course.lecturer },
    settings,
    summary: {
      students: rows.length,
      classes: course.sessions.length,
      average: marked.length ? Math.round((marked.reduce((sum, r) => sum + r.percent, 0) / marked.length) * 10) / 10 : null,
      atRisk: rows.filter((r) => r.atRisk).length
    },
    students: rows
  });
});

router.get("/:id/report.csv", authorize("admin", "lecturer"), async (req, res) => {
  const { course, rows } = await buildReport(req);
  const filename = course.code.replace(/[^A-Za-z0-9_-]/g, "_") + "_attendance_report.csv";
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", 'attachment; filename="' + filename + '"');
  res.send(reportToCsv(rows));
});

module.exports = router;
