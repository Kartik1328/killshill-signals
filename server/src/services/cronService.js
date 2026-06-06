const cron = require('node-cron');
const SignalModel = require('../models/Signal');
const { getPrices } = require('./binanceService');
const { resolveStatus, calculateRoi } = require('./signalService');

function startStatusCron() {
  cron.schedule('*/15 * * * * *', async () => {
    try {
      const openSignals = await SignalModel.findAllOpen();
      if (openSignals.length === 0) return;

      const symbols = openSignals.map(s => s.symbol);
      const priceMap = await getPrices(symbols);

      for (const signal of openSignals) {
        const currentPrice = priceMap[signal.symbol];
        if (currentPrice == null) continue;

        const resolution = resolveStatus(signal, currentPrice);
        if (resolution) {
          const roi = parseFloat(resolution.roi.toFixed(2));
          await SignalModel.updateStatus(signal.id, resolution.status, roi);
          console.log(`[cron] Signal ${signal.id} (${signal.symbol}) → ${resolution.status} | ROI: ${roi}%`);
        }
      }
    } catch (err) {
      console.error('[cron] Status update error:', err.message);
    }
  });

  console.log('[cron] Signal status cron started (every 15s)');
}

module.exports = { startStatusCron };