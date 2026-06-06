const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'signals.db');

const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create signals table
db.exec(`
  CREATE TABLE IF NOT EXISTS signals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol      TEXT    NOT NULL,
    direction   TEXT    NOT NULL CHECK(direction IN ('BUY', 'SELL')),
    entry_price REAL    NOT NULL,
    stop_loss   REAL    NOT NULL,
    target_price REAL   NOT NULL,
    entry_time  TEXT    NOT NULL,
    expiry_time TEXT    NOT NULL,
    status      TEXT    NOT NULL DEFAULT 'OPEN'
                        CHECK(status IN ('OPEN', 'TARGET_HIT', 'STOPLOSS_HIT', 'EXPIRED')),
    realized_roi REAL,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`);

module.exports = db;
