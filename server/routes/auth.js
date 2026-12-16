// ============================================================
// routes/auth.js - log in, log out, "who am I", change password
//   POST /api/auth/login      { role, username, password }
//   POST /api/auth/logout
//   GET  /api/auth/me
//   PUT  /api/auth/password   { currentPassword, newPassword }
// ============================================================
const express = require("express");
const rateLimit = require("express-rate-limit");
const { signToken, setLoginCookie, clearLoginCookie, authenticate } = require("../middleware/auth");
const { HttpError, requireText, optionalPassword } = require("../middleware/errors");
const { hashPassword, checkPassword } = require("../services/store");
const { logAction } = require("../services/audit");

const router = express.Router();

// At most 20 login attempts per 15 minutes from one address (stops password guessing)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === "test" ? 1000 : 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please wait 15 minutes and try again." }
});

// A real hash of a random password, so a wrong username takes as long as a wrong password
const DUMMY_HASH = require("bcryptjs").hashSync("no-such-user-" + Math.random(), 10);

router.post("/login", loginLimiter, async (req, res) => {
  const db = req.app.locals.db;
  const role = req.body.role;
  if (!["admin", "lecturer", "student"].includes(role)) throw new HttpError(400, "Please choose a role.");
  let username = requireText(req.body.username, "Username");
  if (role === "student") username = username.toUpperCase(); // "s001" and "S001" both work
  const password = typeof req.body.password === "string" ? req.body.password : "";

  const user = await db.get(
    "SELECT id, username, name, role, password_hash FROM users WHERE username = ? AND role = ?", [username, role]);
  const ok = await checkPassword(password, user ? user.password_hash : DUMMY_HASH);

  if (!user || !ok) {
    await logAction(db, { username, role }, "login_failed");
    throw new HttpError(401, "Wrong username, password or role. Please try again.");
  }

  setLoginCookie(res, signToken({ id: user.id, role: user.role }));
  await logAction(db, user, "login");
  res.json({ user: { id: Number(user.id), username: user.username, name: user.name, role: user.role } });
});

router.post("/logout", (req, res) => {
  clearLoginCookie(res);
  res.json({ ok: true });
});

router.get("/me", authenticate, (req, res) => {
  res.json({ user: req.user });
});

router.put("/password", authenticate, async (req, res) => {
  const db = req.app.locals.db;
  const newPassword = optionalPassword(req.body.newPassword);
  if (!newPassword) throw new HttpError(400, "Please enter a new password.");

  const row = await db.get("SELECT password_hash FROM users WHERE id = ?", [req.user.id]);
  if (!(await checkPassword(req.body.currentPassword || "", row.password_hash))) {
    throw new HttpError(400, "Your current password is wrong.");
  }
  await db.run("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(newPassword), req.user.id]);
  await logAction(db, req.user, "password_changed");
  res.json({ ok: true });
});

module.exports = router;
