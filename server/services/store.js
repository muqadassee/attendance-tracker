// ============================================================
// services/store.js - reading and writing the main data.
//   * settings
//   * the "snapshot": everything ONE user is allowed to see,
//     in the same shape the pages used in Version 2
//   * importing data (sample school, restore from backup)
//   * exporting data (backup)
// ============================================================
const bcrypt = require("bcryptjs");

const DEFAULT_SETTINGS = { passMark: 75, lateWeight: 0.5 };
const BCRYPT_ROUNDS = 10;

const now = () => new Date().toISOString();

// ---------- passwords ----------
function hashPassword(plain) {
  return bcrypt.hash(String(plain), BCRYPT_ROUNDS);
}
function checkPassword(plain, hash) {
  return bcrypt.compare(String(plain), hash);
}

// ---------- settings ----------
async function getSettings(db) {
  const rows = await db.all("SELECT key, value FROM settings");
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (row.key in settings) settings[row.key] = Number(row.value);
  }
  return settings;
}

async function saveSettings(db, settings) {
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    await db.run(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      [key, String(settings[key])]
    );
  }
}

// ---------- the snapshot ----------
// Returns { settings, lecturers, students, courses } containing ONLY
// what this user may see:
//   admin    - everything
//   lecturer - their own courses and the students in them
//   student  - the courses they are in, and only their OWN attendance
async function buildSnapshot(db, user) {
  let courseWhere = "1 = 1";
  let courseParams = [];
  if (user.role === "lecturer") {
    courseWhere = "c.lecturer_id = ?";
    courseParams = [user.id];
  } else if (user.role === "student") {
    courseWhere = "c.id IN (SELECT course_id FROM enrollments WHERE student_id = ?)";
    courseParams = [user.id];
  }

  // For a student, only their own enrollment and attendance rows are returned
  const onlyMe = user.role === "student" ? " AND u.id = ?" : "";
  const meParam = user.role === "student" ? [user.id] : [];

  const courseRows = await db.all(
    `SELECT c.id, c.code, c.name, u.username AS lecturer
       FROM courses c JOIN users u ON u.id = c.lecturer_id
      WHERE ${courseWhere} ORDER BY c.id`, courseParams);

  const enrollRows = await db.all(
    `SELECT e.course_id, u.username FROM enrollments e
       JOIN courses c ON c.id = e.course_id
       JOIN users u ON u.id = e.student_id
      WHERE ${courseWhere}${onlyMe} ORDER BY u.username`, [...courseParams, ...meParam]);

  const sessionRows = await db.all(
    `SELECT s.id, s.course_id, s.date FROM class_sessions s
       JOIN courses c ON c.id = s.course_id
      WHERE ${courseWhere} ORDER BY s.date`, courseParams);

  const attendanceRows = await db.all(
    `SELECT a.session_id, u.username, a.status FROM attendance a
       JOIN class_sessions s ON s.id = a.session_id
       JOIN courses c ON c.id = s.course_id
       JOIN users u ON u.id = a.student_id
      WHERE ${courseWhere}${onlyMe}`, [...courseParams, ...meParam]);

  // Put the rows together into course objects
  const courses = courseRows.map((c) => ({
    id: Number(c.id), code: c.code, name: c.name, lecturer: c.lecturer, studentIds: [], sessions: []
  }));
  const byId = new Map(courses.map((c) => [c.id, c]));
  for (const e of enrollRows) byId.get(Number(e.course_id)).studentIds.push(e.username);

  const sessionById = new Map();
  for (const s of sessionRows) {
    const session = { date: s.date, records: {} };
    sessionById.set(Number(s.id), session);
    byId.get(Number(s.course_id)).sessions.push(session);
  }
  for (const a of attendanceRows) sessionById.get(Number(a.session_id)).records[a.username] = a.status;

  // People lists (names only, never passwords)
  let lecturers;
  let students;
  if (user.role === "admin") {
    lecturers = await db.all("SELECT username, name FROM users WHERE role = 'lecturer' ORDER BY username");
    students = await db.all("SELECT username AS id, name FROM users WHERE role = 'student' ORDER BY username");
  } else if (user.role === "lecturer") {
    lecturers = [{ username: user.username, name: user.name }];
    students = await db.all(
      `SELECT DISTINCT u.username AS id, u.name FROM users u
         JOIN enrollments e ON e.student_id = u.id
         JOIN courses c ON c.id = e.course_id
        WHERE c.lecturer_id = ? ORDER BY 1`, [user.id]);
  } else {
    lecturers = await db.all(
      `SELECT DISTINCT u.username, u.name FROM users u
         JOIN courses c ON c.lecturer_id = u.id
        WHERE c.id IN (SELECT course_id FROM enrollments WHERE student_id = ?)`, [user.id]);
    students = [{ id: user.username, name: user.name }];
  }

  return { settings: await getSettings(db), lecturers, students, courses };
}

// ---------- importing data ----------
// data: { settings, lecturers:[{username,name,password|passwordHash}],
//         students:[{id,name,password|passwordHash}], courses:[...] }
// Works with Version 2 browser backups (plain passwords) and Version 3 backups (hashes).
// Admin accounts are always kept.
async function importData(db, data) {
  if (!data || !Array.isArray(data.students) || !Array.isArray(data.courses)) {
    const error = new Error("That is not a valid backup file.");
    error.status = 400;
    throw error;
  }

  // Hash passwords BEFORE the transaction (hashing is slow). Same password = same hash.
  const hashCache = new Map();
  async function hashFor(person) {
    if (person.passwordHash) return person.passwordHash;
    const plain = person.password ? String(person.password) : "1234";
    if (!hashCache.has(plain)) hashCache.set(plain, await hashPassword(plain));
    return hashCache.get(plain);
  }
  // Usernames and IDs that break the rules are skipped (same rule as routes/users.js)
  const validName = (text) => /^[A-Za-z0-9._-]{2,30}$/.test(text);
  const lecturers = [];
  for (const l of data.lecturers || []) {
    const username = l && l.username ? String(l.username).trim() : "";
    if (validName(username) && l.name) lecturers.push({ username, name: String(l.name).slice(0, 100), hash: await hashFor(l) });
  }
  const students = [];
  for (const s of data.students) {
    const id = s && s.id ? String(s.id).trim().toUpperCase() : "";
    if (validName(id) && s.name) students.push({ id, name: String(s.name).slice(0, 100), hash: await hashFor(s) });
  }

  await db.transaction(async (tx) => {
    await clearData(tx);
    const admins = new Set((await tx.all("SELECT username FROM users WHERE role = 'admin'")).map((r) => r.username));

    const lecturerIds = new Map();
    for (const l of lecturers) {
      if (admins.has(l.username) || lecturerIds.has(l.username)) continue;
      const row = await tx.get(
        "INSERT INTO users (username, name, role, password_hash, created_at) VALUES (?, ?, 'lecturer', ?, ?) RETURNING id",
        [l.username, l.name, l.hash, now()]);
      lecturerIds.set(l.username, Number(row.id));
    }

    const studentIds = new Map();
    for (const s of students) {
      if (admins.has(s.id) || lecturerIds.has(s.id) || studentIds.has(s.id)) continue;
      const row = await tx.get(
        "INSERT INTO users (username, name, role, password_hash, created_at) VALUES (?, ?, 'student', ?, ?) RETURNING id",
        [s.id, s.name, s.hash, now()]);
      studentIds.set(s.id, Number(row.id));
    }

    const firstLecturer = lecturerIds.values().next().value;
    for (const c of data.courses) {
      if (!c || !c.code || !c.name) continue;
      const lecturerId = lecturerIds.get(c.lecturer) || firstLecturer;
      if (!lecturerId) continue; // no lecturer to own it
      const courseRow = await tx.get(
        "INSERT INTO courses (code, name, lecturer_id, created_at) VALUES (?, ?, ?, ?) RETURNING id",
        [String(c.code), String(c.name), lecturerId, now()]);
      const courseId = Number(courseRow.id);

      const enrolled = new Set();
      for (const sid of c.studentIds || []) {
        const userId = studentIds.get(String(sid).toUpperCase());
        if (userId && !enrolled.has(userId)) {
          enrolled.add(userId);
          await tx.run("INSERT INTO enrollments (course_id, student_id) VALUES (?, ?)", [courseId, userId]);
        }
      }

      const seenDates = new Set();
      for (const session of c.sessions || []) {
        if (!isValidDate(session.date) || seenDates.has(session.date)) continue;
        seenDates.add(session.date);
        const sessionRow = await tx.get(
          "INSERT INTO class_sessions (course_id, date) VALUES (?, ?) RETURNING id", [courseId, session.date]);
        for (const [sid, status] of Object.entries(session.records || {})) {
          const userId = studentIds.get(String(sid).toUpperCase());
          if (userId && enrolled.has(userId) && ["P", "L", "A"].includes(status)) {
            await tx.run("INSERT INTO attendance (session_id, student_id, status) VALUES (?, ?, ?)",
              [Number(sessionRow.id), userId, status]);
          }
        }
      }
    }

    if (data.settings) {
      await saveSettings(tx, cleanSettings(data.settings));
    }
  });
}

// Deletes everything except the admin accounts and the activity log
async function clearData(db) {
  await db.run("DELETE FROM attendance");
  await db.run("DELETE FROM class_sessions");
  await db.run("DELETE FROM enrollments");
  await db.run("DELETE FROM courses");
  await db.run("DELETE FROM users WHERE role <> 'admin'");
}

// ---------- exporting data (backup) ----------
async function exportData(db) {
  const snapshot = await buildSnapshot(db, { role: "admin" });
  const hashes = new Map((await db.all("SELECT username, password_hash FROM users")).map((r) => [r.username, r.password_hash]));
  return {
    version: 3,
    exportedAt: now(),
    settings: snapshot.settings,
    lecturers: snapshot.lecturers.map((l) => ({ ...l, passwordHash: hashes.get(l.username) })),
    students: snapshot.students.map((s) => ({ ...s, passwordHash: hashes.get(s.id) })),
    courses: snapshot.courses
  };
}

// ---------- validation helpers ----------
function isValidDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(text + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

function cleanSettings(input) {
  const passMark = Number(input.passMark);
  const lateWeight = Number(input.lateWeight);
  return {
    passMark: Number.isFinite(passMark) && passMark >= 1 && passMark <= 100 ? passMark : DEFAULT_SETTINGS.passMark,
    lateWeight: [0, 0.5, 1].includes(lateWeight) ? lateWeight : DEFAULT_SETTINGS.lateWeight
  };
}

module.exports = {
  DEFAULT_SETTINGS, hashPassword, checkPassword, getSettings, saveSettings,
  buildSnapshot, importData, clearData, exportData, isValidDate, cleanSettings
};
