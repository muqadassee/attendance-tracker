// ============================================================
// index.js - starts the server:  npm start
// ============================================================
const config = require("./config");
const { openDatabase } = require("./db");
const { seed } = require("./db/seed");
const { createApp } = require("./app");
const { log } = require("./middleware/logger");

async function main() {
  const db = await openDatabase(config);
  await seed(db, config);

  const app = createApp(db);
  const server = app.listen(config.port, () => {
    log("info", "Server started", {
      url: "http://localhost:" + config.port,
      database: db.dialect,
      mode: config.isProduction ? "production" : "development"
    });
  });

  // Close cleanly when the host stops the app
  const stop = () => {
    log("info", "Shutting down");
    server.close(() => db.close().finally(() => process.exit(0)));
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

main().catch((error) => {
  log("error", "Could not start the server", { error: error.stack || String(error) });
  process.exit(1);
});
