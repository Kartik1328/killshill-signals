import { useState, useEffect } from 'react';
import { api } from '../services/api';

function Stat({ label, value, className = '' }) {
  return (
    <div className="stat-item">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${className}`}>{value ?? '—'}</span>
    </div>
  );
}

export default function StatsCard() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.getStats().then(setStats).catch(() => {});
    const interval = setInterval(() => {
      api.getStats().then(setStats).catch(() => {});
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  if (!stats) return null;

  const winRateClass = stats.win_rate == null ? '' : stats.win_rate >= 50 ? 'roi-pos' : 'roi-neg';

  return (
    <div className="stats-card">
      <Stat label="Total Signals" value={stats.total} />
      <div className="stats-divider" />
      <Stat label="Open" value={stats.open} />
      <Stat label="Wins" value={stats.wins} className="roi-pos" />
      <Stat label="Losses" value={stats.losses} className="roi-neg" />
      <Stat label="Expired" value={stats.expired} />
      <div className="stats-divider" />
      <Stat
        label="Win Rate"
        value={stats.win_rate != null ? `${stats.win_rate}%` : null}
        className={winRateClass}
      />
      <Stat
        label="Avg Winner ROI"
        value={stats.avg_roi_winners != null ? `+${stats.avg_roi_winners}%` : null}
        className="roi-pos"
      />
      <Stat
        label="Avg Loser ROI"
        value={stats.avg_roi_losers != null ? `${stats.avg_roi_losers}%` : null}
        className="roi-neg"
      />
      <div className="stats-divider" />
      <Stat
        label="Total P&L"
        value={stats.total_pnl != null ? `${stats.total_pnl >= 0 ? '+' : ''}${stats.total_pnl}%` : null}
        className={stats.total_pnl >= 0 ? 'roi-pos' : 'roi-neg'}
      />
      <Stat label="Best Pair" value={stats.best_pair} />
    </div>
  );
}
