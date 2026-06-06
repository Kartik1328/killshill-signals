import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const STATUS_CLASS = {
  OPEN:         'status-open',
  TARGET_HIT:   'status-target',
  STOPLOSS_HIT: 'status-sl',
  EXPIRED:      'status-expired',
};

const STATUS_LABEL = {
  OPEN:         '● OPEN',
  TARGET_HIT:   '✓ TARGET HIT',
  STOPLOSS_HIT: '✗ STOP LOSS',
  EXPIRED:      '⏱ EXPIRED',
};

function formatPrice(n) {
  if (n == null) return '—';
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
}

function formatRoi(roi) {
  if (roi == null) return '—';
  const cls = roi >= 0 ? 'roi-pos' : 'roi-neg';
  return <span className={cls}>{roi >= 0 ? '+' : ''}{Number(roi).toFixed(2)}%</span>;
}

function formatTimeRemaining(ms) {
  if (!ms || ms <= 0) return 'Expired';
  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s}s`;
}

export default function SignalDashboard({ refreshTrigger }) {
  const [signals, setSignals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [countdown, setCountdown] = useState(15);

  const fetchSignals = useCallback(async () => {
    try {
      const data = await api.getAll();
      setSignals(data);
      setError(null);
      setLastRefresh(new Date());
      setCountdown(15);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-refresh every 15 seconds
  useEffect(() => {
    fetchSignals();
    const interval = setInterval(fetchSignals, 15000);
    return () => clearInterval(interval);
  }, [fetchSignals]);

  // Countdown timer
  useEffect(() => {
    const tick = setInterval(() => {
      setCountdown(c => (c <= 1 ? 15 : c - 1));
    }, 1000);
    return () => clearInterval(tick);
  }, [lastRefresh]);

  // Re-fetch when a new signal is created
  useEffect(() => {
    if (refreshTrigger) fetchSignals();
  }, [refreshTrigger, fetchSignals]);

  async function handleDelete(id) {
    if (!confirm('Delete this signal?')) return;
    try {
      await api.delete(id);
      setSignals(s => s.filter(sig => sig.id !== id));
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h2>Signal Dashboard</h2>
        <div className="refresh-info">
          <span className="countdown-badge">↻ {countdown}s</span>
          {lastRefresh && (
            <span className="last-refresh">
              Last updated: {lastRefresh.toLocaleTimeString()}
            </span>
          )}
          <button className="refresh-btn" onClick={fetchSignals}>Refresh Now</button>
        </div>
      </div>

      {error && <div className="error-banner">⚠ {error}</div>}

      {loading ? (
        <div className="loading">Loading signals...</div>
      ) : signals.length === 0 ? (
        <div className="empty-state">
          <p>No signals yet. Create your first signal above.</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="signal-table">
            <thead>
              <tr>
                <th>Pair</th>
                <th>Dir</th>
                <th>Entry</th>
                <th>Target</th>
                <th>Stop Loss</th>
                <th>Current Price</th>
                <th>Status</th>
                <th>ROI</th>
                <th>R:R</th>
                <th>Expires In</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {signals.map(sig => (
                <tr key={sig.id} className={sig.status !== 'OPEN' ? 'row-resolved' : ''}>
                  <td className="symbol-cell">{sig.symbol}</td>
                  <td>
                    <span className={`dir-badge ${sig.direction.toLowerCase()}`}>
                      {sig.direction}
                    </span>
                  </td>
                  <td>{formatPrice(sig.entry_price)}</td>
                  <td className="target-price">{formatPrice(sig.target_price)}</td>
                  <td className="sl-price">{formatPrice(sig.stop_loss)}</td>
                  <td className="current-price">
                    {sig.current_price != null ? formatPrice(sig.current_price) : (
                      <span className="price-loading">fetching…</span>
                    )}
                  </td>
                  <td>
                    <span className={`status-badge ${STATUS_CLASS[sig.status]}`}>
                      {STATUS_LABEL[sig.status]}
                    </span>
                  </td>
                  <td>{formatRoi(sig.live_roi)}</td>
                  <td className="rr-ratio">
                    {sig.rr_ratio != null ? `1 : ${sig.rr_ratio}` : '—'}
                  </td>
                  <td className="time-remaining">
                    {sig.status === 'OPEN'
                      ? formatTimeRemaining(sig.time_remaining_ms)
                      : '—'}
                  </td>
                  <td>
                    <button
                      className="delete-btn"
                      onClick={() => handleDelete(sig.id)}
                      title="Delete signal"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
