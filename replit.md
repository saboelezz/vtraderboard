# Workspace — Two Products

## Product 1: CryptoLedger (Crypto Portfolio Tracker)
Preview path: `/` (port 18662)

A comprehensive crypto portfolio tracker with multi-exchange support, multilingual UI, three themes, CSV import, daily PnL tracking, open positions view, behavioral insights, and privacy mode.

## Product 2: Trader Behavior Analytics (TBA)
Preview path: `/trader-behavior/` (port 21568)

A calendar-first behavior intelligence SaaS for active crypto traders. Surfaces psychological trading patterns, tags trades with behavioral labels, provides AI coaching insights, and tracks source health.

---

## Architecture

### Monorepo Structure (pnpm workspaces)
```
artifacts/
  crypto-tracker/      # CryptoLedger React + Vite frontend (port 18662)
  trader-behavior/     # TBA React + Vite frontend (port 21568)
  api-server/          # Express backend shared by both apps (port 8080)
lib/
  api-spec/            # OpenAPI 3.0 spec (openapi.yaml) — source of truth
  api-zod/             # Generated Zod validation schemas (DO NOT EDIT)
  api-client-react/    # Generated React Query hooks via Orval (DO NOT EDIT)
  db/                  # Drizzle ORM + PostgreSQL
```

### Shared Backend (artifacts/api-server)
- **Framework**: Express + TypeScript
- **Validation**: Zod (via generated schemas in lib/api-zod)
- **Database**: PostgreSQL via Drizzle ORM
- Routes at `artifacts/api-server/src/routes/`

---

## CryptoLedger Pages
| Route | Page | Description |
|-------|------|-------------|
| `/` | Dashboard | Portfolio stats, PnL bar chart, live price ticker |
| `/trades` | Trade Ledger | Filterable table, add/delete trades modal |
| `/positions` | Open Positions | Spot/Futures/Options cards with unrealized PnL |
| `/analytics` | Analytics | Daily PnL, cumulative line, fees breakdown |
| `/insights` | Insights | Algorithmic behavioral insights |
| `/import` | Import | CSV drag-drop upload or paste |
| `/api-status` | API Status | Exchange health check (Binance/Bybit/OKX) |
| `/risk` | Risk | Risk metrics and position sizing |
| `/backtest` | Backtest | Strategy backtesting |
| `/plans` | Plans | Subscription plans |
| `/diagnostics` | Diagnostics | System diagnostics |
| `/settings` | Settings | Language, theme, currency, privacy |

## Trader Behavior Analytics Pages
| Route (under /trader-behavior/) | Page | Description |
|-------|------|-------------|
| `/` | Dashboard | Preset KPI tiles (5 views A–E), AI coach panel, month calendar, behavior trends |
| `/day/:date` | Day View | Trade evidence tagging, journal (mood/sleep/plan), AI coaching review |
| `/trades` | Trades Ledger | Advanced filters (asset, exchange, direction, type, leverage/PnL range, dates, tags), duration column, narrative feed, pivot charts |
| `/behavior` | Behavior Analytics | Behavior score, pattern cards, tag impact, 24h activity, hold time |
| `/calendar` | Calendar | Month/year calendar views |
| `/strategy` | Strategy & Assets | Placeholder — breakdown by asset, strategy, exchange |
| `/heatmaps` | Heatmaps | Yearly/monthly/weekly/behavior heat grids |
| `/risk` | Risk | Sharpe/Sortino/VaR/drawdown metrics, drawdown chart, concentration pie, asset exposure |
| `/pnl-breakdown` | PnL Breakdown | Placeholder |
| `/trends` | Trends | Rolling P&L (7d/30d/90d), win rate trend, avg size trend, day-of-week performance |
| `/reports` | Reports | Date-range summary, daily P&L chart, asset breakdown, CSV export, print |
| `/news` | News | CryptoCompare news feed with categories and time-ago |
| `/fundamentals` | Fundamentals | Market cap, BTC/ETH prices with sparklines, gas tracker |
| `/import` | Import | CSV paste import for Binance/Bybit/OKX/Manual |
| `/source-health` | Source Health | Data source connection status |
| `/settings` | Settings | Theme, language (EN/ES/AR/ZH/RU), currency, privacy |

## TBA Layout & i18n
- **AppLayout**: Collapsible sidebar (accordion groups: Analytics, Trading, Data, Other) + clean top banner (logo + TodayStatChip + toggle only)
- **i18n**: 5 languages (en, es, ar, zh, ru) with RTL support for Arabic; translations cover nav, dashboard, behavior, trades, settings, import, sourceHealth, dayview sections
- **KPI Preset system**: 5 presets (Today's Focus, Recent History, Mid-Term, Long View, Full Snapshot) — saves to localStorage; clicking a card reveals Trades by Pair drill-down panel
- **Color scheme**: Blue primary (#1D4ED8), single-hue KPI tile scale (blue-900 → blue-500)

---

## Database Schema (PostgreSQL)
### `trades` table
- id, timestamp, exchange (binance|bybit|okx|manual), instrumentType (spot|futures|options)
- asset, symbol, direction (buy|sell|open_long|open_short|close_long|close_short)
- positionSize, entryPrice, exitPrice (nullable), fees, fundingRate
- leverage (real, default 1), marginUsed (real, nullable)
- realizedPnl (nullable), isOpen, remarks, expiry, strikePrice, optionType

### `settings` table
- userId, language, theme, currency, privacyMode
- alertUnrealizedPnlThreshold, alertFundingCostThreshold

### `trade_tags` table (TBA)
- id, tradeId (FK → trades.id CASCADE), tag, createdAt

### `day_notes` table (TBA)
- id, date (unique text YYYY-MM-DD), notes, emotionalState, planFollowed
- sleepQuality, marketContext, createdAt, updatedAt

---

## API Endpoints

### CryptoLedger
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/health | Health check |
| GET | /api/portfolio/summary | Stats (balance, PnL, win rate) |
| GET | /api/portfolio/pnl | Daily PnL history |
| GET | /api/trades | Trade list with advanced filtering/pagination (direction, leverage/PnL range, dates, tags, duration) |
| GET | /api/trades/analytics | Unpaginated trade analytics for pivot charts (same filters) |
| GET | /api/trades/narrative | Narrative summary of trading activity (same filters) |
| POST | /api/trades | Create trade |
| DELETE | /api/trades/:id | Delete trade |
| POST | /api/trades/import | CSV import |
| GET | /api/positions | Open positions |
| GET | /api/insights | Behavioral insights |
| GET | /api/exchange/prices | Live prices (Binance public API) |
| GET | /api/exchange/status | Exchange API health |
| GET | /api/settings | User settings |
| PUT | /api/settings | Update settings |

### Trader Behavior Analytics
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/tba/calendar | Calendar aggregation by month (month=YYYY-MM) |
| GET | /api/tba/day/:date | Day drill-down with trades, journal, AI review |
| GET | /api/tba/behavior | Behavior analytics report (period=week|month|quarter|all) |
| POST | /api/tba/trades/:id/tags | Add behavior tag to trade |
| DELETE | /api/tba/trades/:id/tags/:tag | Remove tag from trade |
| GET | /api/tba/journal/:date | Get day journal |
| PUT | /api/tba/journal/:date | Upsert day journal |
| GET | /api/tba/source/health | Source health status |
| GET | /api/tba/behavior/insights | AI behavior coaching insights |
| GET | /api/tba/capital-efficiency | Capital efficiency analytics (period=week\|month\|quarter\|year\|all) |
| GET | /api/tba/income-statement | Income statement with leverageAnalysis (period=month\|quarter\|year\|all) |
| GET | /api/tba/risk | Risk metrics: Sharpe, Sortino, VaR, drawdown, concentration (period=week\|month\|quarter\|year\|all) |
| GET | /api/tba/trends | Rolling P&L, win rate trend, avg size trend, day-of-week performance |
| GET | /api/tba/reports/summary | Date-range report with CSV export (from=YYYY-MM-DD&to=YYYY-MM-DD) |
| GET | /api/tba/fear-greed | Single-source Fear & Greed Index (Alternative.me) |
| GET | /api/tba/fear-greed-multi | Multi-source Fear & Greed (Alternative.me + CoinGlass + Social Sentiment), composite scoring, timeframe param |
| GET | /api/tba/news | CryptoCompare news feed (proxied, graceful fallback) |
| GET | /api/tba/fundamentals | CoinGecko global data, BTC/ETH prices, Etherscan gas tracker |

---

## Generated Code (DO NOT EDIT DIRECTLY)
- `lib/api-zod/src/generated/api.ts` — regenerated from `lib/api-spec/openapi.yaml`
- `lib/api-client-react/src/generated/api.ts` — regenerated from openapi.yaml
- To regenerate: `pnpm run --filter @workspace/api-spec codegen`

## Key Files
- `lib/api-spec/openapi.yaml` — source of truth for the API contract
- `artifacts/api-server/src/routes/tba.ts` — all TBA backend routes
- `artifacts/trader-behavior/src/App.tsx` — TBA routing + providers
- `artifacts/trader-behavior/src/index.css` — dark charcoal theme, blue primary
- `artifacts/trader-behavior/src/lib/i18n.tsx` — EN/ES/AR/ZH/RU translations for TBA
- `artifacts/trader-behavior/src/components/TimeRangePicker.tsx` — Reusable time range picker with presets + custom calendar
- `artifacts/trader-behavior/src/components/layout/Sidebar.tsx` — accordion nav, RTL support
- `artifacts/crypto-tracker/src/lib/i18n.ts` — EN/ES/AR translations for CryptoLedger

## Environment Variables
- `DATABASE_URL` — PostgreSQL connection string (Replit-managed)
- Frontend auto-detects `BASE_URL` from Vite for path-based routing

## Seeded Data
- 129 sample trades across Binance/Bybit/OKX over 45 days (mid-March to early May 2026)
