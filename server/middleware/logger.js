// ============================================================
// middleware/logger.js - structured logs (one JSON line each).
// Hosting platforms like Render show these lines in their
// "Logs" tab, so every request can be traced:
// {"time":"...","level":"info","msg":"request","method":"GET",
//  "path":"/api/data","status":200,"ms":4,"user":"lecturer"}
// ============================================================
const crypto = require("crypto");
const config = require("../config");

function log(level, msg, fields = {}) {
  if (!config.requestLogs && level !== "error") return;
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, ...fields });
  if (level === "error") console.error(line);
  else console.log(line);
}

function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  // A request id, also sent back in the X-Request-Id header, to match a
  // browser error with the server log line
  req.id = crypto.randomUUID();
  res.set("X-Request-Id", req.id);

  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    log(res.statusCode >= 500 ? "error" : "info", "request", {
      id: req.id,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      ms: Math.round(ms * 10) / 10,
      user: req.user ? req.user.username : undefined
    });
  });
  next();
}

module.exports = { log, requestLogger };
