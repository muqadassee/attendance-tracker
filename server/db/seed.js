// ============================================================
// db/seed.js - first-start data
//   * makes sure an admin account exists
//   * loads the sample school if the database has no lecturers yet
// ============================================================
const { hashPassword, importData } = require("../services/store");
const { sampleSchool } = require("../services/sample");
const { log } = require("../middleware/logger");

async function seed(db, { adminUsername, adminPassword, seedSample }) {
  const admin = await db.get("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (!admin) {
    await db.run(
      "INSERT INTO users (username, name, role, password_hash, created_at) VALUES (?, 'Admin', 'admin', ?, ?)",
      [adminUsername, await hashPassword(adminPassword), new Date().toISOString()]);
    log("info", "Created the admin account", { username: adminUsername });
  }

  const lecturers = await db.get("SELECT COUNT(*) AS n FROM users WHERE role = 'lecturer'");
  if (seedSample && Number(lecturers.n) === 0) {
    await importData(db, sampleSchool());
    log("info", "Loaded the sample school");
  }
}

module.exports = { seed };
