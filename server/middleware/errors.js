// ============================================================
// middleware/errors.js - one place that turns errors into
// JSON answers like { "error": "That username is already used." }
// ============================================================
const { log } = require("./logger");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Small checks for request bodies. They throw a 400 error with a clear message.
function requireText(value, field, max = 100) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new HttpError(400, field + " is required.");
  }
  const text = value.trim();
  if (text.length > max) throw new HttpError(400, field + " must be at most " + max + " characters.");
  return text;
}

function optionalPassword(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length < 4 || value.length > 72) {
    throw new HttpError(400, "Passwords must be 4 to 72 characters long.");
  }
  return value;
}

function requireId(value, field = "id") {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, "Invalid " + field + ".");
  return n;
}

function notFound(req, res, next) {
  next(new HttpError(404, "Not found: " + req.method + " " + req.originalUrl));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  let status = error.status || error.statusCode || 500;
  let message = error.message;

  // Broken JSON in the request body
  if (error.type === "entity.parse.failed") { status = 400; message = "The request body is not valid JSON."; }
  if (error.type === "entity.too.large") { status = 413; message = "The request is too large."; }

  if (status >= 500) {
    log("error", "Unhandled error", { method: req.method, path: req.originalUrl, error: error.stack || String(error) });
    message = "Something went wrong on the server. Please try again.";
  }
  res.status(status).json({ error: message });
}

module.exports = { HttpError, requireText, optionalPassword, requireId, notFound, errorHandler };
