// ============================================================
// middleware/auth.js - AUTHENTICATION and AUTHORIZATION
//
// Authentication: "who are you?"
//   After a correct login the server signs a JSON Web Token (JWT)
//   and puts it in an httpOnly cookie. JavaScript in the browser
//   cannot read that cookie, and every request sends it back.
//   API clients may send it as "Authorization: Bearer <token>".
//
// Authorization: "are you allowed to do this?"
//   authorize("admin", "lecturer") lets only those roles through.
//   Course routes also check that a lecturer owns the course.
// ============================================================
const jwt = require("jsonwebtoken");
const config = require("../config");
const { HttpError } = require("./errors");

const COOKIE_NAME = "token";

function signToken(user) {
  return jwt.sign({ sub: String(user.id), role: user.role }, config.jwtSecret, {
    expiresIn: config.tokenHours + "h"
  });
}

function setLoginCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,                 // not readable by page JavaScript
    sameSite: "lax",                // not sent by other websites' forms (CSRF protection)
    secure: config.isProduction,    // HTTPS only on the live server
    maxAge: config.tokenHours * 60 * 60 * 1000,
    path: "/"
  });
}

function clearLoginCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

function readToken(req) {
  const header = req.get("authorization") || "";
  if (header.startsWith("Bearer ")) return header.slice(7);
  return req.cookies ? req.cookies[COOKIE_NAME] : undefined;
}

// Checks the token and loads the user from the database.
// (Loading from the database means a deleted user is locked out at once.)
async function authenticate(req, res, next) {
  const token = readToken(req);
  if (!token) return next(new HttpError(401, "Please log in."));

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(new HttpError(401, "Your session has expired. Please log in again."));
  }

  const user = await req.app.locals.db.get(
    "SELECT id, username, name, role FROM users WHERE id = ?", [Number(payload.sub)]);
  if (!user || user.role !== payload.role) {
    return next(new HttpError(401, "Your account no longer exists. Please log in again."));
  }
  req.user = { ...user, id: Number(user.id) };
  next();
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, "You do not have permission to do that."));
    }
    next();
  };
}

module.exports = { signToken, setLoginCookie, clearLoginCookie, authenticate, authorize };
