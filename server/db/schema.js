// ============================================================
// db/schema.js - the database tables.
// The same design is used for SQLite and PostgreSQL; only the
// auto-numbered id column is written differently.
// See docs/02-system-design.md for the ER diagram.
// ============================================================

function schemaFor(dialect) {
  const id = dialect === "postgres" ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";

  return `
CREATE TABLE IF NOT EXISTS users (
  id            ${id},
  username      TEXT NOT NULL UNIQUE,          -- lecturers/admin: a login name; students: their Student ID (S001)
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'lecturer', 'student')),
  password_hash TEXT NOT NULL,                 -- bcrypt hash, never the plain password
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
  id          ${id},
  code        TEXT NOT NULL,
  name        TEXT NOT NULL,
  lecturer_id INTEGER NOT NULL REFERENCES users(id),
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enrollments (
  course_id  INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (course_id, student_id)
);

CREATE TABLE IF NOT EXISTS class_sessions (
  id        ${id},
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  date      TEXT NOT NULL,                      -- YYYY-MM-DD
  UNIQUE (course_id, date)
);

CREATE TABLE IF NOT EXISTS attendance (
  session_id INTEGER NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     TEXT NOT NULL CHECK (status IN ('P', 'L', 'A')),
  PRIMARY KEY (session_id, student_id)
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         ${id},
  created_at TEXT NOT NULL,
  username   TEXT,
  role       TEXT,
  action     TEXT NOT NULL,
  details    TEXT
);

CREATE INDEX IF NOT EXISTS idx_courses_lecturer ON courses(lecturer_id);
CREATE INDEX IF NOT EXISTS idx_sessions_course  ON class_sessions(course_id);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
`;
}

module.exports = { schemaFor };
