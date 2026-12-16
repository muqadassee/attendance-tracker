// ============================================================
// routes/admin.js - data, settings and admin tools
//
//   GET  /api/data             any role: everything YOU may see, in one answer
//   GET  /api/settings         any role
//   PUT  /api/settings         admin { passMark, lateWeight }
//   GET  /api/admin/backup     admin: download all data as JSON
//   POST /api/admin/restore    admin: replace all data with a backup
//   POST /api/admin/sample     admin: replace all data with the sample school
//   POST /api/admin/reset      admin: delete everything except admin accounts
//   GET  /api/admin/logs       admin: the activity log (?limit=100)
// ============================================================
const express = require("express");
const { authenticate, authorize } = require("../middleware/auth");
const { HttpError } = require("../middleware/errors");
const store = require("../services/store");
const { sampleSchool } = require("../services/sample");
const { logAction, recentActions } = require("../services/audit");

const router = express.Router();

router.get("/data", authenticate, async (req, res) => {
  res.json(await store.buildSnapshot(req.app.locals.db, req.user));
});

router.get("/settings", authenticate, async (req, res) => {
  res.json({ settings: await store.getSettings(req.app.locals.db) });
});

router.put("/settings", authenticate, authorize("admin"), async (req, res) => {
  const passMark = Number(req.body.passMark);
  const lateWeight = Number(req.body.lateWeight);
  if (!Number.isFinite(passMark) || passMark < 1 || passMark > 100) {
    throw new HttpError(400, "The at-risk limit must be a number from 1 to 100.");
  }
  if (![0, 0.5, 1].includes(lateWeight)) throw new HttpError(400, "A Late can count as 0, 0.5 or 1.");

  const db = req.app.locals.db;
  await store.saveSettings(db, { passMark, lateWeight });
  await logAction(db, req.user, "settings_changed", { passMark, lateWeight });
  res.json({ settings: { passMark, lateWeight } });
});

const admin = express.Router();
admin.use(authenticate, authorize("admin"));

admin.get("/backup", async (req, res) => {
  const db = req.app.locals.db;
  const backup = await store.exportData(db);
  await logAction(db, req.user, "backup_downloaded");
  res.set("Content-Disposition", 'attachment; filename="attendance_backup.json"');
  res.json(backup);
});

admin.post("/restore", async (req, res) => {
  const db = req.app.locals.db;
  await store.importData(db, req.body);
  await logAction(db, req.user, "backup_restored");
  res.json({ ok: true });
});

admin.post("/sample", async (req, res) => {
  const db = req.app.locals.db;
  const data = sampleSchool();
  data.settings = await store.getSettings(db); // keep the admin's rules
  await store.importData(db, data);
  await logAction(db, req.user, "sample_loaded");
  res.json({ ok: true });
});

admin.post("/reset", async (req, res) => {
  const db = req.app.locals.db;
  await db.transaction((tx) => store.clearData(tx));
  await logAction(db, req.user, "data_reset");
  res.json({ ok: true });
});

admin.get("/logs", async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
  res.json({ logs: await recentActions(req.app.locals.db, limit) });
});

router.use("/admin", admin);

module.exports = router;
