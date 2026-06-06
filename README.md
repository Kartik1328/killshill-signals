# KillShill — Trading Signal Tracker

A full-stack trading signal tracking application with live Binance price integration, automated status transitions, and a real-time dashboard.

---

## Tech Stack

| Layer    | Technology                          |
|----------|-------------------------------------|
| Backend  | Node.js 18+, Express.js             |
| Database | SQLite via `better-sqlite3`         |
| Cron     | `node-cron` (15s polling interval)  |
| Frontend | React 18 + Vite                     |
| Prices   | Binance Public REST API             |

---

## Setup Instructions

### Prerequisites
- Node.js 18 or higher
- npm 9+

### 1. Clone & Install

```bash
git clone <your-repo-url>
cd killshill-signals

# Install all dependencies
cd server && npm install
cd ../client && npm install
```

### 2. Run the Backend

```bash
cd server
npm run dev          # uses nodemon for hot-reload
# or
npm start            # production mode
```

Server starts on **http://localhost:5000**

The SQLite database (`signals.db`) is auto-created on first start. No migrations needed.

### 3. Run the Frontend

```bash
cd client
npm run dev
```

Client starts on **http://localhost:3000**

Vite proxies `/api/*` requests to `localhost:5000` automatically.

---

## API Documentation

Base URL: `http://localhost:5000/api`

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
  "data": { "id": 1, "symbol": "BTCUSDT", "status": "OPEN", ... }
}
```

**Response `400` (validation failure):**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": ["BUY signal: stop_loss must be less than entry_price"]
}
```

---

### `GET /api/signals` — List All Signals

Returns all signals enriched with live Binance prices and calculated ROI.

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
      "current_price": 66200.50,
      "live_roi": 1.85,
      "time_remaining_ms": 82340000,
      "realized_roi": null,
      ...
    }
  ]
}
```

---

### `GET /api/signals/:id` — Get Signal by ID

Same enrichment as list endpoint but for a single signal.

**Response `404`:**
```json
{ "success": false, "message": "Signal not found" }
```

---

### `GET /api/signals/:id/status` — Live Status Check

Fetches current Binance price, evaluates status transition logic, persists any change, and returns the live snapshot.

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "status": "TARGET_HIT",
    "current_price": 68150.00,
    "live_roi": 4.85
  }
}
```

---

### `DELETE /api/signals/:id` — Delete Signal

**Response `200`:**
```json
{ "success": true, "message": "Signal deleted" }
```

---

## Database Schema

```sql
CREATE TABLE signals (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol       TEXT    NOT NULL,
  direction    TEXT    NOT NULL CHECK(direction IN ('BUY', 'SELL')),
  entry_price  REAL    NOT NULL,
  stop_loss    REAL    NOT NULL,
  target_price REAL    NOT NULL,
  entry_time   TEXT    NOT NULL,
  expiry_time  TEXT    NOT NULL,
  status       TEXT    NOT NULL DEFAULT 'OPEN'
                       CHECK(status IN ('OPEN','TARGET_HIT','STOPLOSS_HIT','EXPIRED')),
  realized_roi REAL,              -- nullable; set on status resolution
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
```

---

## Architecture

```
killshill-signals/
├── server/
│   ├── index.js                  Entry point; starts Express + cron
│   ├── db.js                     SQLite init & schema creation
│   └── src/
│       ├── app.js                Express app (routes, middleware)
│       ├── controllers/
│       │   └── signalController.js   HTTP layer — parse req, call service, send res
│       ├── services/
│       │   ├── signalService.js      Core business logic (validation, ROI, status)
│       │   ├── binanceService.js     Binance API client with 5s price cache
│       │   └── cronService.js        15s cron job for background status updates
│       ├── models/
│       │   └── Signal.js             All DB queries (create, findAll, updateStatus…)
│       ├── routes/
│       │   └── signalRoutes.js       Express router
│       └── middlewares/
│           └── errorHandler.js       Global error handler
└── client/
    └── src/
        ├── App.jsx                   Root component, layout
        ├── App.css                   All styles (dark trading theme)
        ├── components/
        │   ├── CreateSignalForm.jsx  Form with client + server validation
        │   └── SignalDashboard.jsx   Auto-refresh table (15s interval)
        └── services/
            └── api.js                Fetch wrapper for all backend calls
```

### How Live Tracking Works

1. **On any GET request** — prices are fetched from Binance in parallel for all unique symbols using `Promise.allSettled`. A 5-second in-memory cache prevents rate limiting.

2. **Background cron (every 15s)** — `cronService` queries all OPEN signals, bulk-fetches prices, and calls `resolveStatus()` for each. If a transition is detected, it writes the new status + realized ROI to SQLite immediately.

3. **Expiry enforcement** — Once a signal's `expiry_time` passes, it transitions to `EXPIRED` and **never changes status again**. The `resolveStatus` function checks expiry only as a final fallback after price checks — meaning a signal that hits target/stop before expiry is resolved correctly.

4. **ROI Calculation:**
   - BUY:  `(current − entry) / entry × 100`
   - SELL: `(entry − current) / entry × 100`
   - `realized_roi` is stored at the price level of the trigger (target or stop loss), not the live price.

---

## Status Transition Rules

| Signal | Condition | New Status |
|--------|-----------|------------|
| BUY | `current >= target_price` | `TARGET_HIT` |
| BUY | `current <= stop_loss` | `STOPLOSS_HIT` |
| SELL | `current <= target_price` | `TARGET_HIT` |
| SELL | `current >= stop_loss` | `STOPLOSS_HIT` |
| Any | `now >= expiry_time` | `EXPIRED` |
| Any | Already resolved | *(no change)* |
