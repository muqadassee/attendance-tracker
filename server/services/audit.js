// ============================================================
// services/audit.js - the activity log.
// Every change (login, add user, save attendance, ...) is written
// to the audit_log table, so the admin can see who did what.
// ============================================================

async function logAction(db, user, action, details) {
  await db.run(
    "INSERT INTO audit_log (created_at, username, role, action, details) VALUES (?, ?, ?, ?, ?)",
    [new Date().toISOString(), user ? user.username : null, user ? user.role : null, action,
      details === undefined ? null : typeof details === "string" ? details : JSON.stringify(details)]
  );
}

async function recentActions(db, limit) {
  return db.all(
    "SELECT id, created_at, username, role, action, details FROM audit_log ORDER BY id DESC LIMIT ?",
    [limit]
  );
}

module.exports = { logAction, recentActions };
