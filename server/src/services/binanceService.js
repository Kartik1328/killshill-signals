const BINANCE_BASE = 'https://api.binance.com/api/v3';

// Simple in-memory cache: { symbol -> { price, fetchedAt } }
const priceCache = new Map();
const CACHE_TTL_MS = 5000; // 5 seconds

/**
 * Fetch current price for a symbol from Binance.
 * Falls back to cached value if within TTL to avoid rate limits.
 * @param {string} symbol - e.g. "BTCUSDT"
 * @returns {Promise<number>} current price
 */
async function getCurrentPrice(symbol) {
  const cached = priceCache.get(symbol);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.price;
  }

  const url = `${BINANCE_BASE}/ticker/price?symbol=${symbol.toUpperCase()}`;
  const response = await fetch(url);

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Binance API error for ${symbol}: ${response.status} - ${body}`);
  }

  const data = await response.json();
  const price = parseFloat(data.price);

  priceCache.set(symbol, { price, fetchedAt: Date.now() });
  return price;
}

/**
 * Fetch prices for multiple symbols in parallel.
 * Returns a map: { symbol -> price | null }
 */
async function getPrices(symbols) {
  const unique = [...new Set(symbols.map(s => s.toUpperCase()))];
  const results = await Promise.allSettled(unique.map(s => getCurrentPrice(s)));

  const map = {};
  unique.forEach((symbol, i) => {
    map[symbol] = results[i].status === 'fulfilled' ? results[i].value : null;
  });
  return map;
}

module.exports = { getCurrentPrice, getPrices };
