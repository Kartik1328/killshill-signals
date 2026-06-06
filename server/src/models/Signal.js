const { getDb, persist } = require('../../db');

function execToObjects(db, sql, params = []) {
  const result = db.exec(sql, params);
  if (result.length === 0) return [];
  const { columns, values } = result[0];
  return values.map(row => {
    const obj = {};
    columns.forEach((col, i) => { obj[col] = row[i]; });
    return obj;
  });
}

const SignalModel = {
  async create(data) {
    const db = await getDb();
    db.run(
      `INSERT INTO signals
        (symbol, direction, entry_price, stop_loss, target_price, entry_time, expiry_time, status)
       VALUES (?,?,?,?,?,?,?,'OPEN')`,
      [data.symbol, data.direction, data.entry_price, data.stop_loss,
       data.target_price, data.entry_time, data.expiry_time]
    );
    const id = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
    persist();
    return this.findById(id);
  },

  async findById(id) {
    const db = await getDb();
    const rows = execToObjects(db, 'SELECT * FROM signals WHERE id = ?', [id]);
    return rows[0] || null;
  },

  async findAll() {
    const db = await getDb();
    return execToObjects(db, 'SELECT * FROM signals ORDER BY created_at DESC');
  },

  async findAllOpen() {
    const db = await getDb();
    return execToObjects(db, "SELECT * FROM signals WHERE status = 'OPEN'");
  },

  async updateStatus(id, status, realizedRoi = null) {
    const db = await getDb();
    db.run('UPDATE signals SET status = ?, realized_roi = ? WHERE id = ?',
      [status, realizedRoi, id]);
    persist();
  },

  async delete(id) {
    const db = await getDb();
    db.run('DELETE FROM signals WHERE id = ?', [id]);
    persist();
    return true;
  },

  async getStats() {
    const db = await getDb();
    const summary = execToObjects(db, `
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'OPEN'         THEN 1 ELSE 0 END) as open_count,
        SUM(CASE WHEN status = 'TARGET_HIT'   THEN 1 ELSE 0 END) as wins,
        SUM(CASE WHEN status = 'STOPLOSS_HIT' THEN 1 ELSE 0 END) as losses,
        SUM(CASE WHEN status = 'EXPIRED'      THEN 1 ELSE 0 END) as expired,
        ROUND(AVG(CASE WHEN status = 'TARGET_HIT'   THEN realized_roi END), 2) as avg_roi_winners,
        ROUND(AVG(CASE WHEN status = 'STOPLOSS_HIT' THEN realized_roi END), 2) as avg_roi_losers,
        ROUND(SUM(COALESCE(realized_roi, 0)), 2) as total_pnl
      FROM signals
    `)[0];

    const bestPairRows = execToObjects(db, `
      SELECT symbol, COUNT(*) as wins
      FROM signals WHERE status = 'TARGET_HIT'
      GROUP BY symbol ORDER BY wins DESC LIMIT 1
    `);

    return { ...summary, best_pair: bestPairRows[0]?.symbol || null };
  },
};

module.exports = SignalModel;
