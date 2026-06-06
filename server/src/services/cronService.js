const cron = require('node-cron');
const SignalModel = require('../models/Signal');
const { getPrices } = require('./binanceService');
const { resolveStatus, calculateRoi } = require('./signalService');

/**
 * Runs every 15 seconds.
 * Fetches all OPEN signals, gets current prices in bulk,
 * then transitions any that hit target, stop loss, or expiry.
 */
function startStatusCron() {
  // Run every 15 seconds
  cron.schedule('*/15 * * * * *', async () => {
    try {
      const openSignals = SignalModel.findAllOpen();
      if (openSignals.length === 0) return;

      const symbols = openSignals.map(s => s.symbol);
      const priceMap = await getPrices(symbols);

      for (const signal of openSignals) {
        const currentPrice = priceMap[signal.symbol];
        if (currentPrice === null || currentPrice === undefined) {
          console.warn(`[cron] Could not fetch price for ${signal.symbol}, skipping signal ${signal.id}`);
          continue;
        }

        const resolution = resolveStatus(signal, currentPrice);
        if (resolution) {
          const roi = parseFloat(resolution.roi.toFixed(2));
          SignalModel.updateStatus(signal.id, resolution.status, roi);
          console.log(
            `[cron] Signal ${signal.id} (${signal.symbol}) → ${resolution.status} | ROI: ${roi}%`
          );
        }
      }
    } catch (err) {
      console.error('[cron] Status update error:', err.message);
    }
  });

  console.log('[cron] Signal status cron started (every 15s)');
}

module.exports = { startStatusCron };
