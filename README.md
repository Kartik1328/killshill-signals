# KillShill — Trading Signal Tracker

A full-stack trading signal tracking application with live Binance price integration, automated status transitions, a real-time dashboard, and signal performance analytics.

---

## Tech Stack

| Layer    | Technology                               |
|----------|------------------------------------------|
| Backend  | Node.js 18+, Express.js                  |
| Database | SQLite via `sql.js` (WebAssembly)        |
| Cron     | `node-cron` — 15s background polling     |
| Frontend | React 18 + Vite                          |
| Prices   | Binance Public REST API (no key needed)  |

---

## Setup Instructions

### Prerequisites
- Node.js 18 or higher
- npm 9+

### 1. Clone & Install

```bash
git clone <your-repo-url>
cd killshill-signals

# Install all dependencies (server + client)
npm run install:all
```

### 2. Run Both Together (Recommended)

```bash
npm run dev
```

This starts both servers concurrently:
- **Backend** → `http://localhost:5001`
- **Frontend** → `http://localhost:3000`

Vite proxies all `/api/*` requests to the backend automatically.

### 3. Run Separately

```bash
# Terminal 1 — backend
npm run server

# Terminal 2 — frontend
npm run client
```

### Database Setup

No setup required. On first start, the server automatically:
1. Creates an in-memory SQLite database via `sql.js`
2. Runs the `CREATE TABLE IF NOT EXISTS` migration
3. Persists the database to `server/signals.db.json`

On every subsequent restart it loads from that file. To reset the database, delete `server/signals.db.json`.

---

## API Documentation

Base URL: `http://localhost:5001/api`

---

### `POST /api/signals` — Create Signal

**Request Body:**
```json
{
  "symbol":       "BTCUSDT",
  "direction":    "BUY",
  "entry_price":  65000,
  "stop_loss":    63000,
  "target_price": 68000,
  "entry_time":   "2026-06-06T10:00:00.000Z",
  "expiry_time":  "2026-06-07T10:00:00.000Z"
}
```

**Validation Rules:**
- `direction` must be `BUY` or `SELL`
- BUY: `stop_loss < entry_price < target_price`
- SELL: `target_price < entry_price < stop_loss`
- `entry_time` cannot be more than 24 hours in the past
- `expiry_time` must be after `entry_time`

**Response `201`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "symbol": "BTCUSDT",
    "direction": "BUY",
    "entry_price": 65000,
    "stop_loss": 63000,
    "target_price": 68000,
    "entry_time": "2026-06-06T10:00:00.000Z",
    "expiry_time": "2026-06-07T10:00:00.000Z",
    "status": "OPEN",
    "realized_roi": null,
    "created_at": "2026-06-06 10:00:00"
  }
}
```

**Response `400` (validation failure):**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    "BUY signal: stop_loss must be less than entry_price"
  ]
}
```

---

### `GET /api/signals` — List All Signals

Returns all signals enriched with live Binance prices, calculated live ROI, Risk:Reward ratio, and time remaining until expiry.

**Response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "symbol": "BTCUSDT",
      "direction": "BUY",
      "entry_price": 65000,
      "stop_loss": 63000,
      "target_price": 68000,
      "status": "OPEN",
      "realized_roi": null,
      "current_price": 66200.50,
      "live_roi": 1.85,
      "rr_ratio": 1.5,
      "time_remaining_ms": 82340000
    }
  ]
}
```

---

### `GET /api/signals/:id` — Get Signal by ID

Same enrichment as the list endpoint, for a single signal.

**Response `404`:**
```json
{ "success": false, "message": "Signal not found" }
```

---

### `GET /api/signals/:id/status` — Live Status Check

Fetches the current Binance price, evaluates status transition logic, persists any change, and returns the live snapshot.

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "symbol": "BTCUSDT",
    "status": "TARGET_HIT",
    "current_price": 68150.00,
    "live_roi": 4.85,
    "direction": "BUY",
    "entry_price": 65000,
    "target_price": 68000,
    "stop_loss": 63000,
    "expiry_time": "2026-06-07T10:00:00.000Z",
    "time_remaining_ms": 0
  }
}
```

---

### `DELETE /api/signals/:id` — Delete Signal

**Response `200`:**
```json
{ "success": true, "message": "Signal deleted" }
```

**Response `404`:**
```json
{ "success": false, "message": "Signal not found" }
```

---

### `GET /api/signals/stats` — Performance Analytics

Returns aggregated performance metrics across all signals. This is a non-CRUD endpoint — it runs aggregate SQL queries to compute win rate, average ROI by outcome, total P&L, and best-performing pair.

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "total": 10,
    "open": 3,
    "wins": 4,
    "losses": 2,
    "expired": 1,
    "win_rate": 66.7,
    "avg_roi_winners": 12.40,
    "avg_roi_losers": -4.20,
    "total_pnl": 41.20,
    "best_pair": "ETHUSDT"
  }
}
```

---

## Database Schema

```sql
CREATE TABLE signals (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol       TEXT    NOT NULL,
  direction    TEXT    NOT NULL,          -- 'BUY' | 'SELL'
  entry_price  REAL    NOT NULL,
  stop_loss    REAL    NOT NULL,
  target_price REAL    NOT NULL,
  entry_time   TEXT    NOT NULL,
  expiry_time  TEXT    NOT NULL,
  status       TEXT    NOT NULL DEFAULT 'OPEN',  -- 'OPEN' | 'TARGET_HIT' | 'STOPLOSS_HIT' | 'EXPIRED'
  realized_roi REAL,                             -- NULL until resolved
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
```

`realized_roi` is nullable by design — it is only set at the moment of resolution (target hit, stop loss hit, or expiry), captured at the trigger price, not the live price.

---

## Architecture

```
killshill-signals/
├── package.json                      Root — concurrently scripts
├── server/
│   ├── index.js                      Entry point: starts Express + cron
│   ├── db.js                         sql.js init, schema creation, persist()
│   └── src/
│       ├── app.js                    Express app, CORS, routes, error handler
│       ├── routes/
│       │   └── signalRoutes.js       Route definitions
│       ├── controllers/
│       │   └── signalController.js   HTTP layer — parse req, call service, send res
│       ├── services/
│       │   ├── signalService.js      Business logic: validation, ROI, status, stats
│       │   ├── binanceService.js     Binance REST client with 5s in-memory cache
│       │   └── cronService.js        15s cron — auto-resolves OPEN signals
│       ├── models/
│       │   └── Signal.js             All DB queries via sql.js exec()
│       └── middlewares/
│           └── errorHandler.js       Global error handler with statusCode support
└── client/
    └── src/
        ├── App.jsx                   Root layout
        ├── App.css                   Dark trading theme (CSS variables)
        ├── components/
        │   ├── CreateSignalForm.jsx  Form with client-side + server-side validation
        │   ├── SignalDashboard.jsx   Auto-refresh table with live prices
        │   └── StatsCard.jsx         Analytics bar — win rate, P&L, best pair
        └── services/
            └── api.js                Fetch wrapper for all API calls
```

---

## Architecture Explanation

### Request Flow

```
Browser → Vite Proxy (/api/*) → Express Router → Controller → Service → Model → sql.js (in-memory SQLite)
                                                                       ↓
                                                              Binance REST API
```

Every layer has a single responsibility:
- **Controller** — only reads `req`, calls the service, writes `res`
- **Service** — owns all business logic (validation, ROI calculation, status resolution)
- **Model** — only runs SQL queries, returns plain objects
- **db.js** — manages the single sql.js instance and disk persistence

### Database Persistence

`sql.js` runs SQLite entirely in WebAssembly inside Node.js — no separate database process. After every write operation (`INSERT`, `UPDATE`, `DELETE`), `persist()` exports the in-memory database to `signals.db.json` as a JSON array of bytes. On server restart, `getDb()` reads that file and reconstructs the exact database state.

### Live Price Flow

```
GET /api/signals
  └─ getAllSignals()
       ├─ SignalModel.findAll()              — read all rows from SQLite
       ├─ getPrices([...unique symbols])     — Binance /ticker/price in parallel
       │    └─ Promise.allSettled()          — one failed symbol won't crash the rest
       └─ map each signal with:
            current_price, live_roi (2dp), rr_ratio, time_remaining_ms
```

Prices are cached in memory for 5 seconds per symbol to avoid Binance rate limits when multiple signals share the same pair.

### Background Status Resolution (Cron)

```
Every 15 seconds:
  1. SELECT all signals WHERE status = 'OPEN'
  2. Batch-fetch live prices from Binance
  3. For each signal → resolveStatus(signal, currentPrice)
     ├─ BUY + price >= target  → TARGET_HIT
     ├─ BUY + price <= stop    → STOPLOSS_HIT
     ├─ SELL + price <= target → TARGET_HIT
     ├─ SELL + price >= stop   → STOPLOSS_HIT
     └─ now >= expiry          → EXPIRED
  4. If resolved → UPDATE status + realized_roi in SQLite → persist()
```

Once a signal leaves `OPEN` it is permanently excluded from cron evaluation. Expiry is checked last — a signal that hits its target before expiry resolves as `TARGET_HIT`, not `EXPIRED`.

### Beyond Basic CRUD

| Feature | Where | Why it matters |
|---|---|---|
| Auto status resolution | `cronService.js` | Signals update without any user action |
| Direction-aware validation | `signalService.js` | BUY/SELL have opposite price logic |
| Parallel Binance fetching | `binanceService.js` | Efficient batch price retrieval |
| 5s price cache | `binanceService.js` | Prevents Binance rate limiting |
| Performance analytics | `GET /api/signals/stats` | Aggregate win rate, P&L, best pair |
| Risk:Reward ratio | `signalService.js` | Real trading metric per signal |
| Expiry-safe resolution | `resolveStatus()` | Expired signals never change state |

---

## Beyond Basic CRUD

The assignment specifically asks to think beyond CRUD. Here is every feature that goes beyond simple store-and-retrieve, and why it was built that way.

---

### 1. Automated Background Status Resolution (Cron Engine)

Most applications require a user action to update data. This system resolves signals **automatically** in the background — no user involvement needed.

Every 15 seconds, `cronService.js` runs a background job that:
- Fetches all `OPEN` signals from the DB
- Batch-fetches live prices from Binance for all unique symbols in parallel
- Runs `resolveStatus()` on each signal
- Writes `TARGET_HIT`, `STOPLOSS_HIT`, or `EXPIRED` directly to SQLite with the locked `realized_roi`

This means a signal can go from OPEN → TARGET_HIT while the user is asleep, and they'll see the correct resolved state when they come back.

---

### 2. Direction-Aware Business Logic

A naïve implementation would validate prices the same way for BUY and SELL. This app treats them as fundamentally different instruments:

| | BUY | SELL |
|---|---|---|
| Stop Loss | Below entry (limits downside) | Above entry (limits upside loss) |
| Target | Above entry (profit above) | Below entry (profit below) |
| Target Hit | `current >= target` | `current <= target` |
| Stop Hit | `current <= stop` | `current >= stop` |
| ROI | `(current - entry) / entry × 100` | `(entry - current) / entry × 100` |

This logic lives in `signalService.js` — entirely decoupled from the HTTP layer.

---

### 3. Performance Analytics API (`GET /api/signals/stats`)

A dedicated endpoint that runs aggregate SQL to compute cross-signal intelligence:

```sql
SELECT
  COUNT(*) as total,
  SUM(CASE WHEN status = 'TARGET_HIT'   THEN 1 ELSE 0 END) as wins,
  SUM(CASE WHEN status = 'STOPLOSS_HIT' THEN 1 ELSE 0 END) as losses,
  ROUND(AVG(CASE WHEN status = 'TARGET_HIT'   THEN realized_roi END), 2) as avg_roi_winners,
  ROUND(AVG(CASE WHEN status = 'STOPLOSS_HIT' THEN realized_roi END), 2) as avg_roi_losers,
  ROUND(SUM(COALESCE(realized_roi, 0)), 2) as total_pnl
FROM signals
```

Returns: win rate %, average winner/loser ROI, total P&L, and best-performing pair. This is not derivable from individual signal reads — it requires aggregation.

---

### 4. Risk:Reward Ratio Per Signal

Every signal response includes a computed `rr_ratio`:

```
R:R = |target_price - entry_price| / |entry_price - stop_loss|
```

A ratio of `1:2` means for every $1 at risk, the trader is targeting $2 in profit. This is a standard risk management metric used by professional traders and is displayed per-row on the dashboard.

---

### 5. Smart Binance Price Caching

When `GET /api/signals` is called with 10 signals on 3 unique pairs, a naïve implementation hits Binance 10 times. This implementation:
- Deduplicates symbols before fetching
- Fetches all unique symbols in parallel via `Promise.allSettled`
- Caches each price for 5 seconds in memory
- If one symbol fails (invalid pair, rate limit), the rest still return — no full-request failure

---

### 6. Expiry-Safe Status Locking

Expiry is checked **last** in `resolveStatus()`, after price checks. This ensures:
- A signal that hits its target 1 minute before expiry → `TARGET_HIT` (not `EXPIRED`)
- Once any terminal status is set, the signal is **excluded from all future cron runs** via `WHERE status = 'OPEN'`
- `realized_roi` is locked at the trigger price (e.g. exactly `target_price`), not the cron tick's live price

---

### 7. Stats Card on Dashboard (Frontend Intelligence)

The dashboard isn't just a table — it shows a live analytics bar above the signals that displays win rate, total P&L, average ROI by outcome, and best pair. This refreshes every 15 seconds in sync with the signal table, giving a portfolio-level view, not just individual signal tracking.

---

## Status Transition Table

| Direction | Condition | Status |
|-----------|-----------|--------|
| BUY | `current_price >= target_price` | `TARGET_HIT` |
| BUY | `current_price <= stop_loss` | `STOPLOSS_HIT` |
| SELL | `current_price <= target_price` | `TARGET_HIT` |
| SELL | `current_price >= stop_loss` | `STOPLOSS_HIT` |
| Any | `now >= expiry_time` (checked last) | `EXPIRED` |
| Any | Already resolved | *(no change — excluded from cron)* |

## ROI Formulas

```
BUY  ROI = (current_price - entry_price) / entry_price × 100
SELL ROI = (entry_price - current_price) / entry_price × 100

Risk:Reward = |target_price - entry_price| / |entry_price - stop_loss|
```

`realized_roi` is locked at the trigger price (e.g. exactly `target_price` for `TARGET_HIT`), not the live price at the time of the cron tick.
