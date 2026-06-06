const SignalModel = require('../models/Signal');
const { getCurrentPrice, getPrices } = require('./binanceService');

/**
 * Direction-aware validation rules.
 * BUY:  stop_loss < entry_price < target_price
 * SELL: target_price < entry_price < stop_loss
 */
function validateSignalPrices(direction, entryPrice, stopLoss, targetPrice) {
  const errors = [];

  if (direction === 'BUY') {
    if (stopLoss >= entryPrice) {
      errors.push('BUY signal: stop_loss must be less than entry_price');
    }
    if (targetPrice <= entryPrice) {
      errors.push('BUY signal: target_price must be greater than entry_price');
    }
  } else if (direction === 'SELL') {
    if (stopLoss <= entryPrice) {
      errors.push('SELL signal: stop_loss must be greater than entry_price');
    }
    if (targetPrice >= entryPrice) {
      errors.push('SELL signal: target_price must be less than entry_price');
    }
  }

  return errors;
}

/**
 * Validate all fields for signal creation.
 * Returns array of error strings (empty = valid).
 */
function validateCreateSignal(body) {
  const errors = [];
  const { symbol, direction, entry_price, stop_loss, target_price, entry_time, expiry_time } = body;

  if (!symbol || typeof symbol !== 'string' || symbol.trim() === '') {
    errors.push('symbol is required');
  }
  if (!['BUY', 'SELL'].includes(direction)) {
    errors.push('direction must be BUY or SELL');
  }

  const ep = parseFloat(entry_price);
  const sl = parseFloat(stop_loss);
  const tp = parseFloat(target_price);

  if (isNaN(ep) || ep <= 0) errors.push('entry_price must be a positive number');
  if (isNaN(sl) || sl <= 0) errors.push('stop_loss must be a positive number');
  if (isNaN(tp) || tp <= 0) errors.push('target_price must be a positive number');

  if (!entry_time) {
    errors.push('entry_time is required');
  } else {
    const entryMs = new Date(entry_time).getTime();
    const nowMs = Date.now();
    const twentyFourHrsAgo = nowMs - 24 * 60 * 60 * 1000;

    if (isNaN(entryMs)) {
      errors.push('entry_time is not a valid datetime');
    } else if (entryMs < twentyFourHrsAgo) {
      errors.push('entry_time cannot be more than 24 hours in the past');
    }
  }

  if (!expiry_time) {
    errors.push('expiry_time is required');
  } else {
    const expiryMs = new Date(expiry_time).getTime();
    const entryMs = new Date(entry_time).getTime();
    if (isNaN(expiryMs)) {
      errors.push('expiry_time is not a valid datetime');
    } else if (!isNaN(entryMs) && expiryMs <= entryMs) {
      errors.push('expiry_time must be after entry_time');
    }
  }

  // Only validate price logic if all three prices are valid numbers
  if (!isNaN(ep) && !isNaN(sl) && !isNaN(tp) && ['BUY', 'SELL'].includes(direction)) {
    const priceErrors = validateSignalPrices(direction, ep, sl, tp);
    errors.push(...priceErrors);
  }

  return errors;
}

function calculateRR(direction, entryPrice, stopLoss, targetPrice) {
  const reward = Math.abs(targetPrice - entryPrice);
  const risk   = Math.abs(entryPrice - stopLoss);
  if (risk === 0) return null;
  return parseFloat((reward / risk).toFixed(2));
}

/**
 * Calculate ROI based on direction.
 * BUY:  (current - entry) / entry * 100
 * SELL: (entry - current) / entry * 100
 */
function calculateRoi(direction, entryPrice, currentPrice) {
  if (direction === 'BUY') {
    return ((currentPrice - entryPrice) / entryPrice) * 100;
  }
  return ((entryPrice - currentPrice) / entryPrice) * 100;
}

/**
 * Determine new status for a signal given the current live price.
 * Returns { status, roi } or null if no change needed.
 */
function resolveStatus(signal, currentPrice) {
  const { direction, entry_price, stop_loss, target_price, expiry_time } = signal;

  const isExpired = new Date(expiry_time).getTime() <= Date.now();

  if (direction === 'BUY') {
    if (currentPrice >= target_price) {
      return { status: 'TARGET_HIT', roi: calculateRoi(direction, entry_price, target_price) };
    }
    if (currentPrice <= stop_loss) {
      return { status: 'STOPLOSS_HIT', roi: calculateRoi(direction, entry_price, stop_loss) };
    }
  } else {
    if (currentPrice <= target_price) {
      return { status: 'TARGET_HIT', roi: calculateRoi(direction, entry_price, target_price) };
    }
    if (currentPrice >= stop_loss) {
      return { status: 'STOPLOSS_HIT', roi: calculateRoi(direction, entry_price, stop_loss) };
    }
  }

  if (isExpired) {
    return { status: 'EXPIRED', roi: calculateRoi(direction, entry_price, currentPrice) };
  }

  return null;
}

// ─── Service Methods ────────────────────────────────────────────────────────

async function createSignal(body) {
  const errors = validateCreateSignal(body);
  if (errors.length > 0) {
    const err = new Error('Validation failed');
    err.statusCode = 400;
    err.errors = errors;
    throw err;
  }

  const signal = await SignalModel.create({
    symbol: body.symbol.toUpperCase().trim(),
    direction: body.direction,
    entry_price: parseFloat(body.entry_price),
    stop_loss: parseFloat(body.stop_loss),
    target_price: parseFloat(body.target_price),
    entry_time: new Date(body.entry_time).toISOString(),
    expiry_time: new Date(body.expiry_time).toISOString(),
  });

  return signal;
}

async function getAllSignals() {
  const signals = await SignalModel.findAll();

  if (signals.length === 0) return [];

  // Fetch live prices for all unique symbols in parallel
  const symbols = signals.map(s => s.symbol);
  const priceMap = await getPrices(symbols);

  return signals.map(signal => {
    const currentPrice = priceMap[signal.symbol] ?? null;
    const roi = currentPrice !== null
      ? parseFloat(calculateRoi(signal.direction, signal.entry_price, currentPrice).toFixed(2))
      : null;

    const now = Date.now();
    const expiryMs = new Date(signal.expiry_time).getTime();
    const timeRemaining = Math.max(0, expiryMs - now);
    const rr_ratio = calculateRR(signal.direction, signal.entry_price, signal.stop_loss, signal.target_price);

    return {
      ...signal,
      current_price: currentPrice,
      live_roi: roi,
      time_remaining_ms: timeRemaining,
      rr_ratio,
    };
  });
}

async function getSignalById(id) {
  const signal = await SignalModel.findById(id);
  if (!signal) {
    const err = new Error('Signal not found');
    err.statusCode = 404;
    throw err;
  }

  const currentPrice = await getCurrentPrice(signal.symbol).catch(() => null);
  const roi = currentPrice !== null
    ? parseFloat(calculateRoi(signal.direction, signal.entry_price, currentPrice).toFixed(2))
    : null;

  const expiryMs = new Date(signal.expiry_time).getTime();
  const timeRemaining = Math.max(0, expiryMs - Date.now());

  const rr_ratio = calculateRR(signal.direction, signal.entry_price, signal.stop_loss, signal.target_price);

  return {
    ...signal,
    current_price: currentPrice,
    live_roi: roi,
    time_remaining_ms: timeRemaining,
    rr_ratio,
  };
}

async function getLiveStatus(id) {
  const signal = await SignalModel.findById(id);
  if (!signal) {
    const err = new Error('Signal not found');
    err.statusCode = 404;
    throw err;
  }

  const currentPrice = await getCurrentPrice(signal.symbol);
  const roi = parseFloat(calculateRoi(signal.direction, signal.entry_price, currentPrice).toFixed(2));

  // Only compute live status for OPEN signals — expired signals stay fixed
  let computedStatus = signal.status;
  if (signal.status === 'OPEN') {
    const resolution = resolveStatus(signal, currentPrice);
    if (resolution) {
      computedStatus = resolution.status;
      SignalModel.updateStatus(id, resolution.status, parseFloat(resolution.roi.toFixed(2)));
    }
  }

  return {
    id: signal.id,
    symbol: signal.symbol,
    status: computedStatus,
    current_price: currentPrice,
    live_roi: roi,
    direction: signal.direction,
    entry_price: signal.entry_price,
    target_price: signal.target_price,
    stop_loss: signal.stop_loss,
    expiry_time: signal.expiry_time,
    time_remaining_ms: Math.max(0, new Date(signal.expiry_time).getTime() - Date.now()),
  };
}

async function deleteSignal(id) {
  const signal = await SignalModel.findById(id);
  if (!signal) {
    const err = new Error('Signal not found');
    err.statusCode = 404;
    throw err;
  }
  await SignalModel.delete(id);
}

async function getStats() {
  const raw = await SignalModel.getStats();
  const wins = raw.wins || 0;
  const losses = raw.losses || 0;
  const resolved = wins + losses;
  const win_rate = resolved > 0 ? parseFloat((wins / resolved * 100).toFixed(1)) : null;

  return {
    total:            raw.total || 0,
    open:             raw.open_count || 0,
    wins,
    losses,
    expired:          raw.expired || 0,
    win_rate,
    avg_roi_winners:  raw.avg_roi_winners,
    avg_roi_losers:   raw.avg_roi_losers,
    total_pnl:        raw.total_pnl || 0,
    best_pair:        raw.best_pair || null,
  };
}

module.exports = {
  createSignal,
  getAllSignals,
  getSignalById,
  getLiveStatus,
  deleteSignal,
  getStats,
  resolveStatus,
  calculateRoi,
};
