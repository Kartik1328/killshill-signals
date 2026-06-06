const db = require('../../db');

const SignalModel = {
  create(data) {
    const stmt = db.prepare(`
      INSERT INTO signals
        (symbol, direction, entry_price, stop_loss, target_price, entry_time, expiry_time, status)
      VALUES
        (@symbol, @direction, @entry_price, @stop_loss, @target_price, @entry_time, @expiry_time, 'OPEN')
    `);
    const result = stmt.run(data);
    return this.findById(result.lastInsertRowid);
  },

  findById(id) {
    return db.prepare('SELECT * FROM signals WHERE id = ?').get(id);
  },

  findAll() {
    return db.prepare('SELECT * FROM signals ORDER BY created_at DESC').all();
  },

  findAllOpen() {
    return db.prepare("SELECT * FROM signals WHERE status = 'OPEN'").all();
  },

  updateStatus(id, status, realizedRoi = null) {
    db.prepare(`
      UPDATE signals
      SET status = ?, realized_roi = ?
      WHERE id = ?
    `).run(status, realizedRoi, id);
  },

  delete(id) {
    const result = db.prepare('DELETE FROM signals WHERE id = ?').run(id);
    return result.changes > 0;
  },
};

module.exports = SignalModel;
