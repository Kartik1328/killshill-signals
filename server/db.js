const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'signals.db.json');

let db;

async function getDb() {
  if (db) return db;

  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const savedData = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const uint8 = new Uint8Array(savedData);
    db = new SQL.Database(uint8);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS signals (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      symbol       TEXT    NOT NULL,
      direction    TEXT    NOT NULL,
      entry_price  REAL    NOT NULL,
      stop_loss    REAL    NOT NULL,
      target_price REAL    NOT NULL,
      entry_time   TEXT    NOT NULL,
      expiry_time  TEXT    NOT NULL,
      status       TEXT    NOT NULL DEFAULT 'OPEN',
      realized_roi REAL,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );
  `);

  persist();
  return db;
}

function persist() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, JSON.stringify(Array.from(data)));
}

module.exports = { getDb, persist };