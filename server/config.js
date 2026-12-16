// ============================================================
// config.js - all settings that come from environment variables.
// See .env.example for the full list.
// ============================================================
const crypto = require("crypto");

const isProduction = process.env.NODE_ENV === "production";

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (isProduction) {
    throw new Error("JWT_SECRET must be set in production.");
  }
  // Development / tests: a random secret (logins reset when the server restarts)
  jwtSecret = crypto.randomBytes(32).toString("hex");
}

module.exports = {
  isProduction,
  port: Number(process.env.PORT) || 3000,

  // If DATABASE_URL is set (postgres://...), PostgreSQL is used.
  // Otherwise a SQLite file is used (SQLITE_FILE, default data/attendance.db).
  databaseUrl: process.env.DATABASE_URL || "",
  sqliteFile: process.env.SQLITE_FILE || "data/attendance.db",

  jwtSecret,
  tokenHours: Number(process.env.TOKEN_HOURS) || 8,

  // The first admin account, created when the database is empty
  adminUsername: process.env.ADMIN_USERNAME || "admin",
  adminPassword: process.env.ADMIN_PASSWORD || "admin@1",

  // Load the fictional sample school on first start (set to "false" to start empty)
  seedSample: process.env.SEED_SAMPLE !== "false",

  // Print one JSON log line per request (turned off in tests)
  requestLogs: process.env.REQUEST_LOGS !== "false"
};
