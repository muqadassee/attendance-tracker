// ============================================================
// routes/users.js - managing lecturers and students
//
//   GET    /api/lecturers               admin
//   POST   /api/lecturers               admin    { username, name, password? }
//   PUT    /api/lecturers/:username     admin    { name, password? }
//   DELETE /api/lecturers/:username     admin    (not while they still own courses)
//
//   GET    /api/students                admin: all, lecturer: students in their courses
//   POST   /api/students                admin    { id, name, password? }
//   PUT    /api/students/:id            admin    { name, password? }
//   DELETE /api/students/:id            admin    (also deletes their attendance)
//
// A password left empty means "1234" for a new account and
// "keep the old one" when editing.
// ============================================================
const express = require("express");
const { authenticate, authorize } = require("../middleware/auth");
const { HttpError, requireText, optionalPassword } = require("../middleware/errors");
const { hashPassword } = require("../services/store");
const { logAction } = require("../services/audit");

const router = express.Router();
router.use(["/lecturers", "/students"], authenticate);

const DEFAULT_PASSWORD = "1234";
const USERNAME_PATTERN = /^[A-Za-z0-9._-]{2,30}$/;

async function findUser(db, username, role) {
  const user = await db.get("SELECT id, username, name, role FROM users WHERE username = ? AND role = ?", [username, role]);
  if (!user) throw new HttpError(404, (role === "student" ? "Student " : "Lecturer ") + username + " was not found.");
  return { ...user, id: Number(user.id) };
}

async function createUser(db, { username, name, password, role }) {
  if (!USERNAME_PATTERN.test(username)) {
    throw new HttpError(400, "Usernames and Student IDs may only use letters, numbers, dot, dash and underscore (2-30 characters).");
  }
  const taken = await db.get("SELECT role FROM users WHERE username = ?", [username]);
  if (taken) {
    throw new HttpError(409, role === "student" ? "That Student ID already exists." : "That username is already used.");
  }
  const hash = await hashPassword(password || DEFAULT_PASSWORD);
  const row = await db.get(
    "INSERT INTO users (username, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id",
    [username, name, role, hash, new Date().toISOString()]);
  return { id: Number(row.id), username, name, role };
}

async function updateUser(db, user, body) {
  const name = requireText(body.name, "Name");
  const password = optionalPassword(body.password);
  await db.run("UPDATE users SET name = ? WHERE id = ?", [name, user.id]);
  if (password) await db.run("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(password), user.id]);
  return { ...user, name, passwordChanged: Boolean(password) };
}

// ---------- LECTURERS ----------
router.get("/lecturers", authorize("admin"), async (req, res) => {
  const rows = await req.app.locals.db.all(
    `SELECT u.username, u.name, COUNT(c.id) AS courses
       FROM users u LEFT JOIN courses c ON c.lecturer_id = u.id
      WHERE u.role = 'lecturer' GROUP BY u.id, u.username, u.name ORDER BY u.username`);
  res.json({ lecturers: rows.map((r) => ({ ...r, courses: Number(r.courses) })) });
});

router.post("/lecturers", authorize("admin"), async (req, res) => {
  const db = req.app.locals.db;
  const user = await createUser(db, {
    username: requireText(req.body.username, "Username", 30),
    name: requireText(req.body.name, "Name"),
    password: optionalPassword(req.body.password),
    role: "lecturer"
  });
  await logAction(db, req.user, "lecturer_added", { username: user.username });
  res.status(201).json({ lecturer: { username: user.username, name: user.name } });
});

router.put("/lecturers/:username", authorize("admin"), async (req, res) => {
  const db = req.app.locals.db;
  const updated = await updateUser(db, await findUser(db, req.params.username, "lecturer"), req.body);
  await logAction(db, req.user, "lecturer_updated", { username: updated.username, passwordChanged: updated.passwordChanged });
  res.json({ lecturer: { username: updated.username, name: updated.name } });
});

router.delete("/lecturers/:username", authorize("admin"), async (req, res) => {
  const db = req.app.locals.db;
  const lecturer = await findUser(db, req.params.username, "lecturer");
  const owned = await db.get("SELECT COUNT(*) AS n FROM courses WHERE lecturer_id = ?", [lecturer.id]);
  if (Number(owned.n) > 0) {
    throw new HttpError(409, lecturer.name + " still has courses. Move them to another lecturer first (Courses tab).");
  }
  await db.run("DELETE FROM users WHERE id = ?", [lecturer.id]);
  await logAction(db, req.user, "lecturer_deleted", { username: lecturer.username });
  res.json({ ok: true });
});

// ---------- STUDENTS ----------
router.get("/students", authorize("admin", "lecturer"), async (req, res) => {
  const db = req.app.locals.db;
  let rows;
  if (req.user.role === "admin") {
    rows = await db.all(
      `SELECT u.username AS id, u.name, COUNT(e.course_id) AS courses
         FROM users u LEFT JOIN enrollments e ON e.student_id = u.id
        WHERE u.role = 'student' GROUP BY u.id, u.username, u.name ORDER BY u.username`);
  } else {
    rows = await db.all(
      `SELECT u.username AS id, u.name, COUNT(e.course_id) AS courses
         FROM users u JOIN enrollments e ON e.student_id = u.id JOIN courses c ON c.id = e.course_id
        WHERE c.lecturer_id = ? GROUP BY u.id, u.username, u.name ORDER BY u.username`, [req.user.id]);
  }
  res.json({ students: rows.map((r) => ({ ...r, courses: Number(r.courses) })) });
});

router.post("/students", authorize("admin"), async (req, res) => {
  const db = req.app.locals.db;
  const user = await createUser(db, {
    username: requireText(req.body.id, "Student ID", 30).toUpperCase(),
    name: requireText(req.body.name, "Name"),
    password: optionalPassword(req.body.password),
    role: "student"
  });
  await logAction(db, req.user, "student_added", { id: user.username });
  res.status(201).json({ student: { id: user.username, name: user.name } });
});

router.put("/students/:id", authorize("admin"), async (req, res) => {
  const db = req.app.locals.db;
  const updated = await updateUser(db, await findUser(db, req.params.id.toUpperCase(), "student"), req.body);
  await logAction(db, req.user, "student_updated", { id: updated.username, passwordChanged: updated.passwordChanged });
  res.json({ student: { id: updated.username, name: updated.name } });
});

router.delete("/students/:id", authorize("admin"), async (req, res) => {
  const db = req.app.locals.db;
  const student = await findUser(db, req.params.id.toUpperCase(), "student");
  await db.run("DELETE FROM users WHERE id = ?", [student.id]); // enrollments and attendance go with it (ON DELETE CASCADE)
  await logAction(db, req.user, "student_deleted", { id: student.username });
  res.json({ ok: true });
});

module.exports = { router, createUser, findUser };
