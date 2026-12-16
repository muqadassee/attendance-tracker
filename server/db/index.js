// ============================================================
// db/index.js - a small database layer that works with BOTH
//   * PostgreSQL (production, when DATABASE_URL is set), and
//   * SQLite      (local development and automated tests).
//
// Every query is written once with "?" placeholders. For
// PostgreSQL they are turned into $1, $2, ... automatically.
//
// The rest of the app only uses these async functions:
//   db.all(sql, params)   -> array of rows
//   db.get(sql, params)   -> first row or null
//   db.run(sql, params)   -> { changes }
//   db.transaction(async (tx) => { ...same functions on tx... })
// ============================================================
const fs = require("fs");
const path = require("path");
const { schemaFor } = require("./schema");

// ---------- SQLite (built into Node.js 22.13+) ----------
function openSqlite(file) {
  const { DatabaseSync } = require("node:sqlite");
  if (file !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const raw = new DatabaseSync(file);
  raw.exec("PRAGMA foreign_keys = ON;");
  raw.exec("PRAGMA journal_mode = WAL;");

  // node:sqlite does not accept undefined, so turn it into null
  const clean = (params) => (params || []).map((p) => (p === undefined ? null : p));

  const runner = {
    dialect: "sqlite",
    async all(sql, params) { return raw.prepare(sql).all(...clean(params)); },
    async get(sql, params) { return raw.prepare(sql).get(...clean(params)) || null; },
    async run(sql, params) {
      const result = raw.prepare(sql).run(...clean(params));
      return { changes: Number(result.changes) };
    },
    async exec(sql) { raw.exec(sql); }
  };

  return {
    ...runner,
    async transaction(work) {
      raw.exec("BEGIN");
      try {
        const result = await work(runner);
        raw.exec("COMMIT");
        return result;
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
    async close() { raw.close(); }
  };
}

// ---------- PostgreSQL ----------
function toPg(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => "$" + (++n));
}

function openPostgres(url) {
  const { Pool } = require("pg");
  const needsSsl = !/localhost|127\.0\.0\.1/.test(url) && process.env.PGSSL !== "false";
  const pool = new Pool({
    connectionString: url,
    ssl: needsSsl ? { rejectUnauthorized: false } : false,
    max: 5
  });

  const makeRunner = (client) => ({
    dialect: "postgres",
    async all(sql, params) { return (await client.query(toPg(sql), params || [])).rows; },
    async get(sql, params) { return (await client.query(toPg(sql), params || [])).rows[0] || null; },
    async run(sql, params) { return { changes: (await client.query(toPg(sql), params || [])).rowCount }; },
    async exec(sql) { await client.query(sql); }
  });

  return {
    ...makeRunner(pool),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work(makeRunner(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    async close() { await pool.end(); }
  };
}

// Opens the database and makes sure all the tables exist
async function openDatabase({ databaseUrl, sqliteFile }) {
  const db = databaseUrl ? openPostgres(databaseUrl) : openSqlite(sqliteFile);
  await db.exec(schemaFor(db.dialect));
  return db;
}

module.exports = { openDatabase };
