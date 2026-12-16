// ============================================================
// tests/helpers.js - every test gets a brand-new in-memory
// database with the admin account and the sample school.
// ============================================================
const request = require("supertest");
const { openDatabase } = require("../server/db");
const { seed } = require("../server/db/seed");
const { createApp } = require("../server/app");

async function makeApp({ sample = true } = {}) {
  const db = await openDatabase({ databaseUrl: "", sqliteFile: ":memory:" });
  await seed(db, { adminUsername: "admin", adminPassword: "admin@1", seedSample: sample });
  const app = createApp(db);
  return { app, db };
}

// Returns a supertest "agent" that keeps the login cookie between requests
async function loginAs(app, role, username, password) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ role, username, password });
  if (res.status !== 200) throw new Error("Login failed for " + username + ": " + JSON.stringify(res.body));
  return agent;
}

const asAdmin = (app) => loginAs(app, "admin", "admin", "admin@1");
const asLecturer = (app, username = "lecturer") => loginAs(app, "lecturer", username, "1234");
const asStudent = (app, id = "S001") => loginAs(app, "student", id, "1234");

module.exports = { request, makeApp, loginAs, asAdmin, asLecturer, asStudent };
