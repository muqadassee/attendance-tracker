// ============================================================
// app.js - builds the Express application.
//
//   /api/...   the REST API (JSON)
//   /...       the web pages in public/ (HTML, CSS, JavaScript)
//
// createApp(db) does not start listening, so the automated tests
// can use it with a throw-away database.
// ============================================================
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { requestLogger } = require("./middleware/logger");
const { notFound, errorHandler } = require("./middleware/errors");
const authRoutes = require("./routes/auth");
const { router: userRoutes } = require("./routes/users");
const courseRoutes = require("./routes/courses");
const adminRoutes = require("./routes/admin");

function createApp(db) {
  const app = express();
  app.locals.db = db;

  app.set("trust proxy", 1);          // the live server sits behind Render's proxy (HTTPS)
  app.disable("x-powered-by");

  // Security headers. The pages use onclick="..." and style="..." attributes,
  // so those are allowed; scripts may only come from this server.
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": ["'self'"],
        "script-src-attr": ["'unsafe-inline'"],
        "style-src": ["'self'", "'unsafe-inline'"],
        // only force HTTPS on the live server, not on http://localhost
        "upgrade-insecure-requests": process.env.NODE_ENV === "production" ? [] : null
      }
    }
  }));

  app.use(requestLogger);
  app.use(express.json({ limit: "5mb" }));
  app.use((req, res, next) => { if (req.body === undefined) req.body = {}; next(); }); // no body = empty object
  app.use(cookieParser());

  // ---------- API ----------
  // API answers are personal and change often: never let the browser cache them
  app.use("/api", (req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

  app.get("/api/health", async (req, res) => {
    await db.get("SELECT 1 AS ok");    // proves the database answers
    res.json({ status: "ok", database: db.dialect, time: new Date().toISOString() });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/courses", courseRoutes);
  app.use("/api", userRoutes);
  app.use("/api", adminRoutes);
  app.use("/api", notFound);           // unknown API paths answer 404 JSON

  // ---------- web pages ----------
  app.use(express.static(path.join(__dirname, "..", "public"), { extensions: ["html"] }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
