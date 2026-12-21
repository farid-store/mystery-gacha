# Trading Tools — Technical Blueprint & Data Contract

Status: **baseline audit in progress**  
Repository: `farid-store/mystery-gacha`  
Branch reviewed: `main`  
Purpose: preserve every existing data flow, calculation, permission, integration, and persistence behavior while the Trading Tools UI is redesigned.

> This document records only behavior confirmed in the current source. Any item marked **Needs verification** must be traced further before the related UI is replaced. This is not permission to change the data layer.

## 1. Non-negotiable redesign boundary

The redesign may replace presentation and interaction layout only. It must not silently change:
- Firebase project/configuration, Firestore paths, document IDs, field names, query filters, sort order, limits, or write semantics.
- MT5 EA → webhook → Firestore ingestion and command acknowledgement.
- Authentication/session verification, account ownership, member level/VIP gating, admin/view-as behavior.
- Calculations, formulas, rounding, timezone rules, trading-day boundaries, risk limits, signal rules, and historical data interpretation.
- External market-data providers, WebSocket topics, polling intervals, fallback order, cache rules, or symbol mappings.
- Existing local persistence keys, cloud backup formats, import/export formats, and user-created records.
- Existing routes, API payloads, and data contracts unless a separate approved migration is designed and tested.

No database migration, collection rename, destructive cleanup, or webhook modification is included in a UI redesign.

## 2. Runtime and delivery architecture

### 2.1 Next.js shell and embedded legacy workspaces
- `src/app/t/[name]/page.tsx` validates the module slug and renders `TerminalFrame`.
- `src/components/TerminalFrame.tsx` loads `/api/terminal-page/{name}` in an iframe.
- `src/app/api/terminal-page/[name]/route.ts` resolves module metadata and the HTML document, validates the session cookie, checks module access, applies allowed-view scoping, and returns the HTML.
- `src/terminal/meta.ts` is the module registry: module key, title, minimum level, page key, and allowed internal views.
- `src/terminal/pages.ts` maps four HTML runtimes: `terminal`, `backtest`, `qdom`, and `akun`.
- Account-oriented submenu entries are aliases into the same `akun` runtime; they are not independent database implementations. Their `views` arrays decide which internal view is exposed.
- `golden-zone-vip` is a separate route target (`/vip-indicator`), not one of the four embedded HTML documents.

### 2.2 Authentication and access gate
The HTML route:
1. Reads `gb_session` from the request cookie.
2. Verifies it with Firebase Admin `verifySessionCookie`.
3. Reads `siteSettings/tradingTools` and resolves per-module `minLevels`, falling back to the registry default.
4. Grants super-admin access, subject to `gb_viewas` simulation when active.
5. For ordinary users, reads `users/{uid}` and evaluates `effectiveLevel()` / `atLeast()`.
6. Filters the owner-only `control` view for non-owner or simulated lower-level access.

Keep this server-side gate independent from any client-side hiding of tabs. Hiding a button is not authorization.

### 2.3 Firebase clients
- Browser workspaces initialize Firebase compat SDK (Firebase 10.13.0 scripts embedded in the legacy HTML) and use Firestore directly for their existing reads/listeners/writes.
- The Next.js app also has modular Firebase client setup in `src/lib/firebase/client.ts` for app authentication and push messaging.
- Server-side route access uses Firebase Admin from `src/lib/firebase/admin.ts`.
- These are distinct responsibilities. Do not consolidate or replace them during visual redesign without a separately reviewed migration.

## 3. Module inventory and runtime mapping

| Menu module | Runtime page | Exposed views | Access default |
|---|---|---|---|
| Terminal Chart | `terminal` | standalone chart document | member |
| Backtest Lab | `backtest` | standalone backtest document | member |
| Account Dashboard | `akun` | `overview` | verified |
| Market Analysis | `akun` | `mtf`, `liq`, `kl` | verified |
| Trade Management | `akun` | `control`, `positions`, `orders`, `history` | verified |
| Performance | `akun` | `analytics`, `calendar`, `portfolio`, `edge` | verified |
| Risk & Compliance | `akun` | `risk`, `compliance`, `challenge` | verified |
| Signal Center | `akun` | `sig` | verified |
| Trading Journal | `akun` | `journal` | verified |
| Account Manager | `akun` | `accounts` | verified |
| Command Intelligence | `akun` | `intel` | verified |
| Share Center | `akun` | `share` | verified |
| News | `akun` | `overview`, `news` | verified |
| Quantum DOM | `qdom` | standalone QDOM document | vip |
| Golden Zone Confluence (VIP) | `/vip-indicator` | separate route | vip |

Actual minimum levels may be overridden by `siteSettings/tradingTools.minLevels`. Confirm live settings before any access-related change.

## 4. Confirmed data stores and paths

### 4.1 Firestore paths found in source

| Path | Purpose evidenced in code | Read/write behavior evidenced |
|---|---|---|
| `siteSettings/tradingTools` | Per-tool minimum access levels | Server read in HTML route |
| `users/{uid}` | User profile and access level | Server read in HTML route |
| `users/{uid}/backtestSnapshots/latest` | Backtest cloud snapshot metadata | Read/write |
| `users/{uid}/backtestSnapshots/latest/chunks/{chunkId}` | Chunked backtest snapshot payload | Read/write; chunks ordered by numeric `i` |
| `accounts` | MT5 account registry / account selection | Account collection listener |
| `accounts/{accountId}` | Current account snapshot | Realtime document listener |
| `accounts/{accountId}/history` | Closed trade history | Query/read |
| `accounts/{accountId}/equityCurve` | Equity history | Query/read |
| `accounts/{accountId}/signals` | EA signal records | Query/read |
| `accounts/{accountId}/dailyPnl` | Daily PnL records | Query/read |
| `accounts/{accountId}/newsEvents` | User-added economic/news events | Realtime/read, add, delete |
| `accounts/{accountId}/marketBars` | Stored OHLC / market bar data | Query/read; latest 60 ordered by time descending |
| `accounts/{accountId}/commands` | Remote command records and acknowledgements | Latest 15 ordered by `createdAt` descending |
| `accounts/{accountId}/journal` | Trading journal entries | Read and merge-write |
| `payoutWallets/config` | Payout wallet configuration | Realtime document listener |

**Important:** this is a list of paths observed in the audited source, not a claim that the database contains only these collections. Field-level schemas, security rules, indexes, retention, and writers still need a dedicated pass.

### 4.2 Local browser persistence
Confirmed local/session storage usage includes:
- Backtest configuration, indicator state, and cloud-redirect migration payload.
- Quantum DOM configuration/state under multiple `ffx_*` / QDOM-specific keys.
- Account dashboard preferences, signal timeframe/options, journal cache, share-card profile data, margin settings, and owner-hint/session key values.
- Theme and low-effects preferences: `ffx_theme`, `fx_low`.

Before replacing a screen, inventory every storage key used by that screen and preserve its exact meaning and migration behavior. The keys above are examples confirmed in source, not a complete key registry.

## 5. Data flow by runtime

### 5.1 Terminal Chart
- Source file: `src/terminal/pages/terminal.ts`.
- Contains an embedded terminal HTML document and an inner iframe `srcdoc` renderer.
- Firebase compat scripts/configuration are present in the host HTML.
- The visible source audit did not yet identify the inner chart's full market feed contract or all persisted settings.
- **Needs verification:** exact chart providers, symbols, timeframes, cache/local keys, chart state, event flow, and any Firestore usage inside the generated `srcdoc`.

### 5.2 Backtest Lab
- Source file: `src/terminal/pages/backtest.ts`.
- Historical candle data is requested from Binance Spot klines:
  - `https://api.binance.com/api/v3/klines`
  - fallback `https://data-api.binance.vision/api/v3/klines`
- User configuration and indicator state are stored locally.
- Cloud snapshot path: `users/{uid}/backtestSnapshots/latest`, with data split into `chunks` documents and reassembled by chunk index.
- Cloud save/load includes chunk deletion/replacement and metadata handling; preserve the current serialization format and chunk ordering.
- **Needs verification:** full snapshot schema, exact candle-fetch parameters, import/export formats, simulation formulas, and error/retry behavior.

### 5.3 Quantum DOM
- Source file: `src/terminal/pages/qdom.ts`.
- Binance Spot and Futures REST/WebSocket feeds are used. Source includes:
  - Spot REST: `https://api.binance.com/api/v3/`
  - Spot mirror: `https://data-api.binance.vision/api/v3/`
  - Futures REST: `https://fapi.binance.com/fapi/v1/`
  - Spot WebSocket: `wss://stream.binance.com:9443/stream`
  - Futures WebSocket: `wss://fstream.binance.com/market/stream`
- Market feed includes kline and aggregate trade streams; REST fallback is present.
- Additional market analytics, futures data, scans, simulations, and local state are implemented in the same document.
- **Needs verification:** each QDOM panel's exact feed/subscription, polling cadence, symbol map, local storage keys, derived formulas, and all fallback/timeout conditions.

### 5.4 Account runtime (all account aliases)
- Source file: `src/terminal/pages/akun.ts`.
- Firebase compat Firestore is the primary account-data source. Realtime listeners are wrapped by a read-count / economy layer.
- Account document and subcollections include the paths listed in §4.1.
- MT5 EA data is expected to arrive through the webhook service and be stored in Firestore. UI code includes health checks and field-presence diagnostics.
- Calendar data is fetched from the webhook API using `/api/webhook?calendar=1&acc={accountId}`.
- Command requests are POSTed to `/api/commands` with a PIN payload.
- Journal entries are read/written under `accounts/{accountId}/journal`.
- Account selection is shared across aliases; preserve the current automatic account selection/filter logic and selected account identity.
- **Needs verification:** complete account field schema, all listeners and query predicates, account precedence/online selection rules, account switching teardown, all commands and payloads, and every view-to-data dependency.

## 6. External services and API dependencies observed

| Provider / endpoint family | Usage observed | Runtime |
|---|---|---|
| Binance Spot REST / mirror | OHLC klines and market data | Backtest, QDOM, account tools |
| Binance Futures REST | Depth, klines, futures analytics, market data | QDOM, account tools |
| Binance Spot/Futures WebSocket | Live trades, candles, mark price, liquidation feed | QDOM, account tools |
| Legacy webhook base `https://funded-journey-nu.vercel.app` | Account health, calendar, command and MT5-related service calls | Account runtime |
| Blockstream API | BTC wallet balance / transaction history | Account runtime |
| TronGrid API | TRON account / TRC-20 transaction history | Account runtime |
| Etherscan V2 | EVM token balance / token transaction history | Account runtime |
| BNB RPC endpoints | BSC JSON-RPC calls | Account runtime |
| Coinbase spot endpoint | BTC/USD spot price | Account runtime |
| gold-api.com | XAU price fallback | Account runtime |
| Google Fonts / jsDelivr / cdnjs | Fonts and browser libraries | Workspace documents |

The API base can be overridden by `TERMINAL_API_BASE` in the HTML route. Default is the legacy service. Do not redirect this base or migrate endpoints as part of a UI-only task.

## 7. Security and access invariants
- Never expose Firebase Admin credentials or private keys to browser code.
- Do not treat client-side hidden controls as authorization.
- Preserve server session-cookie verification and member-level checks.
- Preserve super-admin and `gb_viewas` behavior.
- Preserve owner-only command controls and the PIN-protected command request path.
- Do not broaden Firestore access rules to make a redesigned UI work.
- Do not move privileged operations from server to browser.
- Do not log or publish account IDs, private wallet details, secrets, tokens, or PINs in documentation or UI telemetry.

## 8. Required per-view audit before redesign approval

For each menu/view, record:
1. DOM/view ID and current visible components.
2. Data source and exact Firestore collection/document path or external endpoint.
3. Exact field names read and displayed.
4. Query constraints: order, limit, filters, time window, timezone.
5. Realtime listener or polling mechanism and cadence.
6. Data transformation / calculations / rounding.
7. User actions and exact write payload / destination.
8. Local/session storage keys and serialization format.
9. Loading, empty, stale, offline, permission-denied, and error states.
10. Access level, owner/admin conditions, and sensitive actions.
11. Dependencies on other views/shared state.
12. Acceptance tests for desktop, mobile, and data correctness.

No view is “documented complete” until all 12 points are traced to source and cross-checked against the actual live data contract.

## 9. Audit status and next work

| Area | Static source mapping | Field-level contract | Runtime verification |
|---|---|---|---|
| Runtime shell / route / access gate | Baseline recorded | Partial | Pending |
| Terminal Chart | Partial | Pending | Pending |
| Backtest Lab | Partial | Pending | Pending |
| Quantum DOM | Partial | Pending | Pending |
| Account Dashboard / shared account runtime | Partial | Pending | Pending |
| Market Analysis | Partial | Pending | Pending |
| Trade Management | Partial | Pending | Pending |
| Performance | Partial | Pending | Pending |
| Risk & Compliance | Partial | Pending | Pending |
| Signal Center | Partial | Pending | Pending |
| Trading Journal | Partial | Pending | Pending |
| Account Manager | Partial | Pending | Pending |
| Command Intelligence | Partial | Pending | Pending |
| Share Center | Partial | Pending | Pending |
| News | Partial | Pending | Pending |
| Golden Zone Confluence | Not yet audited | Pending | Pending |

### Next audit sequence
1. Trace the webhook producer and command endpoints, including request/response schemas and the MT5 EA payload contract.
2. Complete the account runtime field map, listener lifecycle, account selection, and per-view calculations.
3. Complete Backtest Lab persistence and calculation contracts.
4. Complete QDOM feed, subscription, fallback, and derived-data contracts.
5. Complete Terminal Chart inner iframe and chart data contracts.
6. Audit Golden Zone Confluence separately.
7. Add a per-view acceptance-test matrix and only then approve UI replacement.

## 10. Change control
Every redesign PR/commit must include:
- A list of UI-only files changed.
- A statement of data/API files not changed.
- Before/after screenshots for desktop and mobile.
- A functional checklist for every data read, listener, write, command, export/import, and fallback used by that view.
- Confirmation that no collection/document path, field name, payload, calculation, permission, or persistence key changed.
- Any intentional data-layer change must be separated into its own explicitly approved change with migration and rollback plan.


## 11. Deeper account data contract (source-traced)

The account UI source and the read-only webhook implementation in the separate `farid-store/funded-journey` repository were compared. The latter is a reference only; it is not part of this repository and must not be modified as part of the redesign.

### 11.1 Account document producer

The webhook resolves the account document ID from `account.login`, then writes `accounts/{login}`. The main account document is a merged snapshot with (among other values) the cleaned EA account payload and these explicit fields:
- `login`, `accountLabel`
- `marginLevel`
- `dailyLossLimitPct`, `overallLossLimitPct`, `riskPerPositionPct`
- `startingBalance`, `dayStartBalance`, `dayStartDate`, `serverDay`
- `historyV`, `lastHistorySync`, `lastHistoryCount`
- `lastCalendarWriteAt`, `lastSigPayloadHash`, `lastStateDigest`
- `lastVipSignalStateHash`, `lastVipSignalDeliveredHash`, `lastVipSignalDispatchedAt`
- `lastTradeCloseAtMs`, `lastRtBarTs`, `lastMarketBarTs`, `lastEquityPointAt`
- `lastDailyAlertTier`, `lastOverallAlertTier`
- `positions`, `pendingOrders`, `exposure`, `bars`, `mtf`, `fibo`, `sig`, `lv`, `stats`
- `lastReason`, `dataSource`, `webhookReceivedAt`, `receivedAt`, `updatedAt`, `createdAt`

The document also preserves additional cleaned account fields from the EA payload. The list above is not a complete closed schema. UI code must tolerate optional fields and preserve null/missing semantics.

### 11.2 Account payload collections

| Collection / document | Writer behavior and fields confirmed |
|---|---|
| `accounts/{id}/history/{ticket}` | Normalized closed-trade records; source normalization includes ticket, symbol, type, volume, open/close price and time, SL/TP, profit, swap, commission, netProfit, day and duration-related values. Exact full normalized shape must be captured from `normalizeTrade()` before replacing history UI. |
| `accounts/{id}/dailyPnl/{YYYY-MM-DD}` | `date`, `pnl`, `trades`, `wins`, `losses`, `volume`, `updatedAt`. Recomputed for affected days from history records. |
| `accounts/{id}/equityCurve/{auto-id}` | `ts`, `balance`, `equity`, `date`; append throttled when balance/equity changes or hourly. |
| `accounts/{id}/marketBars/{symbol}_{tf}_{time}` | `symbol`, `timeframe`, `time`, `timeMs`, `open`, `high`, `low`, `close`, `volume`, `day`, `updatedAt`. In the current webhook mode, this is trade-context-limited; not a guaranteed full market history. |
| `accounts/{id}/signals/{signalId}` | Signal event fields are cleaned and include `id`, `ts`, `stage`, `score`, `sl`, `tp` when supplied; outcome updates can include `res`, `r`, `mfe`, `mae`, `dur`, `exit`, `tEnd`. |
| `accounts/{id}/signalMessages/{ticket}` | Telegram message linkage: `messageId`, `chatId`, `symbol`, `openedAt`; deleted after successful close-card edit in the observed path. |
| `accounts/{id}/meta/calendar` | `events`, `count`, `source`, `updatedAt`; event fields include `id`, `t`, `ccy`, `title`, `imp`, `u`, optional `a`, `f`, `p`. |
| `accounts/{id}/commands/{id}` | Command request and EA acknowledgement lifecycle; see §11.5. |

### 11.3 Read strategy and query limits in Account runtime

The account runtime has three Firestore read modes stored in `localStorage.fx_eco`:
- `eco`: account document polling 30s; account-list polling 120s; slow datasets polling 120s.
- `ultra`: account document polling 90s; account-list polling 300s; slow datasets polling 300s.
- `realtime`: Firestore snapshot listeners for all configured sources.

Polling pauses while the document is hidden. On return to foreground, stale pollers are refreshed. The UI displays approximate read counts; these are browser-side estimates, not billing-grade server metrics.

Per-account source reads:
- `history`: `closeTime desc limit 4000` in realtime; otherwise incremental cache keyed by `closeTime`, with initial 4000 and local cache cap 5000.
- `equityCurve`: `ts asc limitToLast 1000` in realtime; otherwise incremental cache keyed by `ts`, initial 1000.
- `signals`: `ts desc limit 600` in realtime; otherwise incremental cache keyed by `ts`, initial 300.
- `dailyPnl`: all ordered by `date asc` in realtime; polling uses cached rows and starts from the eighth most recent date once at least 10 cached dates exist.
- `newsEvents`: realtime ordered by `time asc`; polling uses `time desc limit 60` then reverses for display.
- `marketBars`: account runtime listens to latest 60 ordered by `time desc`; an explicit range helper tries bounded `time` range queries (500, then 250), then falls back to latest 250 descending.
- `commands`: latest 15 ordered by `createdAt desc`.
- `accounts`: collection listener/poller; account document is separately watched/polled after selection.

Incremental collection cache keys use `fx_c_{kind}_{accountId}` with version `v:1`; kinds observed: `hist`, `curve`, `sig`, `daily`. Clearing a cache removes these keys for the selected account. Do not rename keys or change cache version without migration.

### 11.4 Automatic account selection and snapshot integrity

- Account list is observed through `accounts`.
- The UI computes freshness from `updatedAt`; an account is considered live when its age is within `STALE_SEC + ECO.pollSec()`.
- Selection priority: live account first, then most recently updated, then account ID lexical order for deterministic tie-breaking.
- The chosen ID is persisted as `localStorage.faridfx_last_account`.
- Switching account tears down existing account-specific listeners before registering new ones.
- Snapshot guard fingerprint uses `login|server|company|currency|leverage|eaVersion`; it clusters recent snapshots and can pin a source in `localStorage.fx_pin_{accountId}`. This protects against multiple writers/old EA payloads and must not be bypassed by a redesigned data adapter.
- Account normalization can lift nested `account` properties to top-level and coerces numeric account fields including `balance`, `equity`, `margin`, `marginFree`, `marginLevel`, `floatingProfit`, `credit`, `startingBalance`, `dayStartBalance`, `bid`, and `ask`. Balance fallback may use `equity - floatingProfit`, then the last equity-curve balance.

### 11.5 Commands and remote execution contract

Dashboard command submission:
- Browser posts to the configured webhook base `/api/commands` with JSON `{ accountId, action, params, pin }`.
- The browser stores the PIN in `sessionStorage.faridfx_pin`; a 401 clears it.
- The server validates the account and action, writes `accounts/{accountId}/commands/{auto-id}` with `action`, `params`, `status:'pending'`, `source`, `createdAt`.
- EA polls GET with account login and EA token; server queries pending commands (limit 20), marks each `sent`, and returns text lines `commandId|action|params`.
- EA reports completion by POSTing `commandId`, login/accountId, status, message and token; server updates `status`, `message`, `executedAt`.
- UI reads the latest 15 commands and renders `createdAt`, `action`, `params`, `status`, `message`.

Allowed actions observed: `close_all`, `close_buy`, `close_sell`, `close_profit`, `close_nearest`, `close_ticket`, `ea_on`, `ea_off`, `sync_on`, `sync_off`, `open_order`.
- `open_order` params: `[buy|sell, lot, sl, tp]`; lot must be greater than 0 and at most 100; price inputs must be non-negative.
- `close_ticket` params: one numeric ticket.
- Other allowed actions use an empty params array.
- UI also has a client-side Max Floating Loss pre-check for open orders. EA/server remain authoritative; do not remove or weaken either validation.
- Some high-impact UI buttons require a two-click arm/confirm flow. Preserve the immediate EA-off panic action as currently wired; do not casually make all commands immediate or all commands double-confirm.

### 11.6 Account runtime derived data and guardrails

Confirmed calculations or transformations used by account views include:
- P/L and performance stats from normalized history and/or account snapshot fields.
- Equity curve cleanup uses a local median window and rejects large balance/equity outliers; this affects chart display only, not stored Firestore data.
- Daily calendar groups use account `serverDay` where available. Calendar/event formatting uses WIB offset logic in the view; do not substitute browser-local dates without verifying each date helper.
- Risk / margin guard uses account snapshot values and locally stored user configuration; it is not the same as Backtest's simulated prop-firm configuration.
- Share cards, certificates and per-trade OHLC replies can request bars through the shared `fetchBarsRange(fromSec,toSec)` helper. Its fallback query order is part of current behavior.
- Payout wallet view reads `payoutWallets/config.wallets` and calls chain-specific public APIs. Wallet configuration is owner-controlled through the commands service. Do not copy wallet addresses or API keys into public UI documentation.

### 11.7 Important distinction: data sources and write ownership

The account UI is primarily a reader. MT5 account snapshot, positions, pending orders, history, OHLC, daily PnL, equity curve and signal records are written by the webhook/EA integration, not by the redesigned UI. The UI writes only specific user-managed data such as journal entries and news events, and issues commands through the command API. Keep these ownership boundaries explicit.

## 12. Current audit gaps (must close before UI redesign)

The static audit is now deeper, but the following are still not marked complete:
- Exact normalized history record schema from the producer's `normalizeTrade()`.
- Complete field-by-field schema for positions, pending orders, exposure, bars, MTF, Fibonacci, signal and level payloads from the EA source.
- Every Account view's full data dependency and formula list, including analytics, calendar, portfolio, edge, risk, compliance, challenge, signal, journal, account manager, command intel, share and news.
- Journal write schema and merge semantics; exact event schema for manual news.
- Full Terminal Chart `srcdoc` provider, chart state, and persistence contract.
- Full Backtest snapshot schema, import/export format, calculation parameters, and simulator formulas.
- Full QDOM feed map, subscription lifecycle, timeframes, source fallback and local state schema.
- Golden Zone Confluence route, TradingView indicator integration, and any external data dependency.
- Firebase rules/indexes and runtime verification against actual Firestore documents.
- Current Vercel environment variable names/values are intentionally not recorded. Secrets and keys must never be copied into this document.

Do not approve a submenu for UI replacement while its relevant gap remains open.


## 13. Backtest Lab persistence and data contract

Source: `src/terminal/pages/backtest.ts`.

### 13.1 Historical market data
- Timeframes mapped to seconds: M1, M5, M15, M30, H1, H4, D1.
- Binance Spot kline REST is requested with symbol, interval, requested limit and optional endTime; the code retries supported host endpoints and rejects non-OK HTTP responses.
- The loaded OHLC series is represented internally as timestamp/open/high/low/close arrays; the simulation consumes this candle series and its current replay index.
- The data source, symbol, interval, range and candle array are part of the active backtest state and must survive UI extraction.

### 13.2 Local persistence keys
- `ffx_bt_cfg`: serialized Backtest configuration.
- `ffx_marginrule`: legacy margin configuration fallback used only when no current Backtest config exists.
- `ffx_bt_ind`: indicator visibility/configuration.
- `ffx_bt_cloud_redirect_migration`: temporary raw snapshot payload plus source UID during Firebase redirect login migration.
- IndexedDB is also used for the latest local backtest data (including the `last` record) and must be inventoried with its database/store schema before any persistence rewrite.

Default configuration currently includes balance, contract size, leverage, spread, commission, prop-firm toggle, margin percentage/base/buffer, max floating loss and grace period, daily/overall loss limits, overall-loss mode, drawdown basis, target, consistency, trade blocking/stopping, risk percentage, auto break-even, auto SL, and magnet behavior. Defaults are not a license to replace a user's saved values.

### 13.3 Snapshot format and cloud backup
Cloud snapshot version is `v:2`. The serialized snapshot currently includes:
`name`, `baseSec`, `dec`, `n`, candle arrays `B.t/o/h/l/c`, replay index `i`, `start`, open positions `pos`, pending orders `pend`, closed trades `closed`, `balance`, `initial`, `nextId`, equity series `eq`, `eqStride`, `peak`, `balancePeak`, `maxDD`, `maxDDpct`, `drawings`, `dayKey`, `dayStartEq`, `breach`, `violations`, `vioKeys`, `targetHit`, `tf`, `view`, `ind`, `cfg`, and `savedAt`.

Cloud path:
- `users/{uid}/backtestSnapshots/latest` metadata: `v`, `name`, `savedAtMs`, `chunkCount`, `bytes`, `n`, `i`, `drawingsCount`, optional `migratedFrom`.
- `users/{uid}/backtestSnapshots/latest/chunks/{zero-padded-index}`: `i`, `data`.
- Raw JSON is split into chunks (current save path: 350,000 characters each). A migration writer path uses 700,000 characters each. The reader checks `chunkCount`, sequential indices and string payloads before reassembling/parsing.
- Save replaces old chunk documents before writing the new set. This is destructive replacement of the user's latest snapshot and must retain the current confirmation and completeness checks.
- Firebase Auth supports anonymous local/cloud continuity and linking/sign-in by Google or email. Redirect migration stores temporary raw data in the local key above and must be preserved.

### 13.4 Export and simulation
- CSV export columns currently include id, side, lots, open_time, entry, close_time, exit, SL, TP, reason, R, commission, PnL.
- PNG export uses the shared certificate engine/theme where available.
- The simulator has in-memory rewind checkpoints (up to 1200) restoring positions, pending orders, closed trades, equity and rule state; replay position alone is insufficient.
- **Needs formula-level audit:** order fill/slippage/spread/commission, position sizing, SL grace, margin checks, prop-firm rules, daily/overall drawdown, consistency, BE/auto-SL, trade close rules, and every metric/report formula.

## 14. Quantum DOM data and persistence contract

Source: `src/terminal/pages/qdom.ts`.

### 14.1 Main market feeds
- REST OHLC: Binance Spot `/api/v3/klines` and Futures `/fapi/v1/klines`.
- REST depth: selected host `depth` endpoint, 500 levels in mobile-lite mode and 1000 otherwise.
- WebSocket combined stream: selected host's `{symbol}@kline_{tf}/{symbol}@aggTrade`.
- On REST fetch errors from Spot, the client retries via `data-api.binance.vision`.
- Initial candle request: 600 mobile-lite; otherwise 1500 Futures or 1000 Spot.
- Spot/Futures host fallback is attempted when the selected host does not return a valid kline array.
- REST fallback polls aggregate trades and klines when WebSocket is blocked or stale. The code also has separate depth refresh, HTF context fetch, and market scan fetch paths.
- WebSocket is closed/replaced on reconnect/symbol/host changes; the UI must preserve stale detection and subscription teardown.

### 14.2 QDOM local storage
The main QDOM state is persisted under the `qd_` prefix. Keys observed include:
`qd_sym`, `qd_tf`, `qd_n`, `qd_lot`, `qd_dom`, `qd_mid`, `qd_sess`, `qd_fxliq`, `qd_fxcvd`, `qd_fxpd`, `qd_fxheat`, `qd_fxplan`, `qd_fxnews`, `qd_eqtol`, `qd_pdn`, `qd_pdf`, `qd_absvol`, `qd_plrisk`, `qd_plbuf`, `qd_plentry`, `qd_plrr`, `qd_plbal`, `qd_nwpre`, `qd_nwpost`, `qd_nwimp`, `qd_nwccy`, `qd_nwdamp`, `qd_wimp`, `qd_wfr`, `qd_wvol`, `qd_wdom`, `qd_wflow`, `qd_frmode`, `qd_gap`, `qd_stale`, `qd_fav`, `qd_syms`, `qd_lots`, `qd_vp`, `qd_emal`, `qd_pin`, `qd_near`, `qd_vol`, `qd_volth`, `qd_tab`, `qd_view`, `qd_z`, `qd_wall`, `qd_alon`, `qd_alsnd`, `qd_alntf`, `qd_aldist`, `qd_ths`, `qd_thm`, `qd_hold`, `qd_maxz`, `qd_ema`, `qd_swl`, `qd_src`, `qd_htf`, `qd_med`, `qd_brk`, `qd_mode`, `qd_om`, `qd_ov`, `qd_ou`, `qd_wimp`, `qd_wfr`, `qd_wvol`, `qd_wdom`, `qd_wflow`, and other related state keys referenced by the same prefix helper.
- The Monte Carlo / advanced planning area uses a separate prefixed storage helper and persists configuration values, custom levels, tracking snapshots and reaction history. Exact full key list and all schema fields remain to be completed.
- The main state includes symbol/timeframe, candle buffer, order book bids/asks, trade tape/flow, liquidity/zone state, alerts, news, session context, HTF data and UI controls.

### 14.3 Advanced analytics and scan
- Advanced mode includes liquidity pools/sweeps, absorption, CVD, premium/discount, volume profile/heatmap, HTF structure, FVG/plan logic, alert rules, zone tracking and market replay-like snapshots.
- Monte Carlo area uses separate historical kline loads for 15m and 1h; scan refresh is throttled to a five-minute cache window and retried after failures.
- Some scan and analytics loops are conditional on the QDOM view being active and document visibility. Preserve this lifecycle to avoid unnecessary market-data calls.
- **Needs formula-level audit:** score weights, level detection, zone ranking, FVG conditions, calibration, probability estimates, Monte Carlo assumptions, risk sizing and signal grade rules.

## 15. Terminal Chart runtime

Source: `src/terminal/pages/terminal.ts`.
- The outer document hosts a separate chart document in an iframe via `srcdoc`.
- Theme variables are passed into the chart document and TradingView widget theme/background/grid are derived from the host theme.
- The inner document includes TradingView Advanced Chart widgets, multi-timeframe/multi-symbol chart mode, chart capture and AI assistant UI.
- The host observes theme changes and reloads the inner document when the Terminal view is active; the initial chart is loaded through the existing reload control.
- The terminal chart has independent iframe lifecycle and state. A UI redesign must not replace it with a static chart, remove widget script injection, change TradingView symbol identifiers, or break theme synchronization.
- **Needs completion:** inspect the entire embedded `terminalDocument` string and enumerate TradingView widget parameters, supported symbol defaults, chart persistence (if any), AI request endpoint/provider and attachment/capture flow. This is not complete in this audit pass.

## 16. Webhook writer and command service — read-only integration reference

Reference files inspected in `farid-store/funded-journey`:
- `api/webhook.js`: MT5 snapshot ingestion, history normalization, OHLC bars, daily PnL, equity curve, signals, calendar and account document writes.
- `api/commands.js`: EA command polling, command acknowledgement, dashboard command validation, and payout wallet configuration.

This repository is a separate service. No files there were changed.

### 16.1 Webhook ingestion outline
1. Authenticate the incoming EA request using the service's configured token.
2. Resolve account document ID from `account.login`.
3. Optionally update `accounts/{id}/meta/calendar` (limited to 200 events and throttled to six hours).
4. Read current account snapshot and compare positions to identify newly opened/changed positions.
5. Normalize and idempotently upsert closed history by ticket; only check a bounded recent history window except migration.
6. Conditionally write OHLC market bars in configured mode. The observed trade-only mode filters bars around active positions/recent closed trades; the UI cannot assume continuous complete OHLC coverage.
7. Recompute daily PnL for affected dates from history.
8. Update signal event/outcome documents using IDs and payload hashes.
9. Append equity curve points only when changed and subject to throttle/hourly fallback.
10. Merge the main account document with latest EA state and timestamps.
11. Return acknowledgements including market bar write information.

### 16.2 Key data integrity implications
- History document IDs are ticket-based and writes are idempotent; preserve ticket identity.
- `serverDay` comes from EA account payload when valid, otherwise server UTC date fallback. Daily PnL and day-start baseline must not be re-derived from the browser's local date.
- Market bars may be intentionally sparse due to trade-only mode. A missing OHLC segment is not proof of zero market movement or a broken chart.
- Daily PnL is recomputed from history, not incremented blindly.
- Equity curve is a throttled sample, not necessarily one point per webhook update.
- Signals are keyed by EA-provided IDs and can be updated as their stage/outcome changes.
- Main account snapshot uses merge:false after sanitization; UI must treat the current producer schema as the source of truth.


## 17. Source audit lanjutan — News Events dan OHLC trade context

### 17.1 Manual newsEvents
- Lokasi: `accounts/{accountId}/newsEvents`.
- Listener realtime: `orderBy("time","asc")`, tanpa limit.
- Mode polling: `orderBy("time","desc").limit(60)`, lalu hasil dibalik agar urut naik.
- Form tambah event menulis dokumen baru dengan field:
  - `title`: teks judul yang di-trim.
  - `time`: epoch milliseconds dari input `datetime-local`.
  - `impact`: nilai pilihan `high|medium|low`.
  - `currency`: teks di-trim lalu uppercase.
  - `createdAt`: Firestore server timestamp.
- Hapus event dilakukan dengan delete dokumen berdasarkan ID.
- Kalender ekonomi otomatis dari EA/webhook ditampilkan terpisah; form manual adalah tambahan event, bukan pengganti feed kalender.
- Belum diverifikasi: rules/index untuk query tanpa limit pada realtime, validasi field di server, dan perilaku saat delete gagal.

### 17.2 OHLC untuk kartu P/L dan sertifikat trade
- Fungsi publik internal `fetchBarsRange(fromSec,toSec)` membaca `accounts/{accountId}/marketBars`.
- Percobaan query berurutan:
  1. `time >= floor(fromSec)` dan `time <= ceil(toSec)`, `orderBy(time asc)`, `limit(500)`.
  2. Query rentang yang sama dengan `limit(250)`.
  3. Fallback `orderBy(time desc).limit(250)` tanpa filter rentang.
- Percobaan berikutnya dipakai bila query sebelumnya menghasilkan kosong atau error; fallback terakhir mengembalikan data terbaru yang tersedia. Karena fallback ketiga tidak membatasi waktu, pemanggil tetap perlu menyaring simbol/waktu.
- Trade context menghitung padding dari durasi trade, lalu membersihkan candle dan mencocokkan simbol. State hasil cache membedakan loading, ok, empty, unsupported, dan error; cache sementara digunakan untuk menekan fetch berulang.
- Data OHLC bersumber dari koleksi marketBars yang dikirim EA/webhook dan tidak menjamin seluruh candle historis tersedia. UI tidak boleh mengasumsikan candle lengkap.

## 18. Source audit lanjutan — Terminal Chart dan AI assistant

### 18.1 Container dan lifecycle
- Runtime Terminal Chart adalah `src/terminal/pages/terminal.ts`, berisi dokumen HTML yang dimuat ke iframe melalui `srcdoc`.
- Host menunggu iframe load untuk menghilangkan busy state.
- Perubahan tema host menandai dokumen iframe stale; dokumen dibangun ulang saat view Terminal aktif. Jika view tidak aktif, reload ditunda sampai view dibuka. Tombol reload manual juga tersedia.
- Konsekuensi: state yang hanya hidup di dalam iframe dapat hilang ketika tema berubah dan iframe dibangun ulang. Jangan menganggap chat history atau state widget otomatis persisten.

### 18.2 AI request
- Browser mengirim POST JSON ke endpoint same-origin `/api/gemini`.
- Body yang terlihat pada runtime: `{ contents, model: "gemini-2.5-flash" }`.
- Respons sukses dibaca dari `candidates[0].content.parts[0].text`; error HTTP menampilkan `data.error` bila tersedia.
- Sebelum request, runtime mencoba mengambil konteks akun terbaru melalui `window.parent.__FXAI.buildPromptFresh()`. Jika tidak tersedia atau gagal, request tetap berjalan tanpa konteks EA tersebut.
- Konteks EA ditambahkan ke pesan user yang dikirim saat itu, tetapi tidak dimasukkan ke objek `userMsg` yang disimpan ke chat history.
- Chat history percakapan disimpan dalam variabel JavaScript `chatHistory` pada dokumen iframe; tidak ditemukan penyimpanan persistent pada potongan alur pengiriman ini. Reload iframe berpotensi menghapus riwayat.
- Upload gambar: FileReader membaca file sebagai Data URL, base64 diambil dari bagian setelah koma, lalu dikirim sebagai `inlineData: {data,mimeType}` bersama teks prompt. Jika teks kosong, prompt default adalah permintaan analisis teknikal chart.
- Model yang diminta dari client adalah `gemini-2.5-flash`. Konfigurasi server, pembatasan ukuran/tipe file, sanitasi, autentikasi endpoint, dan pengelolaan secret harus diaudit di route API tersendiri; jangan menyimpulkan dari client saja.

### 18.3 Batas verifikasi
- Source client membuktikan endpoint, format request, model yang diminta, parsing respons, serta cara konteks akun/gambar disertakan.
- Belum cukup untuk menyatakan provider benar-benar menerima request atau model berhasil merespons dalam produksi. Belum dilakukan runtime test.
- Belum selesai diaudit: konfigurasi widget/chart internal penuh, simbol/parameter TradingView, penyimpanan chart layout, API route `/api/gemini`, rate limit, autentikasi, dan error handling server.

## 19. Status kelengkapan audit (belum final)
Dokumen ini masih merupakan audit bertahap, bukan sertifikasi bahwa seluruh perilaku runtime sudah tervalidasi. Bagian yang masih wajib dituntaskan sebelum redesign:
1. Peta setiap view akun: sumber data, field yang dibaca, formula, interaksi tulis, dan state kosong/error/permission.
2. Skema lengkap normalisasi history dan payload webhook/EA (termasuk nested positions, orders, exposure, bars, mtf, fibo, sig, lv, stats).
3. Seluruh rumus backtest dan QDOM serta skema IndexedDB/storage key lengkap.
4. Detail route server AI, konfigurasi Terminal Chart, serta semua endpoint API dan integrasi.
5. Golden Zone Confluence: data dependencies, API, formula, persistensi, access gating.
6. Firestore rules/indexes, verifikasi runtime read-only, dan matriks acceptance test.
7. Audit semua file source pembentuk runtime agar tidak ada view/alias atau API yang terlewat.

Tidak ada perubahan pada kode aplikasi dalam pembaruan dokumentasi ini. Repo `funded-journey` tetap hanya referensi baca.


## 20. Registry lengkap modul dan submenu

Sumber: `src/terminal/meta.ts`, `src/terminal/pages.ts`, dan `src/app/api/terminal-page/[name]/route.ts`.

### 20.1 Modul mandiri
| Modul | Runtime / route | Level default | Catatan |
|---|---|---:|---|
| Terminal Chart | `/t/terminal` → `terminal.ts` | member | iframe chart + AI |
| Backtest Lab | `/t/backtest` → `backtest.ts` | member | simulator lokal + snapshot cloud |
| Quantum DOM | `/t/qdom` → `qdom.ts` | vip | order-flow/market feed |
| Golden Zone Confluence | `/vip-indicator` | vip | halaman request akses TradingView; indikator berjalan di TradingView, bukan runtime HTML akun |

### 20.2 Modul akun dan view ID
Semua modul di bawah memakai runtime tunggal `akun.ts`; registry hanya membatasi view yang terlihat. Karena itu, jangan menduplikasi runtime atau mengubah ID DOM saat redesain.

| Modul | View yang diaktifkan |
|---|---|
| Account Dashboard | `overview` |
| Market Analysis | `mtf`, `liq`, `kl` |
| Trade Management | `control`, `positions`, `orders`, `history` |
| Performance | `analytics`, `calendar`, `portfolio`, `edge` |
| Risk & Compliance | `risk`, `compliance`, `challenge` |
| Signal Center | `sig` |
| Trading Journal | `journal` |
| Account Manager | `accounts` |
| Command Intelligence | `intel` |
| Share Center | `share` |
| News | `overview`, `news` |

View ID yang benar-benar ada di dokumen akun: `overview, control, positions, orders, history, analytics, calendar, portfolio, risk, news, accounts, mtf, sig, edge, journal, challenge, compliance, share, kl, liq, intel`.

### 20.3 Pemetaan renderer akun yang ditemukan
Runtime melakukan render terpusat melalui `renderAllNow()`. Fungsi yang teridentifikasi:
- Account / live state: `renderEaStrip`, `renderOverview`, `renderPositions`, `renderOrders`, `renderHistoryTab`, `renderAccountInfo`, `renderAccountsTable`, `setStatus`.
- Kinerja dan kalender: `renderAnalytics`, `renderCalendar`, `renderPortfolio`, `renderRisk`, `renderMarginGuard`, `renderAlerts`.
- News: `renderNews`, `renderManualCalendarUI`.
- Market analysis: `renderMTF`, `renderLevels`, `renderSig`; view `liq` dan `kl` juga ada di DOM.
- Signal/edge: `renderSigLog`, `renderCalib`, `renderEdge`.
- Journal/challenge/compliance: `renderJ`, `renderCh`, `renderCp`.
- Intel/share: `renderIntel`, `renderKpis`, `renderFlow`, `renderInsights`, `renderDonut`, `renderPerK`, `renderTimeline`, `renderStatus`, `renderPayback`, `renderWdLog`, `renderFirmTable`, `renderLedger`, `renderRoiPng`, `renderAdv`, `renderModalTradeList`.
- Control actions: `renderCommands` beserta command dispatcher yang mengantrekan aksi ke koleksi commands.

Catatan penting: `renderAllNow()` merender banyak panel secara bersama, tidak hanya panel yang sedang terlihat. Scope view pada server terutama menyembunyikan tab/section; itu bukan jaminan bahwa data loader, listener, atau kalkulasi runtime ikut diisolasi per submenu. Redesain harus mempertahankan perilaku listener bersama sampai ada audit/perubahan arsitektur terpisah yang disetujui.

### 20.4 Hak akses khusus
- Level default semua alat akun pada registry adalah `verified`, dapat dioverride lewat `siteSettings/tradingTools.minLevels`.
- View `control` berisi kontrol owner-only. Route menyaring view tersebut untuk akun biasa / mode lihat-sebagai.
- `terminal-page` memvalidasi nama modul, status ready, session cookie, level efektif, dan konfigurasi minimum level sebelum mengirim HTML.
- Alias submenu bukan endpoint data baru; alias mengarah ke `akun` yang sama.

## 21. Golden Zone Confluence — batas sistem yang terverifikasi

### 21.1 Halaman dan request akses
- Halaman `/vip-indicator` memakai `VipIndicatorPanel`.
- Panel mengecek user dan level efektif VIP. Non-VIP melihat penjelasan upgrade, bukan form request.
- GET `/api/member/vip-indicator`: memvalidasi user, menghitung akses berdasarkan `siteSettings/tradingTools.minLevels["golden-zone-vip"]` atau default registry `vip`, lalu membaca `vipIndicatorRequests/{uid}`.
- GET mengembalikan `status`, `tvUsername`, `reviewReason`, `requestId`, `featureType`, dan `scriptUrl` hanya jika status approved.
- POST endpoint menerima `tvUsername`, trim dan menghapus awalan @, memvalidasi panjang 2–60 serta karakter alfanumerik, titik, dash, underscore.
- POST melakukan merge ke `vipIndicatorRequests/{uid}` dengan field `source`, `type`, `featureType`, `requestId`, `scriptSlug`, `scriptTitle`, `tvUsername`, `userId`, `userEmail`, `status=pending`, `reviewReason`, `updatedAt`, `createdAt`. Existing createdAt dipertahankan.
- Request baru mengirim notifikasi admin kategori `membership_vip` ke deep link `/dashboard/submissions`.
- Link script TradingView dikembalikan hanya setelah approved. URL script adalah konstanta di server.
- Batas: source aplikasi hanya mengelola permintaan dan status akses. Kode Pine/indikator privat tidak berada di repository ini; formula internal yang benar-benar dieksekusi TradingView tidak dapat didokumentasikan dari source ini. Preview SVG dan deskripsi fitur bukan bukti implementasi formula indikator.

## 22. Batas audit route AI
Dalam tree branch `main` yang diperiksa, file `src/app/api/gemini/route.ts` tidak ditemukan. Client Terminal Chart memanggil `/api/gemini`, tetapi handler endpoint tidak teridentifikasi di tree tersebut. Karena itu autentikasi server, validasi payload, provider credential, pembatasan ukuran gambar, rate limit, dan error mapping endpoint tidak boleh diasumsikan. Ini adalah gap integrasi yang perlu dituntaskan sebelum dokumentasi dapat disebut lengkap.

## 23. Checklist per submenu — status pemetaan source

| Submenu / modul | Runtime teridentifikasi | Data & kalkulasi terpetakan | Write / aksi terpetakan | Runtime test |
|---|---|---|---|---|
| Account Dashboard | Ya | Sebagian | Sebagian | Belum |
| Market Analysis / MTF | Ya | Sebagian | N/A / sebagian | Belum |
| Liquidity | Ya | Belum lengkap | N/A | Belum |
| Key Levels | Ya | Sebagian | Sebagian | Belum |
| Trade Management / Control | Ya | Sebagian | Ya, command queue | Belum |
| Positions | Ya | Sebagian | Aksi command | Belum |
| Orders | Ya | Sebagian | Aksi command | Belum |
| History | Ya | Sebagian | N/A | Belum |
| Analytics | Ya | Sebagian | N/A | Belum |
| Calendar | Ya | Sebagian | N/A | Belum |
| Portfolio | Ya | Sebagian | N/A | Belum |
| Risk | Ya | Sebagian | Sebagian | Belum |
| News | Ya | Ya untuk manual newsEvents | Add/delete | Belum |
| Accounts | Ya | Sebagian | Pemilihan akun lokal | Belum |
| Signal Center | Ya | Sebagian | Sebagian | Belum |
| Edge Lab | Ya | Sebagian | Sebagian | Belum |
| Journal | Ya | Belum lengkap | Belum lengkap | Belum |
| Challenge | Ya | Sebagian | Belum lengkap | Belum |
| Compliance | Ya | Sebagian | Belum lengkap | Belum |
| Share Center | Ya | OHLC/recap sebagian | Export/share | Belum |
| Command Intelligence | Ya | Belum lengkap | Sebagian | Belum |
| Terminal Chart | Ya | Sebagian | AI request | Belum |
| Backtest Lab | Ya | Sebagian | Snapshot/export/import | Belum |
| Quantum DOM | Ya | Sebagian | State/alerts sebagian | Belum |
| Golden Zone Confluence | Ya (halaman request) | Formula indikator eksternal tidak tersedia | Request akses | Belum |

Status “sebagian” berarti view/runtime sudah ditemukan, tetapi belum seluruh field input, transformasi/formula, state persistence, dan cabang error ditelusuri. Tabel ini sengaja tidak menyatakan selesai. 


## 24. Detail kalkulasi dan aksi submenu akun (source-level)

### 24.1 Account Dashboard / Overview
- Input utama: snapshot dokumen akun aktif; memakai identitas `login`, `server`, `company`, `currency`, `leverage`, waktu snapshot, posisi dan pending orders, balance/equity/floating PnL, serta konfigurasi/risk flags EA.
- Status koneksi di UI dihitung dari umur snapshot: LIVE ≤20 detik, STALE ≤60 detik, selebihnya OFFLINE. Ambang ini adalah tampilan client dan jangan disamakan dengan validasi server.
- EA strip menampilkan EA/SYNC, trend direction/persentase, sesi, news blackout, lockout/loss guard, dan min-hold.
- Alert lokal menandai EA pause, lockout, loss guard, news blackout, daily/overall loss utilization (70% warning, 90% danger), margin level rendah, margin rule, dan posisi tanpa SL. Ini adalah alert UI; aturan eksekusi tetap berada di EA/server.

### 24.2 Positions, Orders, History
- Positions memakai `account.positions`; Orders memakai `account.pendingOrders`; History memakai `historyCache` dari subkoleksi history.
- Tabel posisi/order dibangun melalui `positionTable(filteredPositions(),...)` dan `orderTable(filteredOrders())`; history memakai `filteredHistory()` dan `historyRowsTable()`.
- Riwayat bertambah per 300 baris melalui tombol “Tampilkan lagi”; tidak berarti query Firestore baru setiap klik.
- Operasi close/EA on-off/sync/open order diarahkan ke command queue, bukan mengubah posisi MT5 secara langsung dari browser. Detail kontrak command ada di bagian 12.

### 24.3 Analytics
- Input: `historyCache` dan `calcStats()`.
- Menghitung closed trades, wins/losses dari tanda `netProfit`, win rate, best/worst trade, average net per trade, dan average `durationSec`.
- Donut hasil menang/kalah menggunakan jumlah trade positif/negatif; trade netProfit nol tidak masuk win/loss denominator chart.
- Seluruh angka adalah turunan dari histori yang berhasil dimuat, sehingga coverage histori memengaruhi hasil.

### 24.4 Calendar
- Kalender memakai `dayMap()` yang menggabungkan ringkasan harian dan history yang tersedia. Sel bertanda sumber daily dapat hanya berisi total harian, bukan rincian trade.
- Modal hari mengambil history yang `day` atau turunan `closeTime`-nya cocok dengan tanggal. Jika tidak ada detail, UI memberi tahu bahwa hanya agregat harian yang tersimpan.
- Navigasi bulan mengubah state bulan client-side. Timezone kalender mengikuti helper offset yang digunakan runtime; jangan mengganti perhitungan hari ke timezone browser tanpa mengaudit offset tersebut.

### 24.5 Portfolio
- Input: account snapshot, `buildBalanceCurve()`, dan `coverage()`.
- Modal awal menggunakan nilai coverage bila tersedia, jika tidak memakai titik awal kurva.
- Menghitung net P/L all-time = balance terbaru − modal awal; return = net P/L / modal awal; current/max drawdown dari peak balance pada kurva.
- Titik gap pada kurva dilewati untuk penghitungan drawdown agar periode tanpa data tidak dianggap sebagai observasi.

### 24.6 Risk
- Input utama: margin level, positions, daily/overall loss percentage dan room, daily/overall limits, starting/day-start balance, equity, risk per position, dan exposure.
- Margin gauge hanya berlaku bila ada posisi/margin valid. UI memberi label berdasarkan margin level (di bawah 100%, di bawah 200%, dan area lebih tinggi).
- Jika field risk/drawdown EA tersedia, UI memprioritaskan angka EA. Fallback lokal digunakan untuk field yang tidak tersedia.
- Nilai risk per posisi dan exposure hanya dapat dijumlahkan bila field terkait benar-benar ada pada payload; jangan mengisi nilai yang hilang dengan asumsi.

### 24.7 Journal
- Journal melekat pada account aktif: `accounts/{accountId}/journal/{historyTicketKey}`.
- Baris journal dipasangkan ke trade history berdasarkan key ticket; field UI yang diedit: `tag`, `rate`, `note`.
- Saat change, objek lokal `J[key]` diperbarui dan disimpan ke localStorage melalui key `ffx_j_{accountId}`; Firestore ditulis dengan `set(...,{merge:true})`.
- Jika Firestore menolak, UI memberi toast bahwa journal tersimpan lokal. Local cache bukan bukti bahwa cloud write berhasil.
- Journal tidak mengubah dokumen history MT5.

### 24.8 Challenge dan Monte Carlo
- Parameter localStorage `ffx_p_{accountId}`: start, target, dd, tot, days, cons. Field start/target/daily loss/overall loss mengikuti EA bila dikirim dan dikunci dari edit lokal; days dan cons adalah parameter lokal.
- Challenge memakai equity saat ini, closed history netProfit per hari, dan floating P/L (equity − balance).
- Profit = equity − modal awal; target = start × target%; daily loss terpakai memakai negative day P/L; total loss memakai start − equity.
- Consistency = best positive day / total closed-history net profit × 100% (jika total positif); trading days berasal dari helper history.
- Monte Carlo sampling ulang netProfit per trade dengan replacement, 1000 simulasi, horizon N 20–500, memeriksa target dan batas total loss. Mengasumsikan trade independen dan lot tetap; bukan forecast terjamin. Jalur visual hanya subset simulasi, ringkasan memakai median/P5/P95 dan drawdown median/P95.

### 24.9 Compliance
- `cpEval()` memeriksa antara lain durasi minimum trade, ukuran lot relatif median, kenaikan lot setelah loss (martingale), overlap posisi berlawanan/hedging, trade di sekitar high-impact news, daily loss dan total loss.
- Sumbernya gabungan history, positions, news feed, account snapshot, dan parameter lokal Challenge/Compliance.
- Skor 0–100, pass/warn/fail, dan bukti ditampilkan per check. Beberapa checks memerlukan event news agar bisa dievaluasi; bila tidak ada news, status dapat “not available”, bukan otomatis lulus.

### 24.10 Edge Lab
- Heatmap mengelompokkan histori berdasarkan hari dan jam, menjumlahkan jumlah trade dan net P/L.
- Segmentasi dapat memakai sesi, hari, arah, atau journal tag; tabel menampilkan trade count, win rate, profit factor, expectancy, dan net.
- MAE/MFE menggunakan koleksi signal logs (bukan eksekusi trade aktual), field `res`, `mfe`, `mae`. UI secara eksplisit membedakan data sinyal terlacak dari trade yang benar-benar dieksekusi.

### 24.11 Signal Center
- Snapshot account fields `sig` berisi setup per timeframe; `lv` berisi key levels; signal log berasal dari koleksi `signals`.
- MTF renderer memakai `mtf` untuk valid/dir/above/below/AO dan buy/sell ladder, `fibo` untuk ladder aktif, level SL/TP, BE, reentry, lot dan jumlah posisi.
- Signal log menampilkan waktu, TF, arah, stage, score, entry price, SL/TP/RR, outcome, jarak harga, session/regime, dan flags.
- Calibration mengelompokkan hasil sinyal selesai per TF/score/session/regime/arah. Hasil TP/SL dilacak berdasarkan rule EA; timeout setelah 30 candle timeframe sinyal. Statistik win rate dan expectancy harus dibaca bersama ukuran sampel dan Wilson 95% lower bound.
- Filter TF dan opsi signal disimpan di localStorage: `fx_sig_tfs`, `fx_sig_opt`.

### 24.12 News
- News otomatis dari calendar feed EA dan event manual `newsEvents` tampil dalam satu konteks tetapi sumbernya berbeda. Event manual dapat dihapus; event otomatis bukan dikelola dari form manual.
- Alert dan compliance membaca news impact/time; format timestamp harus dijaga konsisten (feed server dan input manual memiliki representasi waktu yang berbeda).

### 24.13 Intel dan Share
- Intel menggabungkan status snapshot, coverage histori, rekonstruksi modal, drawdown, exposure, MTF, signal, closed history, dan statistik untuk integrity/survival/market alignment.
- Share/recap memakai account, history, daily PnL, dan marketBars OHLC untuk kartu trade. OHLC bisa kosong/parsial; UI harus mempertahankan state unsupported/empty/error dan tidak boleh menggambar candle sintetis seolah data aktual.
- Detail seluruh subpanel Intel (capital flow, payout/withdrawal ledger, firm table, ROI) masih memerlukan field-by-field tracing tambahan; label fungsi renderer saja belum cukup untuk memastikan semua input dan rumus.

## 25. Source audit progress — update
Bagian 24 memperluas pemetaan field dan kalkulasi untuk Dashboard, Positions/Orders/History, Analytics, Calendar, Portfolio, Risk, Journal, Challenge/Monte Carlo, Compliance, Edge, Signal Center, News, Intel, dan Share. Ini tetap source-level static audit. Belum ada pengujian akun live, validasi Firestore rules/indexes, atau pembuktian bahwa setiap cabang error/reconnect berfungsi di produksi.


## 26. Backtest Lab — storage dan simulator source audit

### 26.1 Penyimpanan lokal
- IndexedDB database: `ffx_bt`, versi 1, object store tunggal `kv`. API helper menyediakan get/set berbasis key; nilai sesi disimpan sebagai object.
- LocalStorage yang teridentifikasi langsung: `ffx_theme`, `fx_low`, `ffx_bt_cloud_redirect_migration`; konfigurasi dan indikator menggunakan konstanta key `LS_CFG` dan `LS_IND` (nilai konstanta perlu dicatat dari source sebelum dianggap sebagai daftar final).
- State simulasi runtime memuat data candle typed arrays, cursor/replay, posisi, pending, closed, balance/initial, equity points, peak/maxDD, rule breach/violations, drawings, timeframe/view, indicators dan config.
- Cloud snapshot version 2 disimpan per UID di `users/{uid}/backtestSnapshots/latest` dan chunks subcollection; data candle diserialisasi ke array lalu dihidrasikan kembali ke Float64Array saat restore.
- Cloud save menghapus chunk lama sebelum menulis chunk baru. UI perlu menjaga urutan operasi ini dan error/backup state; jangan mengubah skema chunk atau path saat redesain.

### 26.2 Data market
- Binance Spot REST kline dipanggil melalui host utama `api.binance.com`, fallback `data-api.binance.vision`.
- Request mengambil maksimal 1000 candle per batch, mengulang mundur via endTime sampai jumlah yang diminta atau data habis. Normalisasi menyimpan timestamp detik dan OHLC.
- Timeframe turunan dibentuk dari candle base dengan agregasi open pertama, high maksimum, low minimum, close terakhir; candle berjalan dibatasi sampai cursor replay untuk mencegah look-ahead.

### 26.3 Mesin simulasi
- `processCandle()` memproses pending order terlebih dahulu, mengecek kondisi fill limit/stop dan margin, lalu mengelola posisi yang sudah ada dari candle sebelumnya.
- Jika pada candle fill yang sama SL dan TP sama-sama tersentuh, SL dianggap terjadi lebih dahulu (konservatif). Untuk pending LIMIT, TP pada candle fill hanya dianggap valid bila close candle juga melewati TP, untuk menghindari asumsi urutan intrabar yang tidak diketahui.
- `checkRules()` mengevaluasi target profit, daily loss berdasarkan day-start equity, overall loss dengan static/trailing mode dan basis yang dipilih, serta margin rule. Saat stop-on-breach aktif, posisi ditutup, pending dihapus, sesi dipause dan breach direkam.
- Risk sizing dari SL: riskMoney = balance × risk%; jarak SL = |entry − SL|; lots = floor(riskMoney / (jarak × contract) × 100) / 100, lalu minimum 0.01 lot.
- Rewind menggunakan checkpoint state (posisi, pending, panjang closed, equity/rule state) sampai 1200 langkah; bukan sekadar memindahkan visual cursor.
- CSV export mencakup ID, side, lots, open/entry, close/exit, SL/TP, reason, R, commission dan PnL. PNG export memakai engine sertifikat bersama.

### 26.4 Batas simulator
- Candle OHLC tidak memuat urutan tick intrabar. Aturan konservatif untuk SL/TP pada candle yang sama adalah pendekatan simulator, bukan rekonstruksi eksekusi broker.
- Perhitungan margin/contract, spread, commission, slippage, pending fill, BE/auto TP, dan prop rules harus dipertahankan; beberapa formula tambahan masih perlu ditelusuri per helper sebelum audit numerik dinyatakan lengkap.

## 27. Quantum DOM — feed dan analitik source audit

### 27.1 Feed utama
- Candle REST memakai host Binance Spot atau Futures berdasarkan pilihan host; fallback mencoba host pasar alternatif. Initial history: 600 candle untuk mobile-lite, 1500 untuk Futures, 1000 untuk Spot.
- Depth REST memakai 500 level untuk mobile-lite dan 1000 selain itu.
- WebSocket combined stream: `{symbol}@kline_{tf}/{symbol}@aggTrade`.
- Kline update memperbarui candle berjalan dan menandai analisis ulang saat candle close. Aggregate trade memperbarui last price/high/low, menyimpan flow rolling 5 menit, dan menambah tape.
- Depth dan HTF candle dimuat terpisah. HTF meminta hingga 500 candle per timeframe. Saat ganti simbol/host, koneksi lama ditutup dan token request mencegah hasil request lama menimpa state simbol baru.
- Jika WS stale/blocked, modul mempunyai polling/fallback terpisah; interval spesifik tiap subsystem masih perlu dicatat lengkap sebelum audit cadence dinyatakan final.

### 27.2 Zona dan order-flow
- Analisis zona menggunakan candle tertutup (candle terakhir yang masih berjalan dikeluarkan) agar zona tidak berkedip. ATR, EMA, swing points, equal highs/lows, liquidity pools dan sweep menjadi input struktur.
- Kekuatan buyer/seller menggabungkan depth dekat harga (40%), taker buy volume pada 20 candle (30%), dan flow aggTrade rolling (30%); komponen yang tidak tersedia dikeluarkan dan bobot dinormalisasi ulang. Output juga mencakup delta dan volume buy/sell dalam unit lot internal.
- Liquidity analytics membangun equal-high/equal-low pools dari swing, mendeteksi break/sweep dan mengukur reaksi sesudahnya. Parameter toleransi berbasis ATR dan swing lookback.
- Multi-timeframe zones dibangun dari candle tertutup HTF dan menggabungkan zona yang belum broken.
- Modul Liquidity Map mengambil Futures klines, open interest history, dan top long/short position ratio. Bila OI tidak tersedia, source memiliki estimasi internal berbasis volume candle; hasil estimasi bukan data OI exchange dan perlu diberi label berbeda.
- Modul chart/replay tambahan dapat mengambil candle dari akun EA atau Binance sesuai mode. Source EA dan Binance diberi identitas berbeda; offset harga dipakai untuk menyelaraskan feed.

### 27.3 Subsistem yang ditemukan
- Core DOM, tape, wave, depth walls, supply/demand zones, liquidity/sweep, absorption, CVD/flow, premium/discount, HTF zones, market strength, session/news panel, signal/plan, liquidity map, futures flow/whale analysis, Fibonacci/value zones, scanner dan scalp mode.
- Scanner/scalp state mengubah timeframe ke 1m dan dapat menyimpan timeframe sebelumnya untuk restore saat mode dimatikan.
- Daftar fungsi yang ditemukan di source mencakup `buildZones`, `analyze`, `htfBuild`, `calcStrength`, `anaCalc`, `lqLoad/lqCalc`, `fvCalc`, `crFetch/crAnalyze`, `srchTick`; nama fungsi bukan spesifikasi formula lengkap. Setiap modul harus tetap ditelusuri lebih lanjut sebelum rumusnya diklaim selesai.

### 27.4 Persistensi dan batas
- Storage helper menggunakan localStorage prefix/key family `qd_`; direct static scan menemukan beberapa key eksplisit seperti `qd_scalp`, `qd_scalpprev`, `qd_tf`. Setting margin rule menggunakan `ffx_marginrule`.
- Tidak ditemukan IndexedDB di QDOM runtime.
- Exact complete qd key inventory, polling intervals per subsystem, alert notification permission behavior, dan semua parameter rumus zone/scanner masih perlu diekstrak.

## 28. Audit akhir yang masih harus ditutup
Walaupun semua submenu sudah terdaftar dan sebagian besar alur utamanya sudah dipetakan, audit teknis belum boleh disebut lengkap sampai:
- semua helper formula Backtest (spread, commission, slippage, margin, contract, BE, trailing, TP/SL, prop-rule basis) dibandingkan dengan expected values;
- seluruh interval QDOM, symbol mapping, feed host switching, stale fallback, storage keys dan formula per subsistem dicatat;
- field-by-field mapping seluruh panel Intel/Share/Portfolio/Compliance/Challenge diverifikasi;
- schema journal, signals, history, account nested arrays dan webhook writer dibandingkan langsung;
- route API AI yang dipanggil client ditemukan atau dipastikan memang tidak ada di branch;
- seluruh Firestore security rules/indexes dan runtime states diuji read-only;
- acceptance tests disusun untuk semua modul dan submenu, desktop/mobile, akses member/verified/VIP/admin, data kosong/stale/offline dan permission denied.


## 29. Backtest Lab — formula lanjutan yang diverifikasi

### 29.1 Mark-to-market dan margin
- Floating P/L per posisi = arah × (mark − entry) × lots × contract. Mark BUY menggunakan close candle; SELL menggunakan close + spread.
- Equity = balance + jumlah floating P/L.
- Used margin = jumlah marginPerLot(mark) × lots pada seluruh posisi.
- Margin limit = (equity atau balance sesuai `marginBase`) × `marginPct` / 100.
- Formula rinci `marginPerLot()` memanggil helper instrumen dan leverage; perlu validasi per instrumen karena contract/leverage berbeda. Jangan menyederhanakan seluruh simbol menjadi satu ukuran contract.
- P/L close gross = arah × (exit − entry) × lots × contract; commission dikurangi sebagai `comm × lots`; net ditambahkan ke balance.
- R multiple = net P/L / (|entry − SL awal| × lots × contract). Jika tidak ada SL awal, R adalah null.
- MFE/MAE dicatat sebagai jarak harga dari entry, belum dikalikan lot/contract.

### 29.2 Eksekusi dan bracket
- Market BUY masuk pada close + spread; market SELL pada close.
- Pending classification membedakan limit/stop relatif terhadap bid/ask dan `band() = max(spread × 1.2, 2 ticks)`; order yang terlalu dekat market ditolak.
- Auto SL distance = input Auto SL bila positif, selain itu ATR(14), minimum 5 ticks.
- RR preset menghitung TP = entry ± |entry − SL| × RR. Jika custom, TP tidak dihitung otomatis oleh helper RR.
- Pending order yang fill tetap diperiksa margin. Fill dan SL/TP pada candle yang sama menggunakan urutan konservatif: SL lebih dahulu; TP pada limit perlu candle close melewati TP.
- Posisi yang telah terbuka sebelum candle berjalan: bila SL dan TP sama-sama tersentuh, SL menang. Gap open diperhitungkan dengan harga exit konservatif melalui min/max antara level dan open.
- Reversal posisi, drag level, manual close, cancel pending, and close-all mengubah state lokal simulasi dan disimpan ke IndexedDB, bukan dikirim ke broker.

### 29.3 Max Floating Loss
- Risiko posisi = |entry − SL| × lots × contract.
- Batas efektif = initial balance (atau cfg.balance fallback) × (Max FL% − buffer%) / 100.
- Order dengan SL yang risikonya melebihi batas ditolak; posisi tanpa SL boleh dibuka tetapi diberi grace timer (default 30 detik; konfigurasi dibatasi 5–600 detik), kemudian ditutup otomatis jika SL belum dipasang.
- Ketika tab background menyebabkan timer tick gap lebih dari 2.5 detik, gap tersebut ditambahkan ke timer agar grace period tidak habis saat tab tidak aktif.
- SL yang digeser ke sisi profit/BE lolos batas risiko; SL yang memperbesar risiko diperiksa kembali.

### 29.4 Drawdown dan prop rules
- Peak equity diperbarui dari equity mark-to-market; max DD = peak equity − current equity; max DD% = DD / peak × 100.
- Balance peak dicatat terpisah.
- Daily loss = dayStartEq − current equity. Pergantian hari mengikuti tanggal UTC dari timestamp candle.
- Overall allowance = initial × overall%. Static floor = initial − allowance. Trailing floor = selected peak (equity peak atau balance peak) − allowance.
- Jika breach dan stop-on-breach aktif, semua posisi ditutup pada mark, pending dihapus, breach disimpan dan replay dijeda.
- Rule breach dideduplikasi per tipe dan tanggal UTC.

### 29.5 Replay dan persistence
- Replay multi-timeframe mengagregasi candle base ke timeframe terpilih. Candle berjalan hanya dihitung sampai cursor aktif, mencegah look-ahead dari candle base berikutnya.
- Step dan play memproses candle berurutan; rewind memulihkan checkpoint transaksi/equity/rules hingga batas 1200 checkpoint.
- Local IndexedDB `ffx_bt` object store `kv` menyimpan sesi terakhir key `last` dengan version 1; debounce write 1500 ms. Auto cloud save dijalankan tidak otomatis dari persist path (pemanggilan scheduleCloudSave dikomentari).
- Cloud snapshot v2 adalah fitur save/restore terpisah; jangan menganggap semua perubahan lokal otomatis tersinkron cloud.

## 30. Quantum DOM — feed lifecycle dan key inventory

### 30.1 Feed lifecycle dan fallback cadence
- Kline initial load: mobile-lite 600; Futures 1500; Spot 1000.
- Depth initial/refresh: mobile-lite 500 level; lainnya 1000. Refresh dijalankan oleh heartbeat utama bila umur depth >4 detik mobile-lite atau >2.5 detik desktop.
- Heartbeat utama berjalan tiap 1 detik. Jika WebSocket tidak ada atau pesan terakhir >20 detik, dan percobaan WS sebelumnya >6 detik, koneksi dibuka ulang.
- Bila aggTrade WS tidak diterima selama >5 detik, REST aggTrades dipanggil dengan jeda minimal 2 detik. Bila kline WS tidak diterima selama >6 detik, REST klines limit 2 dipanggil dengan jeda minimal 3 detik.
- HTF klines dimuat ulang bila sudah >120 detik. Setiap HTF yang aktif meminta maksimal 500 candle.
- Kline analisis diproses ulang jika candle baru/close terdeteksi atau pada setiap tick heartbeat ketiga. Analisis zona memakai candle terakhir yang sudah close.
- Liquidity Map refresh minimal 60 detik saat fitur aktif. Calendar/news memiliki tick terpisah.
- WebSocket combined stream memakai kline + aggTrade. Duplicate aggTrade ID diabaikan; flow disimpan rolling 5 menit.
- Pergantian symbol/host menutup WS lama dan token request mencegah respons lama menimpa simbol baru.

### 30.2 Storage keys yang ditemukan
Key literal yang ditemukan pada QDOM runtime (sebagian berupa setting umum dan subpanel):
`qd_log`, `qd_tf`, `qd_mode`, `qd_alon`, `qd_alsnd`, `qd_alntf`, `qd_aldist`, `qd_n`, `qd_lot`, `qd_lots`, `qd_thm`, `qd_frmode`, `qd_src`, `qd_om`, `qd_ov`, `qd_ou`, `qd_view`, `qd_sym`, `qd_syms`, `qd_fav`, `qd_plbal`, `qd_plentry`, `qd_nwimp`, `qd_nwccy`, `qd_nwdamp`, `qd_pdf`, `qd_crint`, `qd_crsrc`, `qd_crcount`, `qd_brkalert`, `qd_lqopen`, `qd_lqwin`, `qd_lqrng`, `qd_lqcon`, `qd_whbasis`, `qd_presaved`, `qd_scalp`, `qd_scalpprev`, `qd_anaacc`.
- Feature layer flags: `qd_fxliq`, `qd_fxcvd`, `qd_fxpd`, `qd_fxheat`, `qd_fxplan`, `qd_fxnews`.
- Advanced signal panel separately uses `qs_min`, `qs_notif`, `qs_snd`, `qs_lay`, `qs_preset`, `qs_fv`, `qs_ev`.
- Some keys may be read through key maps/helpers rather than literal direct calls; this list is source-scan inventory, not a guarantee no dynamically composed key exists.

### 30.3 Confirmed formula fragments
- ATR(14) uses true range max(high-low, |high-prevClose|, |low-prevClose|), initial simple average then Wilder smoothing.
- Supply/demand detector rejects source candles with range >1.5 ATR; impulse is measured by the next three closes relative to source body and classified against configured ATR thresholds. Zone width is clamped to 0.2–1.3 ATR.
- Liquidity pools cluster up to last 60 swing highs/lows within `eqTol × ATR`; cluster requires at least two touches. First subsequent breach is classified sweep if close returns through level, otherwise broken/tembus. Sweep reaction is measured over next five bars in ATR units.
- CVD = cumulative sum of (2 × taker-buy-volume − total-volume). Divergence compares last two swing highs/lows and requires price extension >0.05 ATR with opposite CVD direction.
- Absorption scan considers recent bars with range ≤1.2 ATR and volume ratio above configured threshold, then tests imbalance/price response.
- Buyer strength combines DOM bid/ask quantity inside radius max(1.5 ATR, 0.05% price) at 40%, taker-buy share over last 20 candles at 30%, and aggTrade buy share over rolling five minutes at 30%. Missing component weights are renormalized; default neutral 50 if none.
- Trend direction switches only after buyer strength reaches ≥55 or ≤45 and a 20-second hold has elapsed; EMA and HH/LL structure modes use their own direction rule.
- Liquidity Map constructs long/short liquidation estimates from OI changes, leverage tiers, taker-buy ratio and price bins. If OI feed unavailable, synthetic OI proxy uses recurrence `max(0, previous × 0.996 + 0.08 × candle quote volume)`; this must be labeled proxy, never exchange OI.
- FVG/structure scanner uses pivot lengths 2 and 5, sweep when wick breaks pivot and same candle closes back across it, and three-candle gap threshold `minFvg × ATR`. It scores/filters setups with trend, breakout, equal-level and other configured filters.

### 30.4 Remaining formula limits
- Full parameter defaults and formula branches for scanner scoring, whale distribution, wave/tape aggregation, heatmap walls, plan risk/margin, news damping, and Monte Carlo auxiliary module remain to be documented separately. Do not represent all QDOM analytics as complete from the formula fragments above.

## 31. API and security inventory — Trading Tools scope

- Repository tree audit menemukan `src/app/api/terminal-page/[name]/route.ts`, `src/app/api/member/vip-indicator/route.ts`, `src/app/api/admin/trading-tools/route.ts`, dan `src/app/api/webhooks/mt5-signal/route.ts` sebagai route yang berhubungan langsung dengan akses/terminal/integrasi trading.
- Client Terminal Chart memanggil `/api/gemini`, tetapi route dengan path tersebut tidak ditemukan pada tree `src/app/api` branch main yang diperiksa. Bisa jadi endpoint berasal dari rewrite/deployment eksternal atau memang tidak tersedia; harus diverifikasi lewat config/deployment sebelum UI mengandalkan endpoint tersebut.
- Tidak ditemukan file `firestore.rules` atau `firestore.indexes.json` pada tree root yang diperiksa. Rules/indexes mungkin dikelola di Firebase Console atau repo lain. Tidak boleh diasumsikan rules default.
- File `funded-journey` tetap hanya referensi baca. Tidak ada perubahan pada repository tersebut.


## 32. Kontrak webhook MT5 — schema history dan alur persistensi (referensi read-only)

Sumber implementasi producer: `farid-store/funded-journey/api/webhook.js`. Repository producer tidak diubah.

### 32.1 Autentikasi dan request
- Handler POST membaca JSON body dan memeriksa `body.token` terhadap secret server `EA_WEBHOOK_SECRET`; jika tidak tersedia/tidak cocok, respons 401.
- `body.account.login` wajib ada; dipakai sebagai document ID `accounts/{login}`.
- Payload utama: `token`, `account`, `positions[]`, `pendingOrders[]`, `exposure[]`, `history[]`, `bars`, `sig[]`, `lv[]`, `mtf[]`, `fibo[]`, `stats`, `calendar[]`, `chartBars[]`, `marketBars[]`, `sigEv[]`, `sigOut[]`, `reason`.
- Batas jumlah pada webhook: sig 8, lv 40, mtf 8, fibo 12, calendar 200, incoming history candidates 500, signal events/outcomes masing-masing 60; bars MTF menyimpan paling banyak 60 candle per timeframe.

### 32.2 History normalized contract
- History doc ID adalah string `ticket`, path `accounts/{login}/history/{ticket}`.
- `cleanObj(t)` mempertahankan field scalar/objek yang lolos sanitasi; numeric keys berikut dipaksa menjadi angka:
  `volume`, `openPrice`, `closePrice`, `openTime`, `closeTime`, `durationSec`, `profit`, `swap`, `commission`, `netProfit`, `sl`, `tp`, `avgClosePrice`, `initialSl`, `initialTp`, `initialRiskMoney`, `rMultiple`, `rNet`, `mae`, `mfe`, `maePct`.
- `ticket`, `symbol`, `type` dipaksa string. `day` dipertahankan bila format YYYY-MM-DD valid; selain itu diturunkan dari `closeTime` menggunakan tanggal UTC.
- Karena `cleanObj` mempertahankan field tambahan yang valid, schema ini tidak sepenuhnya closed; field lain seperti `exitReason` dan metadata tambahan dapat ikut tersimpan jika dikirim.
- Trade dianggap sama hanya bila day sama, seluruh daftar numerik pembanding yang ada di kode sama dalam toleransi 1e-6, dan `exitReason` sama. Perubahan trade lama memicu recompute dailyPnl untuk hari lama dan baru.
- Candidate dipilih jika migration atau closeTime >= lastHistorySync − 600 detik; maksimal 500 kandidat terbaru per request. History V saat ini 3. Migration lama memaksa initial synchronization.

### 32.3 Account snapshot nested payload
- `positions`, `pendingOrders`, `exposure` diterima sebagai array tanpa normalisasi field lengkap di webhook; bentuk detail tiap object berasal dari EA, bukan didefinisikan penuh di handler ini.
- `sig` array maksimal 8, `lv` 40, `mtf` 8, `fibo` 12, `stats` object yang disanitasi.
- `bars` menerima object keyed M15/M30/H1/H4 (case-insensitive). Candle dapat array [time,open,high,low,close,volume] atau object alias t/time/ts, o/open, h/high, l/low, c/close, v/volume/tick_volume. Timestamp millisecond dikonversi ke second; OHLC invalid ditolak; hanya 60 candle terakhir per TF.
- `account` object menjadi dasar dokumen utama, kemudian field server-owned ditambahkan: login, accountLabel, marginLevel, risk limits, startingBalance/dayStartBalance/serverDay, sync hashes/timestamps, positions, pendingOrders, exposure, bars, mtf, fibo, sig, lv, stats, reason and source.
- Karena handler memakai `merge:false` untuk snapshot akun, field top-level yang tidak masuk payload saat write dapat hilang; UI jangan mengandalkan field legacy yang tidak lagi dikirim EA.

### 32.4 Derived collections and write rules
- `history`: upsert idempotent per ticket.
- `dailyPnl/{YYYY-MM-DD}`: recompute hanya untuk affected days setelah trade baru/berubah; aggregate netProfit, trade count, wins, losses, volume.
- `equityCurve`: add point ketika interval default 15 menit terlampaui dan balance/equity berubah, atau minimal satu jam terlewati.
- `marketBars`: default mode `trade_only`; dibatasi konteks posisi aktif dan trade yang tutup dalam jendela default 60 menit. Trade lama dapat di-ACK tanpa marketBars read/write. `bars` nested di account tetap disimpan untuk Quantum DOM.
- `signals`: event/outcome di-upsert dengan diff/hash agar mengurangi read/write; outcome menyimpan res/r/mfe/mae/dur/exit/tEnd.
- `meta/calendar`: maksimal 200 event, write throttle default enam jam.
- `signalMessages`: metadata Telegram per ticket; notifikasi open/modify/close dan alert risk dikirim bila environment Telegram tersedia.
- Idle periodic snapshot dapat di-skip jika digest sama dan belum melewati idle window default 300 detik.
- Semua angka interval di atas adalah default dari source dan dapat dioverride environment server; tidak mencatat nilai secret.

### 32.5 Contract gaps yang tidak boleh ditebak
- Nested schema lengkap `positions[]`, `pendingOrders[]`, `exposure[]`, `sig[]`, `lv[]`, `mtf[]`, `fibo[]`, `stats` tidak didefinisikan penuh di webhook. Untuk menutupnya diperlukan source EA `AccountMonitor_WebhookEA` yang menghasilkan payload atau contoh payload terverifikasi yang telah disanitasi.
- Repository funded-journey yang tersedia tidak memuat source MQ5/MQH EA. Dengan demikian field EA-specific tidak boleh dipresentasikan sebagai schema lengkap.

## 33. Trading API, route access dan security boundaries

### 33.1 Terminal page server route
- Route `/api/terminal-page/[name]` mengembalikan HTML runtime hanya setelah slug ditemukan di registry, module ready, session cookie valid, level efektif memenuhi minimum module, dan view yang diminta termasuk allowed views.
- Route tidak menjadi proxy data MT5; browser runtime membaca Firebase/Firestore dan endpoint lain sesuai source masing-masing.

### 33.2 Golden Zone request route
- `GET /api/member/vip-indicator` dan `POST /api/member/vip-indicator` adalah endpoint status/request akses, bukan endpoint data sinyal/indikator.
- Endpoint membutuhkan authenticated member; akses script hanya diberikan pada status approved dan level yang sesuai.
- POST validasi username TradingView dan merge request per UID. Admin review berada pada alur submissions/admin.

### 33.3 MT5 signal webhook route di mystery-gacha
- Route `/api/webhooks/mt5-signal` terpisah dari producer webhook di funded-journey. Keberadaan route tidak membuktikan bahwa EA memanggilnya; integrasi harus diperiksa dari caller/EA dan deployment config.
- Tidak boleh menggabungkan kedua route atau mengganti endpoint dalam redesain UI.

### 33.4 API inventory scope decision
- API admin trading tools mengatur konfigurasi/akses alat dan bukan sumber harga atau data akun MT5.
- Endpoint `/api/gemini` masih belum ditemukan di source tree; tidak ada bukti handler lokal pada branch yang diperiksa.
- Tidak ada Firestore rules/index file yang terdeteksi di root repo. Security rules harus diperoleh dari Firebase project/deployment source sebelum audit keamanan dianggap selesai.

## 34. Status dokumentasi — sumber EA eksternal masih diperlukan

Dokumentasi telah menutup lebih banyak detail untuk formula Backtest, feed/analitik QDOM, history normalization, webhook persistence, serta route akses. Namun status “lengkap seluruh struktur” belum dapat diberikan karena artefak yang menjadi otoritas untuk beberapa field belum tersedia:
1. Source EA MQ5/MQH atau payload contoh terverifikasi untuk nested account arrays dan account fields.
2. Firebase rules/indexes yang benar-benar dipakai oleh project.
3. Deployment config/rewrite yang dapat memastikan lokasi handler `/api/gemini`.
4. Full source Pine/TradingView Golden Zone indicator; repository hanya memuat request/access panel.
5. Runtime test untuk akses, polling/reconnect, writes, error branches dan rendering semua view.

Semua butir tersebut adalah dependency evidence, bukan pekerjaan yang dapat diisi dengan asumsi dari tampilan UI.


## 35. Account Dashboard — audit lanjutan Command Intel, Portfolio, Risk dan Analytics

Audit ini membaca runtime HTML yang dibundel di `src/terminal/pages/akun.ts`. File menyatakan dirinya dihasilkan otomatis dari dashboard source; perubahan UI berikutnya harus mengikuti source of truth/build process, bukan mengedit bundle generated secara manual.

### 35.1 Command Intel — integritas dan kelangsungan akun
- Panel membaca state melalui `window.__FX`: account, history, stats, coverage. Jika object/state belum tersedia, renderer berhenti dan tidak membangun panel.
- Status koneksi diambil dari label UI snapshot; klasifikasi teks yang mengandung `live` menjadi OK, `stale` menjadi warning, selainnya bad. Ini adalah klasifikasi tampilan, bukan ping independen ke EA.
- Kelengkapan history menampilkan jumlah trade, jumlah hari, tanggal awal; status coverage berasal dari perhitungan rekonstruksi modal.
- Rekonstruksi modal: `recStart = current balance − sum(dailyPnl)`. Selisih `gap = recStart − startingBalance`; toleransi = maksimum 5 unit mata uang atau 1% modal awal. Deposit/withdrawal dapat menjelaskan selisih dan tidak otomatis berarti data corrupt.
- Survival cards membaca `dailyLossPct`, `overallLossPct`, loss limits dan remaining money dari snapshot EA. Ambang visual: penggunaan ≥60% warning dan ≥80% bad.
- Eksposur berjalan menghitung jumlah posisi, agregat floating P/L dari `profit ?? netProfit`, serta menjumlahkan riskMoney/riskAmount hanya pada posisi yang memiliki field tersebut. Risk total yang tidak lengkap tidak boleh dianggap nol risiko.
- Alignment table menampilkan M5/M15/M30/H1/H4/D1/W1; arah dari `mtf[].dir`, setup dari `buy.valid` / `sell.valid`, jumlah sinyal valid dari `sig[].valid`. Panel menyatakan scanner tidak mengeksekusi order.
- Performance cards menghitung Net P/L, win rate, profit factor, expectancy, best/worst dari history yang tersedia. Profit factor = gross win / absolute gross loss; bila tidak ada gross loss dan gross win positif, tampil infinity. R-multiple tidak direkonstruksi bila initial risk tidak tersedia.

### 35.2 Portfolio curve dan coverage
- Daily balance map diurutkan berdasarkan key tanggal; total daily P/L dijumlahkan untuk mengestimasi balance awal: `base = currentBalance − sum(dailyPnl)`.
- Bila coverage menunjukkan gap, chart menambahkan titik awal berpenanda gap agar periode sebelum history tersinkron tidak tampak sebagai data historis terverifikasi.
- Balance curve menambahkan daily P/L secara kumulatif dan menyesuaikan titik terakhir dengan current balance bila tanggalnya sama; jika berbeda, membuat titik hari ini.
- Portfolio KPI: modal acuan EA, equity saat ini, Net P/L all-time, return/modal awal, drawdown saat ini, max drawdown, trading days dan closed trades.
- Drawdown dihitung dari puncak balance pada kurva (bukan selalu equity intraday); panel harus dilabeli sesuai basisnya. Titik yang ditandai gap tidak masuk kalkulasi drawdown.
- Kurva memerlukan sekurangnya dua titik; bila data kurang, UI menampilkan empty state dan rujukan ke diagnosa history. Jangan mengarang titik harian dari snapshot saja.

### 35.3 Risk Monitor — prioritas field EA dan fallback
- Margin level dibaca dari account snapshot dan hanya dianggap relevan ketika `marginOk(account)` menyatakan ada kondisi margin yang dapat dihitung. UI threshold: <100% merah, <200% amber, selainnya hijau; bar divisualisasikan dengan skala 500%.
- Jika `dailyLossPct` dan `dailyRoomMoney` tersedia, dashboard memakai metrik loss yang dikirim EA. Jika tidak, fallback menghitung daily P/L dari dailyPnl hari ini ditambah floating P/L, memakai `dayStartBalance` atau balance sebagai basis.
- Fallback daily loss limit memakai nilai account atau default 5%; nominal limit = day-start balance × limit%. Sisa ruang menambahkan nilai negatif P/L harian ke nominal limit; daily usage dihitung dari absolute negative P/L relatif terhadap nominal limit.
- Fallback overall loss memakai equity − startingBalance, dengan limit account atau default 10%; sisa ruang dan usage dihitung dari nominal allowance.
- Fallback tersebut hanya estimasi dashboard. Untuk status LIVE, nilai dari EA lebih otoritatif. Field hilang harus tetap dibedakan dari nilai nol.

### 35.4 Analytics — statistik dari closed history
- Sumber utama `historyCache`; jika kosong, fungsi statistik mengembalikan `currentAccount.stats` sebagai fallback.
- Win = netProfit > 0; loss = netProfit < 0; trade netProfit = 0 tidak dihitung sebagai win atau loss pada chart hasil.
- Win rate = wins / seluruh history × 100. Average trade/expectancy tampilan = jumlah netProfit / jumlah trade.
- Profit factor = gross positive netProfit / absolute gross negative netProfit; bila gross loss nol, hasil mengikuti helper fallback (gross profit bila ada).
- Average duration = rata-rata durationSec; best/worst trade dari nilai netProfit maksimum/minimum; total volume = jumlah volume.
- Nilai `Average R proxy` pada panel kualitas dihitung sebagai average win / average loss, bukan rata-rata R-multiple trade. Jangan menamainya actual R:R atau actual average R pada desain baru.

### 35.5 Implikasi redesign yang wajib dipertahankan
- Pisahkan visual status snapshot, coverage history, dan konsistensi modal; ketiganya mengukur hal berbeda.
- Jangan mengubah fallback Risk menjadi sumber kebenaran EA.
- Tampilkan label basis balance vs equity pada drawdown.
- Eksposur risiko yang tidak lengkap harus berstatus unavailable/partial, bukan 0.
- Pertahankan empty state untuk history/curve yang belum cukup dan jelaskan asal metrik statistik.



## 36. Quantum DOM — pendalaman Liquidity Map, whale, tape/wave, heatmap dan scanner

### 36.1 Liquidity Map input dan proyeksi
- `lqLoad()` meminta Futures klines, open-interest history dan top long/short position ratio secara paralel. Kegagalan endpoint OI atau ratio ditangani sebagai data opsional; klines tetap wajib.
- Jendela permintaan ditentukan preset `LQW[Q.lqWin]`; sumber 1h run-history dapat disimpan hingga 500 candle dan di-cache lima menit.
- Minimal 20 candle dibutuhkan. Jika OI tidak tersedia, source membuat proxy recurrence: `oi[i] = max(0, oi[i-1] × 0.996 + 0.08 × candleQuoteVolume)`. Output ditandai `proxy: true`; bukan open interest exchange.
- Harga dibagi ke bin dengan step `px × LQSTEP`; rentang bin berpusat di harga sekarang dengan jumlah `LQNB`. Long/short liquidation estimates ditempatkan menurut leverage tiers `LQLEV` dan maintenance-margin constant `LQMMR`.
- Saat candle bergerak melewati bin, estimasi yang dianggap sudah tersentuh dibersihkan. Perubahan OI negatif menskalakan ulang akumulasi bin; perubahan positif menambah estimasi menggunakan taker-buy share yang dibatasi 0.15–0.85.
- Cluster lokal dipilih bila nilainya merupakan maksimum terhadap tetangga hingga dua bin di kiri/kanan. Cumulative exposure dihitung pada rentang 1%, 3%, 5%, dan 10% dari harga; output juga menyimpan total below/above.
- Ini adalah model estimasi likuidasi, bukan data posisi trader individual atau level likuidasi yang dijamin.

### 36.2 Whale distribution estimate
- Whale model memerlukan trade-ratio series dan sekurangnya 12 sampel. Long/short position ratio dihaluskan dengan moving average hingga tiga sampel.
- Perkiraan posisi sisi = OI × ratio. Perubahan diabaikan bila kurang dari 0.08% OI sebagai noise threshold.
- Penambahan posisi dicatat pada harga VWAP candle (quote volume / volume) bila tersedia, selainnya typical price. Pengurangan OI menskalakan posisi yang tersimpan secara proporsional.
- Distribusi menghasilkan average price, p25/p75 price, estimated stock, jumlah add/sub dan confidence. Confidence = min(adds/8,1)×0.6 + source coverage×0.4; label Tinggi ≥0.75, Sedang ≥0.45, selainnya Rendah.
- Model ini menginferensikan perubahan aggregate long/short positioning dari data publik; tidak mengidentifikasi wallet, akun, atau trader whale tertentu.

### 36.3 Order-book heatmap dan wall events
- Heatmap hanya aktif bila feature flag aktif dan kedua sisi depth tersedia. Sampling dibatasi minimal 3.5 detik; maksimal 1,500 snapshots disimpan di memori.
- Harga bid/ask dipetakan ke grid dengan `niceStep((askOuter−bidOuter)/100)`; quantity dinormalisasi dengan lot factor dan maksimum 500 bins per snapshot.
- Wall threshold = maksimum dari median volume ×3 dan percentile 95 volume. Wall sebelumnya dibandingkan dengan snapshot baru pada offset dan step yang sama.
- Jika quantity turun di bawah 35% nilai sebelumnya, event dicatat sebagai “dimakan” jika harga tersentuh, selainnya “ditarik”. Wall baru dekat mid-price (radius 6 ATR) dicatat sebagai “muncul”. Event history dibatasi 60.
- Heatmap historis merender intensitas per kolom waktu dan bin harga; warna/side berasal dari posisi relatif terhadap mid-price. Wall disappearance tidak dapat membuktikan spoofing atau niat pelaku; UI harus memakai istilah observed/estimated event.

### 36.4 Tape dan wave
- Tape menggabungkan trade berurutan pada sisi sama bila jarak timestamp <600 ms; quantity dijumlahkan, harga terakhir dipakai dan counter bertambah.
- Tape dibatasi 150 transaksi tersimpan; panel hanya menampilkan hingga 30 trade yang memenuhi `Q.tapeMin`. Penanda ukuran besar memakai percentile 80 dari sampel yang sedang ditampilkan bila jumlah sampel >4.
- Wave tick mengakumulasi buyer/seller volume per interval tick, dinormalisasi lot factor, menyimpan 120 interval. Panel agregat 60 interval terakhir.
- Tick rate memakai jumlah timestamp pada rolling 5 detik dibagi lima. Net flow = buyer volume − seller volume; persentase buyer = buyer/(buyer+seller), default 50% jika tidak ada volume.
- Data historis yang ditandai `hist` tidak mengubah live tick clock/flow sebelum waktu candle saat ini. Label WebSocket/REST polling mengikuti umur pesan WebSocket terakhir.
- Stale state ditentukan dari `Q.staleSec` dan waktu tick terakhir; saat stale UI mempertahankan candle terakhir, bukan menyatakan pasar berhenti secara pasti.

### 36.5 Candle Range / breakout-fakeout
- Range reference memakai jumlah candle `Q.crCount` (default fallback 3) sebelum candle live; referensi high/low berasal dari candle sebelumnya dalam window.
- Breakout UP/DN terjadi bila close candle terakhir melewati reference high/low. Fakeout FU/FD terjadi bila wick melewati level tetapi close kembali ke dalam range. Selain itu status IN.
- Kekuatan breakout memerlukan jarak close dari level ≥0.25 × rata-rata range 14 candle sebelumnya dan body/range ≥55%.
- Status live candle belum final sampai candle ditutup; copy UI secara eksplisit membedakan validasi setelah close dari intrabar break.
- C-1/C-2 comparison menilai apakah candle tertutup terakhir menutup di luar high/low candle sebelumnya; bukan sinyal entry otomatis.

### 36.6 FVG / structure scanner
- Scanner bekerja pada candle tertutup dan memerlukan ATR serta minimal 25 candle. Lookback `N` dibatasi 20–100 (fallback 60); break confirmation parameter dibatasi 2–8 (fallback 3).
- Pivot pendek memakai length 2 dan pivot besar length 5. Equal-level tolerance dan plan buffer dikalikan ATR.
- Sweep candidate muncul saat wick menembus pivot swing lalu candle yang sama menutup kembali di sisi dalam level; kandidat duplikat per candle/side disaring dan higher-level pivot diprioritaskan.
- FVG memakai tiga candle: bullish gap bila low candle ketiga > high candle pertama; bearish gap bila high candle ketiga < low candle pertama. Lebar gap minimal `minFvg × ATR`.
- MSS/CHoCH mencari close yang menembus pivot lawan setelah sweep dalam jendela maksimum 25 candle. Displacement memerlukan body ≥0.9 ATR atau range ≥1.4 ATR.
- Trend berasal dari helper signal trend. Setup lebih lanjut disusun oleh builder dan dievaluasi dengan struktur/quality fields; semua syarat tambahan harus tetap dibaca dari source ketika nilai preset/grade diubah.

### 36.7 Batas audit QDOM yang tersisa
- Source yang diperiksa mengungkap beberapa parameter runtime melalui object `Q` dan helper preset, tetapi nilai default seluruh parameter UI belum dipetakan lengkap untuk setiap preset.
- `mcPlans`, `evalPlan`, `calibrate` dan model probabilitas touch membentuk subsistem simulasi/probabilitas terpisah; jangan menyamakan hasilnya dengan probabilitas live market atau backtest broker.
- Untuk menutup bagian ini sepenuhnya masih perlu audit end-to-end atas semua parameter default, seluruh cabang grade/scoring, output `evalPlan`, news dampening, dan UI control-to-state mapping. Formula yang tercatat di bagian ini hanya yang dapat dibuktikan dari helper yang dibaca.



## 37. Quantum DOM — probabilistic plan engine dan sizing FVG

### 37.1 Plan evaluation / outcome model
- `evalPlan(S, side, entry, sl, tp)` menolak setup bila risk distance tidak positif. RR = |TP−entry| / |entry−SL|.
- Setup diperlakukan market bila jarak entry ke initial price ≤0.1 ATR; selainnya menunggu fill ketika jalur simulasi menyentuh entry sesuai arah dan posisi entry terhadap initial price.
- Untuk setiap simulated path dan tiap horizon step, fill diperiksa lebih dulu; setelah posisi aktif, SL dan TP diperiksa dari high/low intrabar. Bila keduanya tersentuh pada candle yang sama, SL dianggap terjadi lebih dahulu (konservatif).
- Jalur yang belum menyentuh SL/TP sampai horizon ditandai open dan diberi mark-to-market R dari harga akhir. R untuk SL = −1; R untuk TP = RR.
- Output: fill probability, TP/SL/open probability bersyarat pada filled sample, EV dalam R, standard error EV, jumlah fill dan market flag. Denominator TP/SL/open adalah jumlah filled, sedangkan pFill menggunakan seluruh path.
- Grade A: EV ≥0.25R, pTP ≥45%, dan EV−2×SE >0. Grade B: EV ≥0.08R dan EV−SE >0. Selainnya N. Grade adalah hasil model pada data/simulasi yang digunakan, bukan jaminan probabilitas trade live.

### 37.2 Touch probability and level statistics
- Jalur simulasi menyimpan intrabar maximum/minimum. Sorted extrema digunakan untuk menghitung proporsi path yang pernah menyentuh level di atas/bawah initial price.
- `levelStats` menghitung cumulative touch probability per horizon candle dan median waktu sentuh sebagai candle pertama saat cumulative probability mencapai setengah dari final touch probability.
- `pClose` adalah proporsi terminal values berada di sisi level yang sesuai, bukan sama dengan touch probability.
- `isoLevel` memilih harga berdasarkan target touch probability pada sorted extrema; ini adalah quantile model output.

### 37.3 Walk-forward calibration
- Calibration menggunakan deterministic seeded RNG berbasis horizon, hingga 220 walk-forward windows; minimum 12 windows agar hasil dikembalikan.
- Setiap window membandingkan realized return dengan simulated distribution, lalu menghitung coverage interval 50% dan 90%, baseline frequency of positive realized return, serta directional accuracy untuk prediksi yang memiliki bias cukup kuat.
- Simulasi memakai block sampling dari residual pool, volatility scaling dan decay parameter. Direction bias menggabungkan taker flow, EMA trend dan momentum dengan bobot 0.4/0.3/0.3; evaluasi hanya dilakukan saat absolute bias ≥0.35.
- Ini adalah validasi internal model terhadap historical windows yang sama, bukan independent out-of-sample certification. UI wajib menyebut sample count dan menghindari label “akurasi prediksi” tanpa konteks.

### 37.4 FVG plan sizing
- `planFv` mengambil entry/SL/TP levels dari FVG setup; risk distance = |entry−SL| dan target R per TP = |TP−entry| / risk.
- Balance basis memakai manual `Q.plBal` jika positif, selainnya `mgInfo().balance`. Risk budget = balance × configured risk% /100.
- Raw lot = floor(risk budget / (risk distance × Q.lot) ×100)/100. `Q.lot` berperan sebagai contract/lot conversion factor pada perhitungan ini; jangan menyamakan dengan universal contract size lintas instrumen.
- Pada gold dengan Margin Rule Guard aktif dan data margin valid, estimated new used margin = current used + raw lots × margin per lot. Jika raw lots melampaui addSafe, final lot dibatasi ke addSafe.
- Output memisahkan raw lots, final lots, planned risk money, actual risk money, actual risk percentage, margin state, warnings and source tag. Balance missing memunculkan warning dan tidak boleh disubstitusi dengan nilai nol sebagai trade recommendation.
- Entry description membedakan FVG retest (edge/CE 50%), iFVG close entry, retracement 70.5% bila FVG belum terbentuk, dan early market entry tanpa MSS sebagai HIGH RISK. Deskripsi ini adalah mode-specific execution text; jangan diratakan menjadi satu aturan entry.

### 37.5 News blocking dan position context
- FVG signal state dapat menambahkan blocking flag bila news feature aktif dan event aktif pertama ada di jendela terkait; pesan memuat currency, judul, dan jarak waktu event.
- Setup yang sudah memiliki posisi EA searah diberi info untuk menghindari stacking; posisi berlawanan diberi warning. Flag ini tidak otomatis menutup atau membuka order.
- Margin Rule Guard dapat memblokir plan bila margin violation, atau warning bila mendekati safe limit. Lot di bawah minimum 0.01 ditandai warning; bukan dinaikkan otomatis.
- Source yang diperiksa belum cukup untuk menetapkan satu universal news-damping multiplier bagi semua modul; news blocking pada FVG signal berbeda dari dampening pada panel/engine lain.

### 37.6 Batas yang masih harus ditutup
- Parameter `Q.plRisk`, `Q.lot`, `Q.plBuf`, `Q.eqTol`, `P.minFvg`, simulation horizon/path count dan konfigurasi source perlu dicatat per UI preset dan default value.
- `evalPlan` dan `calibrate` memerlukan audit asal pembentukan S/P (path generation, volatility model, residual pool, sampling assumptions) agar model probabilitas bisa dijelaskan menyeluruh.
- Hasil plan engine bersifat analitik/simulasi; tidak mengirim order dan tidak boleh diperlakukan sebagai execution guarantee.



## 38. Backtest Lab — pendalaman execution engine, margin, P/L dan prop rules

### 38.1 Price model dan contract assumptions
- `sp()` mengambil spread dari konfigurasi Backtest; `px(k)` menggunakan close candle pada index yang diproses; tick size = 10 pangkat negatif jumlah decimal instrumen.
- BUY floating mark memakai close; SELL floating mark memakai close + spread. Floating P/L = signed (mark−entry) × lots × contract. Equity = balance + floating P/L.
- Margin per lot = contract × mark price / max(1, leverage). Used margin menjumlahkan margin per lot × lots seluruh posisi terbuka.
- Margin limit = basis balance atau equity sesuai `cfg.marginBase`, dikalikan `cfg.marginPct/100`.
- Perhitungan ini merupakan model generik internal berdasarkan contract/leverage yang dipilih. Tidak otomatis sama dengan spesifikasi margin broker/prop firm untuk setiap simbol, conversion currency, tier, atau hedged margin.

### 38.2 Position close, commission dan R
- Gross close P/L = direction × (exit−entry) × lots × contract; commission = configured commission × lots; net P/L = gross−commission. Net P/L ditambahkan ke balance.
- Close record menyimpan id, side, lots, entry/exit, SL/TP, open/close timestamps dan candle indices, net P/L, commission, reason, R, MFE dan MAE.
- Initial risk menggunakan initial SL (`sl0`; fallback current SL jika initial tidak ada) × lots × contract. R = net P/L / initial risk; tanpa SL valid, R=null.
- MFE/MAE disimpan sebagai jarak harga, bukan uang. UI tidak boleh menampilkannya sebagai currency tanpa konversi tambahan.
- Pada kode yang diperiksa, commission dibebankan ketika posisi ditutup; tidak terlihat biaya swap atau biaya overnight dalam close calculation.

### 38.3 Pending fill and same-candle sequencing
- Pending order diproses sebelum posisi lama dievaluasi. BUY limit fill memakai low + spread; BUY stop memakai high + spread. SELL limit memakai high; SELL stop memakai low. Gap handling menggunakan open untuk menentukan fill yang lebih buruk/lebih baik sesuai cabang.
- Sebelum membuka posisi hasil pending fill, engine memeriksa used margin setelah penambahan order. Order dibatalkan bila margin melebihi equity, atau bila prop margin blocking aktif dan margin melampaui configured margin limit.
- Pada candle fill, SL diperiksa lebih dahulu. TP pada LIMIT baru dianggap valid bila close melewati TP, karena high/low dapat terjadi sebelum limit terisi; untuk STOP, TP intrabar langsung diperiksa.
- Posisi yang sudah ada sebelum candle berjalan dievaluasi setelah pending fills. Bila SL dan TP sama-sama tersentuh dalam candle yang sama, SL diprioritaskan. Gap melalui SL/TP menggunakan open sebagai batas fill yang lebih konservatif.
- Posisi yang dibuka pada candle berjalan tidak ikut pemeriksaan loop posisi lama pada candle yang sama; hanya mendapat pemeriksaan khusus fill-candle untuk SL/TP.

### 38.4 Equity curve, drawdown dan daily reset
- Equity point dihitung dari balance + floating P/L. Peak equity diperbarui dari equity; drawdown = peak equity−current equity; max DD dan max DD% disimpan.
- Balance peak diperbarui terpisah dari equity peak. Karena itu trailing drawdown dapat memilih basis balance atau equity.
- Equity curve hanya menambah titik pada stride candle yang ditetapkan, tetapi bila timestamp sama dengan titik terakhir, titik itu diperbarui agar aksi manual tidak membuat duplikat.
- Pergantian hari engine memakai tanggal UTC dari candle timestamp. Day-start equity di-reset ke equity saat candle pertama pada tanggal UTC baru diproses; jangan mengganti label ini menjadi WIB tanpa mengubah logika.
- Daily loss = day-start equity−current equity; daily limit = day-start equity × daily%. Overall allowance = initial balance × overall%. Static floor = initial−allowance; trailing floor = peak basis−allowance.
- Target hit dihitung dari equity terhadap initial balance dan configured target; pelanggaran prop checks hanya berjalan bila prop mode aktif dan belum breach.

### 38.5 Breach action and rewind
- Violation key deduplicates by rule type and UTC date. Saat stop-on-breach aktif, posisi ditutup pada harga berjalan (SELL close memakai spread), pending orders dihapus, breach snapshot disimpan, replay dijeda dan menu ditutup.
- Rewind menyimpan snapshot state sebelum tiap candle: index, posisi, pending, closed length, balance, nextId, equity curve, peaks/DD, daily state, breach, violation state dan target flag.
- Rewind stack dibatasi oleh `REWIND_LIMIT`; hanya candle yang diproses dalam sesi halaman saat ini yang dapat dimundurkan. Snapshot rewind bukan histori permanen lintas reload.
- Restore memotong closed/equity/violations ke panjang sebelumnya dan memulihkan state lalu persist ulang.

### 38.6 Risk sizing and pending proximity
- Risk lot calculator memakai balance × risk% sebagai budget; lot = floor(budget/(|entry−SL|×contract)×100)/100, kemudian dibatasi minimum 0.01 oleh UI helper. Karena minimum lot dapat melebihi risk budget, hasil akhir tidak selalu memenuhi persentase risiko yang diminta.
- Pending proximity band = max(spread×1.2, 2 ticks); entry yang terlalu dekat market diperlakukan sebagai market order pada helper order flow tertentu.
- Risk sizing formula ini mengabaikan commission, slippage dan gap risk dalam budget awal; realized loss dapat lebih besar dari risk money nominal.

### 38.7 UI / documentation constraints
- Jelaskan spread, contract, leverage, commission, currency dan margin basis sebagai asumsi konfigurasi yang mempengaruhi simulasi.
- Tampilkan R hanya jika initial SL/risk valid; bedakan price-distance MFE/MAE dari monetary P/L.
- Daily prop reset berbasis UTC sesuai source; konversi label timezone hanya boleh sebagai tampilan eksplisit.
- Beri peringatan bahwa minimum 0.01 lot dapat melampaui risk target dan model margin generik tidak menjamin kecocokan broker.
- Tidak ditemukan bukti biaya swap/overnight dalam close P/L yang diaudit; jangan mengklaim biaya itu sudah dimodelkan.



## 39. API, deployment dan akses — verifikasi source lanjutan

### 39.1 Terminal page route
- Route `GET /api/terminal-page/[name]` bersifat force-dynamic. Slug dibatasi regex lowercase alphanumeric/hyphen, panjang 1–40; modul harus ditemukan di `MODULES`, ready, dan HTML page tersedia di `PAGES`, selainnya 404.
- Session dibaca dari cookie `gb_session` dan diverifikasi dengan Firebase Admin `verifySessionCookie(sess, false)`. Cookie tidak ada/tidak valid mengarahkan user ke `/member?masuk=1`.
- Minimum access dibaca dari `siteSettings/tradingTools.minLevels`; nilai yang tidak valid fallback ke module default. Super-admin dapat membuka semua, kecuali mode `gb_viewas` yang membatasi akses mengikuti level simulasi.
- User biasa diperiksa melalui `users/{uid}` dengan `effectiveLevel` dan `atLeast`.
- View `control` difilter untuk non-owner; super-admin yang sedang view-as member/verified/vip tidak menerima owner controls.
- HTML disisipkan sebagai output route. Route juga menyisipkan CSS editorial khusus Backtest pada modul backtest; ini merupakan presentation override di route dan perlu diperhitungkan dalam rencana pemisahan UI.

### 39.2 API base override dan external dependency
- Default API terminal lama adalah `https://funded-journey-nu.vercel.app`. Environment `TERMINAL_API_BASE` dapat mengganti literal API base pada pola JS tertentu: kosong = default lama, `self` = relative same-origin, URL lain = base URL tersebut.
- Penggantian dilakukan dengan regex pada HTML string dan hanya untuk pola `get('api') || '<old base>'`; bukan global rewrite seluruh URL dan bukan konfigurasi rewrite Next.js.
- `next.config.mjs` yang diperiksa hanya menetapkan `reactStrictMode: true`; tidak ada rewrite/redirect API yang didefinisikan di file ini.
- Karena itu, jangan menyimpulkan bahwa semua endpoint lama otomatis dipindahkan ke Mystery Gacha hanya karena ada `TERMINAL_API_BASE=self`. Perlu inventory endpoint yang benar-benar menggunakan helper tersebut dan verifikasi env deployment.

### 39.3 Golden Zone VIP access request
- `GET /api/member/vip-indicator` memerlukan user session, membaca user, `siteSettings/tradingTools`, dan `vipIndicatorRequests/{uid}`. Response status none/pending/approved/rejected, username, review reason, request ID; script URL hanya dikembalikan saat approved.
- `POST` membersihkan leading @, membatasi username TradingView hingga 60 karakter dan validasi 2+ karakter dengan huruf/angka/underscore/titik/strip. Request ditulis ke `vipIndicatorRequests/{uid}` menggunakan merge; createdAt dipertahankan jika dokumen sudah ada, updatedAt diperbarui, status diset pending.
- Admin diberi notifikasi kategori `membership_vip`. Endpoint tidak mengirim source Pine; URL TradingView yang dikembalikan adalah halaman script publik/terkait setelah approval.
- Akses VIP dihitung dari level user, expiry string, view-as cookie dan configured min level; admin tanpa view-as memperoleh akses admin.

### 39.4 Admin Trading Tools settings
- `GET /api/admin/trading-tools` mewajibkan admin dan mengembalikan minLevels gabungan module defaults + dokumen `siteSettings/tradingTools`.
- `PUT` menerima object `minLevels`, menolak array/non-object, key yang bukan module key dan level selain member/verified/vip. Update menyimpan seluruh clean map, updatedAt ISO dan updatedBy UID menggunakan merge.
- Setting ini adalah gate level per modul, bukan izin per view di dalam modul. Owner control visibility memiliki gate tambahan di terminal page route.

### 39.5 MT5 signal dispatch webhook
- `POST /api/webhooks/mt5-signal` berjalan Node.js force-dynamic; wajib environment `MT5_SIGNAL_WEBHOOK_SECRET` dan header `Authorization: Bearer <secret>`. Perbandingan secret memakai timingSafeEqual setelah panjang buffer cocok.
- Secret belum dikonfigurasi => 503; unauthorized => 401; body invalid atau accountId tidak cocok regex 1–40 karakter alphanumeric/underscore/hyphen => 400.
- `retryOnly:true` hanya menjalankan retry queue dan mengembalikan eventsDispatched 0. Mode normal mengambil account spesifik dari sumber Funded Journey berdasarkan accountId; tidak memilih sembarang akun.
- Akun tidak ditemukan => 404; snapshot bukan LIVE/fresh => 503; jika fresh, memanggil syncAndDispatchVipAlerts dan mengembalikan jumlah event dispatched.
- `stateHash` dari body hanya dipotong maksimum 64 karakter untuk response; kode route yang diperiksa tidak memvalidasi signature/hash itu sebagai autentikasi.

### 39.6 Hal yang belum dapat dipastikan dari repository
- Tree repository tidak menunjukkan `firestore.rules`, `firestore.indexes.json`, `vercel.json`, atau route `/api/gemini` pada root/main tree yang diperiksa. Ini bukan bukti bahwa rules/indexes/deployment config tidak ada di Firebase Console atau konfigurasi project eksternal.
- Firebase Rules dan composite indexes harus diperoleh dari Firebase project aktif atau repo infra yang benar. Tanpa itu, jangan mengklaim audit rules/indexes selesai.
- Tidak ditemukan rewrite Next.js di `next.config.mjs`; status environment Vercel `TERMINAL_API_BASE` tidak dapat diketahui dari source repository.
- Source handler `/api/gemini` belum ditemukan pada repo main; Terminal Chart client call tidak cukup untuk membuktikan server handler/deployment route tersedia.
- Source Pine/indikator TradingView Golden Zone tidak berada pada repository ini; hanya URL publik yang tercatat pada VIP API.
- Tidak ada runtime verification dalam audit source ini. Auth, redirects, webhook auth, Firebase permissions, provider availability, and UI behavior masih perlu diuji di staging dengan data aman.



## 40. Account Dashboard — katalog lengkap 21 view, sumber data, state dan batas perilaku

Bagian ini memperluas section 35. Semua temuan berasal dari runtime HTML `src/terminal/pages/akun.ts` pada commit yang diaudit. Runtime ini menggabungkan beberapa script legacy; beberapa panel diinisialisasi melalui hook `window.__FXUI.update`, listener Firestore, atau renderer khusus. View ID di bawah adalah kontrak navigasi yang harus tetap dipertahankan selama redesign.

### 40.1 Daftar view dan tanggung jawab

| View ID | Tanggung jawab / sumber utama |
|---|---|
| `overview` | Snapshot account, posisi/order terbuka, KPI dan equity chart. |
| `control` | Owner controls, command queue, PIN, EA/sync switches dan order actions. |
| `positions` | Daftar posisi terbuka dari `account.positions`, filter dan close command. |
| `orders` | Pending orders dari `account.pendingOrders`, filter dan command terkait. |
| `history` | Closed trades dari subcollection `accounts/{id}/history`; filter, detail dan share proof. |
| `analytics` | Closed-trade metrics, result distribution, expectancy, average R proxy, volume/duration. |
| `calendar` | Calendar harian dari gabungan history dan `dailyPnl`; modal rincian hari. |
| `portfolio` | Rekonstruksi balance curve, return, current/max drawdown, trading days dan closed trades. |
| `risk` | Margin level, daily/overall loss, remaining room dan Margin Rule Guard. |
| `news` | Manual account news events, upcoming event dan alert context. |
| `accounts` | Account metadata list, status freshness, EA enabled, balance/equity/floating/position count. |
| `mtf` | Multi-timeframe snapshot `mtf` dan active Fibonacci levels `fibo`. |
| `sig` | EA signal snapshots `sig`, key levels `lv`, signal log dan calibration. |
| `edge` | Edge Lab dari closed history dan Journal tags. |
| `journal` | Per-trade tag, rating dan note; local cache + Firestore journal. |
| `challenge` | Challenge progress dari EA account fields, history dan konfigurasi lokal days/consistency. |
| `compliance` | Rule checks terhadap history, posisi, news, challenge dan parameter lokal. |
| `share` | Share builders untuk Key Levels, Liquidity, Fibonacci, MTF dan daily/CP context. |
| `kl` | Key Levels panel dan external market data; bukan field account snapshot. |
| `liq` | Liquidity Map panel dan Binance Futures data. |
| `intel` | Account/EA integrity, history coverage, survival, MTF alignment dan performance summary. |

### 40.2 Shared account state dan listener lifecycle
- Runtime mengekspor shared state melalui `window.__FX` dan `window.__FXUI`; panel tambahan membaca `account`, `accountId`, `history`, `stats()`, `coverage()`, `tradingDays()`, `eco`, `db`, `toast()`.
- Account selection dipusatkan pada `chooseBestAccount()` dan `selectAccount()`; pergantian account membersihkan listener account lama sebelum memasang listener baru.
- Listener utama memakai Firestore realtime untuk account document, history, curve, signals, daily P/L, news, dan account list. Mode eco/ultra menggunakan interval polling sesuai section 12; renderer tidak boleh membuat listener duplikat setiap kali tab dibuka.
- `renderAdv()` mengaktifkan Journal load, signal watcher, news watcher dan compliance tick pada update shared UI. Edge, Journal dan Challenge dirender saat view aktif.
- Signal watcher mengganti subscription saat accountId atau eco mode berubah. Signal history tidak sama dengan array `account.sig`: snapshot terbaru ada di account doc, sedangkan log historis berada di subcollection signals.

### 40.3 Overview, posisi, order dan history
- Overview memadukan account snapshot, freshness status, positions, pending orders, history summary, equity curve dan diagnostics. Freshness status adalah umur `updatedAt` terhadap threshold stale/offline; bukan koneksi socket langsung.
- Positions dan Orders membaca array pada snapshot account aktif. Filter adalah UI-side; jangan mengubah data sumber atau menganggap daftar yang sedang difilter sebagai total account exposure.
- History menggunakan cache hasil subcollection history. Data row menyimpan ticket/symbol/type/volume, open/close price/time, SL/TP, profit/swap/commission/netProfit, duration, R dan MAE/MFE jika disediakan oleh writer.
- Analytics memakai closed history; trade netProfit positif = win, negatif = loss, nol bukan win/loss pada chart hasil. Average R proxy adalah average win dibagi average loss, bukan average actual R.
- Command action tidak boleh dipindahkan menjadi direct Firestore write dari komponen baru; tetap gunakan command contract yang ada di shared runtime (lihat section 12).

### 40.4 Calendar dan portfolio reconstruction
- `dayMap()` membangun map harian dari history dengan key `trade.day` atau helper `dayKeyOf(closeTime)`. Dokumen dailyPnl menggantikan agregat history untuk tanggal yang sama bila daily document memiliki trade count lebih besar.
- Sumber `src` bernilai history atau daily; daily-only row tidak memiliki rincian per-trade dan ditandai sebagai estimasi/aggregate pada kalender.
- `coverage()` menghitung reconstructed start = current balance − total daily P/L; gap = reconstructed start − EA startingBalance. Toleransi = max(5 unit currency, 1% starting balance). Ini indikator konsistensi, bukan bukti deposit/withdrawal tertentu.
- `buildBalanceCurve()` membuat base dari current balance − total daily P/L, menambahkan P/L harian kumulatif, dan menambahkan point current balance. Jika coverage gap, awal kurva diberi marker gap; marker ini dikecualikan dari drawdown calculation.
- Trading day count berasal dari tanggal openTime unik pada history; fallback ke account.tradingDays bila tidak ada history day.
- Calendar date conversion mengikuti helper dayKeyOf dan serverGmtOffset; jangan mengganti basis timezone tanpa tes silang dengan tanggal yang dikirim webhook.

### 40.5 Risk Monitor dan Margin Rule Guard — konfigurasi lengkap
- Margin Rule Guard menyimpan konfigurasi di localStorage `ffx_marginrule`. Default: `base=balance`, `pct=80`, `buffer=10`, `contract=100`, `lev/price/maxLot/plan` kosong, `mode=auto`, `mBal/mLots` kosong.
- Base dapat balance, equity, atau starting balance; limit = base × pct /100; safeLimit = limit × (1−buffer/100), buffer dibatasi 0–90%.
- Auto mode mengambil used margin dari EA, total lots dari posisi, leverage dari config atau EA. Price manual jika ada; selainnya mid bid/ask EA; fallback average current price posisi.
- Contract fallback 100. Estimated margin per lot = contract × price / leverage. Bila posisi terbuka satu symbol dan used margin/lots valid, calibration actual margin/lots mengalahkan formula.
- Manual mode menghitung used margin = manual lots × perLot. AddMax dan AddSafe dibulatkan turun dua desimal dan dibatasi maxLot sisa bila maxLot diisi.
- Status violation jika used > limit atau lots > maxLot; warning jika used > safeLimit atau addSafe ≤0; selainnya ok. Ini alat estimasi guard, bukan broker margin calculator lintas simbol.
- Risk view lebih dahulu memakai dailyLossPct/dailyRoomMoney dari EA jika keduanya tersedia. Fallback lokal memakai dailyPnl hari ini + floatingProfit dan dayStartBalance/balance; fallback overall memakai equity vs startingBalance. UI wajib membedakan sumber EA dan fallback.

### 40.6 News, alerts dan account diagnostics
- Manual news disimpan pada `accounts/{accountId}/newsEvents/{autoId}` dengan `title,time,impact,currency,createdAt`. Time dikirim sebagai epoch milliseconds; currency di-uppercase. Delete menghapus dokumen event.
- News listener menampilkan upcoming/past events; alert logic memeriksa high-impact event dalam 30 menit ke depan, newsBlackout, lockout, lossGuardTriggered, EA disabled, daily/overall loss usage dan posisi tanpa SL.
- Alert threshold daily/overall: warning ≥70% dari limit, danger ≥90%; margin alert <120% bila margin valid. Notifikasi browser hanya dicoba bila Notification API tersedia dan permission granted.
- Account diagnostics membandingkan status snapshot, freshness, webhook health dan field completeness. Pesan diagnostik adalah petunjuk berdasarkan state yang terlihat; bukan pengganti pemeriksaan server/EA logs.

### 40.7 MTF, Signal Center dan Key Levels
- MTF view membaca `account.mtf`; bila kosong UI menampilkan instruksi EA minimum v4.12 dan `InpEnableMTF=true`. Alignment menghitung jumlah timeframe valid dengan dir >0 vs <0.
- Fibo active view membaca `account.fibo`; potential ladder berasal dari field buy/sell pada setiap timeframe MTF. Harga penanda diambil dari live price helper; pip fallback 0.1.
- Signal Center membaca `account.sig`; UI memerlukan EA v4.14 dan `InpEnableSig=true`. Signal log realtime berasal dari `accounts/{id}/signals`.
- Timeframe filter disimpan `fx_sig_tfs`; opsi alert/calibration disimpan `fx_sig_opt`. Level panel membaca `account.lv`, diurutkan menurut price dan diletakkan relatif terhadap live price; level type positif = resistance, negatif = support, nol = neutral.
- Renderer menampilkan score/stage/side dari payload EA; UI tidak mengirim order. Jangan mengarang definisi score tanpa kontrak EA yang lengkap.

### 40.8 Edge Lab, Journal, Challenge dan Compliance
- Edge Lab mengelompokkan trade berdasarkan jam/hari, session, direction dan Journal tag. Heatmap menggunakan waktu entry; source mengasumsikan timestamp history UTC dan menampilkan WIB bila offset UI aktif.
- Journal memuat maksimum 80 closed trades terbaru; tag/rating/note disimpan lokal di `ffx_j_{accountId}` dan Firestore `accounts/{id}/journal/{ticketKey}`. Firestore merge write; bila gagal, local copy tetap ada dan UI menampilkan toast satu kali.
- Challenge config disimpan `ffx_p_{accountId}`; defaults target 10%, daily 5%, total 10%, min days 4, consistency 30%. Starting balance/target/daily/overall limits mengikuti EA snapshot dan tidak boleh ditimpa localStorage; days dan consistency tetap user-editable.
- Challenge daily P/L menjumlahkan closed netProfit pada tanggal lokal offset + floating P/L; total profit = equity − start; consistency = best positive day / total closed net profit bila total positif. Ini progress estimator, bukan pengganti prop firm dashboard.
- Monte Carlo memerlukan minimal 20 closed trades; jumlah simulasi/horizon input dibatasi 20–500. Engine melakukan resampling hasil netProfit dan membandingkan terminal equity dengan target/loss thresholds. Angka hasil bukan probabilitas resmi prop firm dan bergantung pada asumsi sampel historis.
- Compliance settings disimpan `ffx_cs_{accountId}`; defaults hold 60s, fast trade limit 20%, lot multiple 3× median, lot increase after loss 1.5×, news window ±3 menit, open risk 3%. Nama sertifikat disimpan global di `ffx_cname`.
- Compliance rules mencakup trade duration, lot consistency, lot increase after loss, hedging/overlap, high-impact news, daily/total loss, stop loss, weekend exposure, aggregate open risk dan consistency. Missing news data diberi status unavailable (na), bukan pass. Rule checks berbasis data dashboard dan bukan legal certification oleh prop firm.

### 40.9 Share Center dan payload builder
- Share modal membatasi teks WhatsApp hingga 3,200 karakter; menyediakan WhatsApp, clipboard dan Web Share API fallback. Footer teks menyatakan trading berisiko dan bukan saran finansial.
- Builder yang terdaftar: Key Levels, Liquidity, Fibonacci, MTF, Daily recap dan Compliance/CP context; mode Paket Lengkap menggabungkan Key Levels + Liquidity + Fibo + MTF.
- Key Levels share memakai level utama Daily Open, PDH/PDL, Weekly Open, PWH/PWL, daily VWAP dan POC 24 jam bila tersedia, serta tiga resistance/support terdekat.
- Liquidity share membangun/refresh Liquidity Map dan menambahkan OI/futures context; Fibo/MTF share membaca payload MTF/Fibo. Builder melakukan fetch market data saat share dibuat sehingga dapat gagal ketika provider/network tidak tersedia.
- Share text adalah output snapshot saat tombol diklik, bukan link permanen dan bukan sinkronisasi realtime setelah dibagikan.

### 40.10 Payout Wallets dan Capital Flow / ROI
- Wallet config dibaca realtime dari `payoutWallets/config.wallets`. Wallet item minimal perlu id, label, address dan network; supported network branches: `btc`, `usdt-trc20`, `usdt-erc20`, `usdt-bep20`.
- BTC data memakai Blockstream; TRC20 memakai TronGrid; ERC20 memakai Etherscan V2; BEP20 memakai BNB RPC. Harga BTC/USD memakai Coinbase spot; USDT dipatok ke 1 USD dalam kalkulasi tampilan.
- Total wallet balance = Σ balance × USD price. Total payout received = Σ incoming transaction amount × USD price; transaksi disortir terbaru dan tabel dibatasi 40 row. BEP20 history diberi batasan beberapa jam terakhir pada label UI.
- Config error/permission denied menampilkan state error dan tidak boleh ditafsirkan saldo nol. Wallet refresh bersifat request-based saat config berubah atau refresh dipicu; bukan jaminan stream blockchain realtime.
- Capital Flow / ROI module adalah ledger manual lokal, bukan hasil otomatis sinkron dari MT5 atau payout wallet. Source storage key `gb_trp_manual_trades_v2`; rows menyimpan firm, plan, size, qty, cost, status, date, note, profit, loss; withdrawals menyimpan id,date,firm,amount,note.
- Status unit: funded, passed, active, purchased, unset, breached. Firm alias dinormalisasi ke canonical name. Funding = size × qty; net trading P/L = profit − loss; cash = withdrawal − cost; ROI = cash/cost; ROE = net P/L/funding; payback = withdrawal/cost; cost per $1K funding = cost/funding×1000.
- Capital Flow KPIs dan firm table mengagregasi rows dan withdrawals berdasarkan firm. Break-even memakai withdrawal vs modal, bukan profit trading. Data manual ledger dan wallet chain data merupakan dua sumber yang berbeda dan jangan digabung tanpa rekonsiliasi eksplisit.
- ROI PNG export menyediakan landscape 1600×900, square 1080×1080, portrait 1080×1350, story 1080×1920, report 1600×1200 dan custom size. Preview/share/download hanya mengubah representasi visual, tidak mengubah ledger.

### 40.11 Local persistence inventory tambahan
- `ffx_marginrule`: Margin Rule Guard configuration.
- `ffx_j_{accountId}`: Journal local cache per account.
- `ffx_p_{accountId}`: Challenge settings per account; EA-locked fields di-refresh dari EA.
- `ffx_cs_{accountId}`: Compliance thresholds per account.
- `ffx_cname`: compliance/certificate display name global.
- `fx_sig_tfs`: Signal Center selected timeframe list.
- `fx_sig_opt`: Signal Center alert/calibration options.
- `faridfx_last_account`: last selected account hint.
- `fx_eco`: polling mode preference.
- `fx_low`: low-effects rendering preference.
- `ffx_theme`: theme preference.
- `ffx_pt_ownerhint`: owner PIN hint state (not PIN secret).
- `gb_trp_manual_trades_v2`: manual Capital Flow/ROI ledger.
- Additional local keys used by generated share/recap/other widgets must remain inventoried during per-view acceptance testing; this list covers the account dashboard keys explicitly found during this audit, not every key in every nested third-party widget.

### 40.12 Redesign acceptance checklist — Account Dashboard
- [ ] Preserve all 21 view IDs and access visibility rules.
- [ ] Preserve auto account selection, stale/offline classification and listener teardown.
- [ ] Preserve all Firestore collection/document paths and query semantics.
- [ ] Preserve command action payload, PIN flow, two-step confirmation and EA ACK.
- [ ] Preserve history/dailyPnl precedence and coverage gap semantics.
- [ ] Preserve UTC/server-offset/local date distinctions for calendar, challenge, edge and compliance.
- [ ] Preserve EA-first vs local fallback source labeling in Risk and Challenge.
- [ ] Preserve Margin Guard config defaults, calibration branch, maxLot cap and rounding.
- [ ] Preserve Signal Center filters/options and realtime signal log.
- [ ] Preserve Journal local fallback and Firestore merge behavior.
- [ ] Preserve wallet provider branches, transaction limits, and error states.
- [ ] Preserve manual ROI ledger separately from wallet/MT5 data.
- [ ] Preserve Share Center payload composition and browser share fallbacks.
- [ ] Test empty, stale, offline, permission-denied, missing-field and provider-failure states.
- [ ] Compare key calculations against source output before approving redesigned UI.



## 41. Account Dashboard — audit lanjutan runtime, modul embedded dan persistensi

Bagian ini melengkapi section 40 dengan detail dari pembacaan lanjutan `akun.ts`. Tidak ada perubahan pada source aplikasi. Pengujian runtime sengaja ditunda ke tahap akhir sesuai urutan kerja.

### 41.1 View ID final dan batas inventaris
Pemeriksaan selector `id="view-..."` pada file menghasilkan tepat 21 ID unik:
`overview, control, positions, orders, history, analytics, calendar, portfolio, risk, news, accounts, mtf, sig, edge, journal, challenge, compliance, share, kl, liq, intel`.
Nama panel lain seperti Payout Wallets, Capital Flow/ROI, recap calendar, trade proof/certificate dan share studio adalah modul embedded/utility di dalam runtime, bukan tambahan view ID mandiri. Jangan membuat route baru hanya karena ada modul tersebut.

### 41.2 Overview dan status account snapshot
- Header account menampilkan login/server/company/currency/leverage dan timestamp snapshot terakhir.
- Status sinkronisasi pada overview memakai umur `receivedAt`: ≤20 detik LIVE, ≤60 detik STALE, selebihnya OFFLINE. Tabel Accounts memakai `updatedAt` dengan konstanta `STALE_SEC` dan `OFFLINE_SEC`; jangan menyamakan kedua timestamp tanpa memeriksa normalisasi.
- Overview menampilkan sumber data, snapshot age, status probe webhook, versi EA dan remote command terakhir.
- Max Floating Loss section hanya read-only dari snapshot EA: enabled, pct, slippage buffer, effective pct, baseline, baseline source, auto-close dan check age. Backtest config bukan input EA.
- KPI utama: balance, equity, floating P/L, free margin, margin level jika margin valid, profit vs modal. Performance block menggunakan `calcStats()`; jika history kosong ia fallback ke `account.stats`. Jika history ada, hitung netProfit, gross win/loss, win rate, PF, average win/loss, total trade, volume dan rentang hari dari history yang tersedia.
- Account info view memaparkan login/name/company/server/currency/leverage, balance/equity/margin/free margin/margin level/credit/floating, starting/day-start balance, pip size dan EA/sync enabled.
- Accounts table hanya ringkasan metadata setiap account: label/login, balance/equity/floating, jumlah posisi, EA enabled dan freshness.

### 41.3 Diagnostics dan alert behavior
- Integrity panel dibentuk dari `integrityHtml()` dan dipakai ulang pada `integrityCard` serta `covBox`; satu sumber render harus dipertahankan.
- Diagnostic probe dan reason helpers menilai snapshot age, data completeness, account metadata dan webhook health. Probe endpoint bukan bukti bahwa EA terminal masih menjalankan strategi.
- Alert rules aktual: EA disabled; lockout; loss guard; news blackout; daily/overall limit usage ≥70% warning dan ≥90% danger; margin level <120% danger; Margin Guard violation/warning; posisi tanpa SL; high-impact manual news ≤30 menit.
- Browser Notification hanya dikirim bila Notification API ada dan permission granted. `notifiedKeys` mencegah alert key yang sama diulang selama runtime aktif.
- News view menghapus event melalui delete subcollection; form menulis title, epoch-ms time, impact, uppercase currency dan server timestamp. UI tidak menyediakan bukti bahwa event kalender eksternal sudah masuk ke EA.

### 41.4 MTF dan Fibo detail tampilan
- MTF render dibatasi hanya ketika view `mtf` aktif; throttle render 400ms. Data kosong memunculkan requirement EA v4.12 dan `InpEnableMTF=true`.
- Alignment hanya menghitung item valid: `dir>0` UP dan `dir<0` DOWN; tie menjadi mixed. Ini hitungan arah, bukan weighted score.
- Fibo potential ladder berasal dari `mtf[].buy` / `mtf[].sell`; active setups berasal dari `account.fibo[]`, termasuk direction, id, timeframe, active, BE, reentry/maxReentry, openPositions, lot, created, levels, tpIdx, SL dan TP.
- Live price source ditampilkan sebagai metadata; pip fallback 0.1 bila account.pipSize tidak tersedia. Jangan hardcode harga atau menganggap fallback pip universal untuk semua symbol.

### 41.5 Signal Center dan calibration view
- Signal Center view menampilkan snapshot `account.sig[]`, signal history dari `accounts/{id}/signals`, level panel dari `account.lv[]` dan calibration table.
- Signal log subscription diganti ketika accountId atau eco mode berubah; data timestamp dinormalisasi melalui `tms2`. Tombol “more” menambah row limit 80.
- Signal timeframe selection disimpan di `fx_sig_tfs`; option state disimpan di `fx_sig_opt`. Default selected TF/option harus tetap dibaca dari runtime, bukan ditebak dari label UI.
- `bestSide()` memilih side/score dan stage untuk ringkasan; stage none ditampilkan netral, watch sebagai pantauan, trigger sebagai trigger. Definisi dan validasi asal score tetap kontrak EA, tidak boleh direkayasa ulang dari presentation logic.
- MAE/MFE scatter pada Edge Lab mengambil hasil signal log dengan outcome dan nilai MAE/MFE valid; ini pelacakan sinyal EA, bukan hasil trade yang benar-benar dieksekusi.

### 41.6 Edge Lab — timezone dan statistik
- Heatmap memakai 7×24 cell dan mengelompokkan berdasarkan waktu entry. Helper `loc()`/offset dipakai untuk tampilan WIB/UTC; source note menyatakan asumsi timestamp history adalah UTC.
- Segment switch mengubah grouping menjadi session, weekday, direction atau journal tag.
- Aggregator `agg()` menghasilkan count, win%, PF, expectancy dan net. PF infinite bila tidak ada gross loss namun gross win ada.
- Session bucket berdasarkan UTC: Asia 00–07, London 07–13, New York 13–21, Late 21–24. Perubahan timezone tampilan tidak boleh mengubah bucket bisnis tanpa tes.

### 41.7 Journal dan Challenge — perilaku sinkronisasi aktual
- Journal hanya merender 80 history rows terbaru; key journal adalah ticket key helper `tk(trade)`. Ketika account berganti, cache lokal `ffx_j_{accountId}` dimuat, lalu Firestore journal collection di-merge ke cache. Edit tag/rating/note menulis localStorage dahulu, lalu Firestore set merge. Kegagalan Firestore mempertahankan local cache dan memberi toast satu kali.
- Challenge default saat account baru: target 10%, daily 5%, total 10%, min days 4, consistency 30%; tetapi start/target/daily/overall di-refresh dari EA fields jika valid dan empat field EA tersebut readonly.
- Daily challenge P/L menghitung closed history hari ini berdasarkan offset `OFF` ditambah floating P/L; total profit equity−start; best-day consistency = best positive daily closed net / total closed net bila total positif.
- Monte Carlo aktual menjalankan 1,000 path, sampling netProfit historis dengan replacement, horizon input clamp 20–500 trade, dan menampilkan 40 path pertama. Minimum 20 historical trades. Path dimulai dari current equity; target dan floor dihitung dari start balance dan P.target/P.tot. Belum ada model perubahan lot, correlation, regime, fee masa depan atau daily loss stop dalam simulasi. Output probabilitas hanya ilustrasi asumsi trade independen.

### 41.8 Compliance — data readiness dan sertifikat
- Compliance view memakai `cpEval()` untuk mengevaluasi duration, lot-size consistency, lot increase after loss, overlapping/hedge, high-impact news, daily/overall loss, SL presence, weekend exposure, open risk dan consistency.
- Settings lokal key `ffx_cs_{accountId}`; nama yang ditampilkan pada certificate `ffx_cname`. Nilai default yang dicatat section 40 adalah baseline UI, bukan ketentuan universal prop firm.
- Sertifikat dan compliance share card adalah hasil render dari data yang tersedia saat itu. Jika news/history/SL/risk data tidak tersedia, status tidak boleh diubah menjadi pass hanya demi tampilan hijau.

### 41.9 Share, trade proof dan OHLC
- Share Center memiliki builder terpisah `shKL`, `shLQ`, `shFibo`, `shMTF`, `shDay`, `shCP`; `doShare()` merangkai output dan menangani WhatsApp, clipboard serta Web Share fallback.
- History trade proof/certificate menggunakan selected trade, `tradeWindow()`, `selectCandles()`, `ensureBars()` dan `fetchBarsRange()` untuk membangun chart OHLC sekitar trade. MarketBars query attempts: range query ascending limit 500; retry 250; fallback latest 250 descending. Caller tetap perlu memfilter symbol/time; fallback terakhir bukan range constrained.
- Candle normalization membaca time/OHLC aliases melalui `cleanBar()`; trade context tidak boleh diganti dengan candle sintetis. Jika tidak ada candle valid, UI harus mempertahankan empty/error state.
- Proof hash dan compact proof URL adalah identitas ringkas untuk share card; jangan mengubah ticket/time/price data ketika membuat visual.
- ROI PNG renderer memakai ukuran landscape 1600×900, square 1080×1080, portrait 1080×1350, story 1080×1920, report 1600×1200 dan custom 1200×1200 default. Theme berasal dari `GBC_CERT_ENGINE.getTheme('ROI')` dengan fallback palette; hasil gambar adalah export snapshot dari ledger.

### 41.10 Payout Wallets — admin, refresh dan data boundary
- Wallet config realtime berasal dari `payoutWallets/config.wallets`; listener error permission-denied ditampilkan sebagai error konfigurasi, bukan saldo 0.
- Admin wallet add membentuk `{id:'w_'+Date.now(),label,network,address,apiKey|null}`; delete menghapus item by index. Save tidak menulis langsung dari client ke Firestore: `callApi({action:'save_wallets',wallets})` memakai API_BASE + `/api/commands` dan PIN owner yang sama dengan command service.
- Network routing: BTC → Blockstream; USDT TRC20 → TronGrid; ERC20 → Etherscan V2; BEP20 → BNB RPC. API key dapat disimpan di wallet config item. Detail batas pagination/confirmations bergantung masing-masing fetch helper; perlu dicek terhadap provider contract sebelum redesign menyatakan histori lengkap.
- Wallet config listener memanggil refresh; refresh fetch semua wallet paralel lalu fetch BTC/USD Coinbase. USDT priceFor = 1; BTC pakai Coinbase spot; unknown token return 0. Satu wallet fetch failure menghasilkan data null dan label gagal memuat, tidak boleh dihitung sebagai nol.
- Wallet transaction table hanya menampilkan 40 transaksi terbaru; payout chart menggambar cumulative USD dari seluruh transaction array yang berhasil diambil.

### 41.11 Capital Flow / ROI — storage, server sync dan formula
- Storage lokal adalah `KEY` milik modul ledger (jangan tertukar dengan key tema `ffx_theme`); state berisi `rows,wd,fx,rev,dirty`. Local persist menyimpan seluruh state di browser.
- Server sync memakai `EP = API + '/api/webhook'`; POST actions `costroi:load` dan `costroi:save`, key owner, `baseRev`, rows, withdrawals dan fx. Save debounce 900ms. HTTP 401 = owner key invalid/expired; 503 = PARTNERS_ADMIN_KEY missing; 409 triggers revision conflict flow. Conflict UI menawarkan load server (discard local) atau overwrite server with local. Offline retains local.
- Rows: qty integer minimum 1; fund=size×qty; net=profit−abs(loss); status enum funded/passed/active/purchased/unset/breached. Per-firm totals group rows and withdrawals by canonical firm. cash=withdrawal−cost; ROI=cash/cost; ROE=net/funding; payback=withdrawal/cost×100; cost per $1K funding=cost/funding×1000.
- Ledger supports edit/add/delete of account rows and withdrawal rows, search, date, firm, plan, size, qty, cost, status, profit/loss and note. Export functions include CSV and ROI PNG; these are exports of manual ledger state, not direct MT5 history export.
- Timeline sums modal cost by valid date and excludes undated rows with note. Payback chart groups withdrawal by month and compares cumulative withdrawal against total cost. Firm table and status breakdown are grouped from the same computed dataset.
- Capital Flow/ROI is a separate manual ledger with owner-key sync, not the same thing as payout wallet chain balance or MT5 trading P/L. Keep three ledgers distinct.

### 41.12 Calendar recap / manual recap builder embedded in Account Dashboard
- Economic calendar filter key `ffx_cal_filter`; default impact medium+, range week, currency all. Remote calendar endpoint is `API + '/api/webhook?calendar=1&acc={accountId}'`, cache age 170 seconds, response fields `events` and `updatedAt`. Manual events from account `newsCache` are merged with remote events; remote and manual rows are not the same data source.
- Calendar UI filters impact all/medium+/high, range today/3d/7d and currency. WIB display helper adds fixed 7 hours. News blackout badge reads EA `account.newsBlackout`; it does not compute an EA lockout from the external calendar itself.
- Monthly P/L recap builder supports history, imported MT5 report, Backtest Lab, EA and manual source modes. Manual data persists under `gb_trp_manual_trades_v2`; manual state includes percentage, pair and title. Manual editor stores day-level trade rows and custom day data. Imported report parser supports MT5 HTML/text/table and matrix parsing; imported rows are transformed into per-day P/L map. Backtest mode reads active backtest session through the source bridge. EA mode reads current account history/daily context.
- Recap calendar offers monthly and weekly calendar, day modal, daily trade list, chart/cover/QR theme selection, and image rendering. Theme assets are discovered from configured theme folder; image probes and theme folder scan are presentation dependencies, not account data sources.
- Keep imported report data, manual recap data, Backtest data and EA history isolated by source mode; do not silently merge their trade rows.

### 41.13 Complete browser storage inventory — observed literal keys
The following keys were found by literal localStorage scan or explicit key constants in `akun.ts`:
- `ffx_theme`: theme choice.
- `fx_low`: low-effects preference.
- `fx_eco`: eco/ultra/realtime data polling mode.
- `faridfx_last_account`: last account hint.
- `fx_sig_tfs`: signal timeframe selection.
- `fx_sig_opt`: signal options.
- `ffx_off`: timezone display offset.
- `ffx_j_{accountId}`: Journal local cache.
- `ffx_p_{accountId}`: Challenge settings.
- `ffx_eqr`: equity chart range preference.
- `ffx_al`, `ffx_allog`: alert preference/log state.
- `ffx_cs_{accountId}`: compliance settings.
- `ffx_cname`: certificate name.
- `ffx_pt_ownerhint`: owner PIN hint state, not the PIN secret.
- `ffx_share_profile_{...}`: share profile preferences.
- `ffx_marginrule`: Margin Rule Guard config.
- `ffx_cal_filter`: economic calendar filter.
- `gb_trp_manual_trades_v2`: manual recap trade store.
- Capital Flow/ROI module local persistence key is `ffx_cost_roi_v1`; state includes rows, withdrawals, FX rate, revision and dirty flag. Owner-key server sync is a separate persistence layer.
- Session PIN for account commands is stored in sessionStorage `faridfx_pin`; Capital Flow/ROI owner key is sessionStorage `ffx_pt_key`. Neither is a localStorage data key.

### 41.14 Account Dashboard documentation status (without runtime testing)
Static source inventory and documentation now cover:
- All 21 view IDs.
- Embedded payout, capital flow/ROI, calendar recap, proof/certificate and share modules.
- Core account state/listener, command and webhook boundary.
- Major formulas, default settings and observed storage keys.
- Known source gaps: EA nested payload contract, external provider pagination/confirmation details, owner sync API backend implementation and deployed Firebase rules/indexes.

Remaining for the final testing phase (intentionally deferred):
- Desktop/mobile visual and navigation testing for all views.
- Account switch, listener cleanup, stale/offline and permission-denied runtime scenarios.
- Compare formulas against known account/trade fixtures.
- Verify every Firestore query against active security rules/indexes.
- Verify owner PIN and ROI sync against deployed API.
- Verify provider responses, pagination, empty/failure behavior and data completeness.
- Validate OHLC proof charts and exported images with real trades.
- Regression test commands and all EA/webhook integration flows.



### 41.15 Exact Capital Flow/ROI key and owner authentication correction
- Capital Flow/ROI local storage constant is `ffx_cost_roi_v1`. The stored object includes `rows`, `wd`, `fx`, `rev` and `dirty`; it is distinct from manual recap key `gb_trp_manual_trades_v2`.
- Owner gate `ownerOK()` accepts URL `owner=1`, localStorage hint `ffx_pt_ownerhint`, or sessionStorage `ffx_pt_key`. Actual sync request uses `pk()` to retrieve the owner key; hint alone does not provide the secret.
- Account command PIN uses sessionStorage `faridfx_pin`; it is separate from Capital Flow/ROI owner key.
- Capital Flow/ROI seed data is embedded as initial fallback only when local stored state is absent/invalid. Do not interpret seed rows as a live Firestore account ledger.

### 41.16 Remaining external evidence boundary for Account Dashboard
The static audit can document browser runtime behavior, but cannot authoritatively reconstruct fields that are only produced by the external MT5 EA or deployed backend. In particular:
- `positions[]`, `pendingOrders[]`, `exposure`, and exact `stats` producer contract require EA source or sanitized webhook payloads.
- `mtf[]`, `fibo[]`, `sig[]`, and `lv[]` full schema and calculation meaning require EA source or representative payloads; renderer only proves fields it reads.
- The owner-only `costroi:load/save` backend behavior requires the deployed webhook source/revision contract; client proves request shape and conflict UI only.
- Wallet provider completeness/confirmation behavior requires provider-specific API responses and current deployed config; client proves endpoints and parser branches only.
These are not gaps that can be responsibly filled by guessing from UI labels. They remain explicit external evidence dependencies, while all source-visible Account Dashboard modules are documented.



## 42. Quantum DOM — audit lanjutan konfigurasi, scoring, probabilitas dan modul pendamping

Audit ini membaca source `src/terminal/pages/qdom.ts` secara statis. Tidak ada perubahan aplikasi atau pengujian runtime pada tahap ini.

### 42.1 Konfigurasi utama Supply/Demand dan preset
- Parameter default utama `DEF`: strong threshold 1.8 ATR, medium threshold 1.0 ATR, minimum hold 6 candle, maksimum 4 zona, EMA 50, swing length 5, near-distance 0 (tanpa batas jarak), volume threshold 2.0, bobot impulse 30, freshness 25, volume 20, DOM 15, flow 10, merge gap 0.5 ATR, stale timeout 15 detik.
- `fixTh()` memastikan threshold Medium paling tinggi 0.1 di bawah Strong, minimum 0.4.
- Preset Scalp: 5m, 100 candle, 3 zona, strong 1.6, medium 0.9, hold 4, jarak 6 ATR, DOM/Wall/HTF/Volume aktif, volume 1.8, source pressure, alert distance 0.25.
- Preset Intraday: 15m, 150 candle, 4 zona, strong 1.8, medium 1.0, hold 6, jarak 12 ATR, DOM/Wall/HTF/Session/Volume aktif, volume 2.0, source EMA50, alert distance 0.3.
- Preset Swing: 1h, 200 candle, 5 zona, strong 2.0, medium 1.2, hold 8, tanpa batas jarak, DOM/Wall mati, HTF/Breakout/Volume aktif, volume 2.2, source HH/LL swing 5, alert distance 0.5.
- Preset matching hanya membandingkan subset `PMATCH` (tf, maxZ, thresholds, hold, near, toggles dan volTh). Source EMA/swing/alert distance tidak ikut identifikasi preset; jangan menganggap label preset pasti cocok pada seluruh parameternya.
- QDOM menyimpan parameter terpisah dalam localStorage key `qd_*`; konfigurasi indikator analitik, Monte Carlo dan scanner memakai key terpisah (sebagian sessionStorage). Jangan satukan key hanya karena panelnya berada di satu halaman.

### 42.2 Zona: score dan estimated hold
- Zona kandidat diurutkan Strong lebih dahulu lalu timestamp terbaru; zona dengan overlap lebih dari 50% dari lebar kandidat yang dibandingkan dideduplikasi. Lifecycle menentukan broken, active, touch/test/hold.
- `rescore()` hanya memilih zona belum broken, sisi yang relevan terhadap harga dan mode, sesuai near filter dan Premium/Discount filter. Zona yang berdekatan digabung berdasarkan gap × ATR; Strong menggantikan Medium bila bertabrakan.
- Jumlah kandidat dibatasi `maxZ`; jika potongan tidak mengandung Strong, Strong berikutnya dapat menggantikan kandidat terakhir.
- Bobot dinormalisasi dari jumlah `wImp+wFr+wVol+wDom+wFlow`. Subscore:
  - Impulse = min(1, impulse/3) × bobot impulse.
  - Freshness memakai mode accum (berdasarkan held count) atau absorb (berdasarkan jumlah test).
  - Volume = min(1, (zone volume/4)/mean volume 100 candle/2).
  - DOM = 7/15 bila depth coverage kosong; selain itu min(1, ratio/3).
  - Flow = buyer pressure untuk Demand atau seller pressure untuk Supply.
  - HTF confluence menambah/mengurangi bonus terpisah.
- Total score dibulatkan dan dibatasi 0–100. Hold probability menggunakan kalibrasi bila tier memiliki ≥15 test; selain itu heuristik dari score dan held count. Label sumber harus tetap menyebut kalibrasi historis atau heuristik, bukan probabilitas terjamin.
- Kalibrasi tier menggunakan jumlah held/test historis dan smoothing; sample sedikit tidak boleh ditampilkan seolah model statistik matang.

### 42.3 Market pressure dan direction
- Buyer pressure menggabungkan DOM 40%, taker buy share candle 20 terakhir 30%, dan aggTrade flow 30%; komponen yang hilang bobotnya dinormalisasi ulang. Jika semua hilang, neutral 50%.
- DOM dihitung dari bid/ask quantity pada jarak maksimum max(1.5 ATR, 0.05% harga); taker share dari taker-buy volume / total volume 20 candle; flow dari rolling aggTrade window yang disimpan di runtime.
- Buyer ≥55% berarti buyer dominant, ≤45% seller dominant. `trendDir()` menunggu 20 detik sebelum beralih arah dan hanya flip saat melintasi ambang berlawanan 55/45.
- Follow mode dapat mengambil arah dari EMA (harga ±0.1 ATR), struktur HH/HL atau LH/LL dan BOS, atau tekanan market fallback. Hybrid tidak memaksa satu sisi.
- Pressure bukan delta transaksi langsung; jangan menyebutnya order execution atau sinyal entry otomatis.

### 42.4 Zone diagnostics dan target analitik
- Supply/Demand zone scoring menampilkan impulse, freshness, volume, DOM, flow, HTF; diagnostics juga menampilkan coverage, jumlah test, held/pending, volume, bid/ask lots dan ratio.
- Equal highs/lows: swing terakhir 60, cluster dalam toleransi `eqTol×ATR`, minimum 2 sentuhan. Sweep = wick menembus lalu candle tutup kembali; reaction dihitung dari ekstrem 5 candle berikutnya.
- Single swing liquidity memeriksa 30 swing terakhir dan maksimal 200 candle; sweep butuh wick minimal 0.05 ATR dan jarak sekurangnya 8 candle sejak swing.
- CVD = cumulative sum(2×takerBuyVolume − totalVolume). Divergence memerlukan harga memperpanjang swing minimal 0.05 ATR dan CVD tidak mengonfirmasi arah.
- Absorption: candle range ≤1.2 ATR, volume ratio ≥ `absVol` (default 1.5), net taker pressure minimal ±0.12 dan close-position berlawanan dari agresor.
- Premium/Discount range menggunakan high/low pada `pdN` candle (default 100); EQ di 50%, OTE di 62–79%. Ini konteks lokasi, bukan trigger wajib.

### 42.5 News damping — multiplier yang benar
- Calendar source prioritas `window.__CAL()`; jika kosong, fallback `window.__NEWS()`. Event dinormalisasi ke timestamp ms, currency uppercase, impact integer.
- Filter menggunakan impact minimum (default high=3), currency default USD, pre/post window masing-masing 30 menit. News feature aktif secara default.
- Ketika event aktif, `zoneExtras()` menurunkan estimated hold menjadi `round(hold×0.8)` jika `nwDamp` aktif. Jadi damping yang benar adalah pengurangan 20% secara multiplicative pada hold, bukan mengalikan 0.2 atau menurunkan score zona.
- News memberi flag/notification dan damping pada zona; bukan auto-block semua order, bukan perintah EA, dan tidak memodifikasi probabilitas Monte Carlo secara global.
- Jika kalender utama mengembalikan array kosong, fallback manual news dipakai. Jika kalender utama berisi data, manual list tidak digabung oleh helper ini.

### 42.6 Trade planner dan Margin Rule Guard
- Planner entry memakai midpoint zona atau proximal edge; SL ditempatkan di luar zona sebesar `plBuf×ATR` (default 0.15 ATR). Risk = |entry−SL|.
- Target candidates: sampai dua zona lawan terdekat, likuiditas BSL/SSL yang sesuai, lalu 2R. Kandidat di bawah 0.8R dibuang; kandidat berdekatan dalam 0.1 ATR dideduplikasi; maksimal tiga TP.
- Risk budget = balance × `plRisk` (default 1%). Lot dibulatkan ke bawah 0.01 menggunakan `risk/(risk distance×Q.lot)`. `Q.lot` adalah unit konversi internal, bukan universal contract size.
- Margin Guard mengambil `ffx_marginrule`: default base balance, limit 80%, buffer 10%, contract 100, auto mode. Used margin aktual dari account snapshot; per-lot margin dikalibrasi dari posisi hanya bila semua posisi satu symbol, selain itu formula contract×price/leverage. Manual mode memakai balance/lots manual.
- Batas final lot memakai addSafe; hanya diterapkan untuk symbol emas. Tidak ada auto-upsize ke lot minimum. Data balance/margin/leverage tidak valid menghasilkan warning/ketidakmampuan menghitung, bukan angka aman.
- Planner hanya menyusun rencana dan ukuran risiko; tidak mengirim order.

### 42.7 FVG/iFVG structural engine
- `fvCalc()` memakai candle tertutup, minimal 25 candle, lookback clamp 20–100 (default 60), pivot minor 2 dan major 5, break confirmation 2–8 (default 3), equal tolerance default 0.15 ATR, buffer default 0.15 ATR, min FVG sesuai parameter preset.
- Sweep memerlukan wick break pivot dan candle yang sama close kembali ke dalam. Sweep dideduplikasi per candle/side; major/high-range liquidity diprioritaskan.
- FVG berasal dari three-candle gap antara candle sebelum dan sesudah displacement; ukuran minimum `minFvg×ATR`.
- MSS/CHoCH mencari close yang menembus pivot lawan terakhir dalam 30 candle sebelum sweep, dengan window maksimal 25 candle setelah sweep. Displacement body ≥0.9 ATR atau range ≥1.4 ATR memberi label MSS; jika tidak, CHoCH.
- Leg Fibonacci ditarik dari ekstrem swing/sweep; OTE 0.618–0.79; retracement 0.5/0.618/0.705/0.786 tersedia untuk scoring/entry. FVG retest atau iFVG close menjadi entry alternatif; tanpa FVG bisa retrace 70.5%, dan early market tanpa MSS ditandai HIGH RISK.
- Plan FVG memakai SL di luar ekstrem sweep + ATR buffer dan target levels dari structural/liquidity model. Risk sizing tetap memakai balance, risk%, Q.lot dan Margin Guard yang sama dengan planner zona.
- FVG grade dan eligibility harus dipisahkan dari label zone score; jangan menyamakan dua skala tersebut.

### 42.8 Monte Carlo core — asumsi, sampling dan output
- Input candles memakai data tertutup saja; candle paling akhir adalah live candle dan dipakai untuk harga/time remaining. Minimum 80 candle untuk `prep()`; residual bootstrap pool memerlukan minimal 40 standardized residual.
- Volatility estimator menggabungkan EWMA close-to-close (lambda 0.94) dengan Parkinson high-low variance. Residual distandardisasi dan di-bootstrap dalam blocks untuk mempertahankan fat tails/skew dan sebagian serial dependence.
- ATR14 dan EMA dipakai sebagai context; directional bias = 0.4 pressure + 0.3 EMA trend + 0.3 momentum. Simulated drift hanya 0.12×bias×bias setting dan decay sepanjang horizon.
- Session volatility multiplier memakai historical 168 hour-of-week buckets (minimum 10 hari data) atau session buckets; ratio clamp 0.2–12. Volatility multiplier input clamp 0.6–1.6.
- Path generation memakai seeded PRNG, block bootstrap residual, stochastic volatility multiplier lognormal, dan Brownian bridge extrema untuk high/low intrabar. Zone reaction optional; zone hold probability menurun pada repeat touch dan penetration.
- Simulasi output per candle: mean, median, p02/p05/p25/p50/p75/p95/p98, pUp, terminal distribution, pMax/pMin. Touch probability menggunakan intrabar extrema; levelStats menghasilkan cumulative touch curve dan median touch time.
- Trade plan eval: market bila entry berjarak ≤0.1 ATR dari initial price; pending terisi bila path menyentuh entry. TP/SL dievaluasi intrabar, SL didahulukan bila keduanya tersentuh pada candle sama. Open trade pada horizon dihitung mark-to-market R. P(fill) memakai seluruh path; TP/SL/open dan EV/SE dihitung conditional on filled.
- Grade A: EV ≥0.25R, pTP ≥45%, EV−2SE >0. Grade B: EV ≥0.08R dan EV−SE >0. Grade N selainnya. Ini heuristic grade pada simulasi, bukan validasi forward profit.
- Calibration memakai walk-forward windows maksimal 220, minimal 12; 150 paths mobile-lite atau 250 desktop per window. Coverage 50%/90% dibanding actual return; direction accuracy hanya dihitung saat directional bias cukup kuat (|bias|≥0.35). Calibration bukan independent out-of-sample certification.
- Monte Carlo scan jarak target memakai 2,000 path desktop atau 800 mobile-lite; M15 dan H1 masing-masing simulasi horizon 48 bar, checkpoints M15 1/2/4/8/16/32/48 dan H1 24/48. Backtest scanner memakai 200 windows desktop atau 120 mobile-lite dan minimal 12 windows.
- Scanner target input max 6 values; gold uses pip conversion, non-gold point conversion. Predicted up/down/any touch probabilities are compared to walk-forward historical frequencies. These are probabilities from this model and historical window setup, not guaranteed market outcomes.

### 42.9 Liquidity Map / Whale estimation caveats
- Liquidity Map fetches Futures 1h run-history (up to 500) and selected-window candles, OI history and top long/short position ratio in parallel; OI/ratio are optional, candles required. Cache interval 5 minutes for run history; map refresh at least 60 seconds.
- If exchange OI missing, proxy recurrence is `max(0, previous×0.996 + 0.08×candle quote volume)`. UI must explicitly identify proxy and never label it exchange OI.
- Price bins based on current price × `LQSTEP`, `LQNB` bins. Estimated liquidation bands use `LQLEV` leverage tiers and `LQMMR`; touched bins are cleared, OI reduction scales remaining estimates, positive OI adds estimated exposure using taker buy share clamped 0.15–0.85.
- Whale model derives side-position estimate from OI × smoothed top long/short ratio; ignores changes under 0.08% OI. Additions are assigned to candle VWAP (or typical price fallback); OI reductions proportionally scale the estimated stock. Confidence = min(adds/8,1)×0.6 + source coverage×0.4; High ≥0.75, Medium ≥0.45.
- Neither whale average cost nor liquidation levels identify actual wallets/traders. These are aggregated estimates from public exchange data.

### 42.10 Heatmap, tape and breakout
- Heatmap enabled only when feature flag and depth are available; snapshots every ≥3.5 seconds, up to 1,500 in memory. Price grid step from outer depth range/100; max 500 bins per snapshot.
- Wall threshold = max(median×3, p95). Quantity reduction below 35% previous is classified eaten if price touched the bin, otherwise pulled; new wall within 6 ATR is appeared. Event buffer max60. Classification is heuristic; cannot prove spoofing or intent.
- Tape groups same-side aggTrades within 600ms, max150 stored; UI displays up to30 filtered by min size. Large marker is p80 if >4 samples. Wave stores120 intervals; panel aggregates60. Tick rate uses rolling5s. Historical candles do not reconstruct live tape.
- Range breakout uses configured prior candle count (fallback3). Close outside range = breakout; wick outside but close back = fakeout. Strong breakout distance ≥0.25×ATR14 average range and body/range ≥55%. Live candle is provisional until close.

### 42.11 Auxiliary reaction tracker and confidence meter
- Reaction tracker processes only sequential newly closed candles; gaps/backfill are deliberately skipped to avoid lookahead. It tracks touches on detected zones, resolves respect/reject/break outcomes and persists up to800 events.
- `rxStats()` groups by symbol/timeframe; if fewer than15 exact TF events, falls back to all TF for same symbol when more records exist.
- Respect estimate is smoothed with prior zone hold: (respect + failed-respect + 8×prior)/(n+8). Confidence meter weights Monte Carlo directional evidence 40%, nearest-zone reaction 40%, tracker direction accuracy 20%. Without enough evidence, final confidence is capped at62%; it is an index, not calibrated probability of winning.
- Monte Carlo direction thresholds: pUp ≥57% up, ≤43% down, otherwise flat. Tracker direction accuracy enters only after ≥20 direction records.

### 42.12 QDOM storage and UI-state boundary
- QDOM main keys include `qd_sym,qd_tf,qd_n,qd_lot,qd_dom,qd_mid,qd_sess,qd_fxliq,qd_fxcvd,qd_fxpd,qd_fxheat,qd_fxplan,qd_fxnews,qd_eqtol,qd_pdn,qd_pdf,qd_absvol,qd_plrisk,qd_plbuf,qd_plentry,qd_plrr,qd_plbal,qd_nwpre,qd_nwpost,qd_nwimp,qd_nwccy,qd_nwdamp,qd_wimp,qd_wfr,qd_wvol,qd_wdom,qd_wflow,qd_frmode,qd_gap,qd_stale,qd_fav,qd_syms,qd_lots,qd_vp,qd_emal,qd_pin,qd_near,qd_vol,qd_volth,qd_z,qd_alon,qd_alsnd,qd_alntf,qd_aldist,qd_log,qd_view`.
- Additional key families include zone params `qd_maxz,qd_ths,qd_thm,qd_hold,qd_ema,qd_swl,qd_src`; heatmap and liquidity map view/window controls; scanner, Monte Carlo and reaction tracker state. Some settings use sessionStorage through `LS/SS` wrappers, not localStorage.
- Runtime buffers such as depth snapshots, aggTrade tape, heatmap snapshots and websocket state are in-memory and reset on symbol reload/page lifecycle; persisted user preferences/logs are separate.
- Account link is read-only context for balance, positions, leverage and Margin Rule Guard; QDOM itself does not submit orders.

### 42.13 Remaining QDOM documentation evidence before marking static audit complete
- Capture the full QMC `DEF` default object and exact storage-key map for its separate Monte Carlo panel; capture complete FVG preset values (minFvg, n, brk, entry, model filters) and scanner config defaults/limits.
- Verify full `detect()` and `life()` thresholds, Strong/Medium classification, zone broken/retire rules, and all HTF confluence bonus branches from source.
- Complete the signal score rubric after factor 4 (remaining factors, caps, minimum threshold, A+ / READY / WATCH state transitions), including FVG mode separately.
- Complete exact Binance endpoint/interval map, retry/fallback cadence and symbol compatibility for Spot/Futures, Liquidity Map, scanner and auxiliary modules.
- Complete all local/session storage keys and defaults by extracting constants, not inferring from visible controls.
- Runtime tests remain deferred to final stage: stale/reconnect, Spot/Futures fallback, no OI/no depth/no calendar, missing account, mobile-lite, scanner calibration, model repeatability and UI behavior.



## 43. Quantum DOM — penyelesaian rubrik sinyal, FVG dan Monte Carlo panel defaults

### 43.1 Detector dan lifecycle Supply/Demand — threshold definitif
- Detector berjalan pada candle tertutup dan memeriksa candle origin mulai index 15 sampai sebelum tiga candle terakhir. Candle origin dengan range >1.5 ATR ditolak.
- Strong Demand: maksimum close tiga candle setelah origin dikurangi body-high origin ≥ `thS×ATR`, candle berikutnya bullish body ≥0.7 ATR. Strong Supply adalah inverse. Default `thS=1.8`.
- Medium (jika aktif): displacement ≥ `thM×ATR` dan body candle berikutnya ≥0.4 ATR. Default `thM=1.0`.
- Zone boundaries mulai dari body edge origin ke wick extreme; width clamp 0.2–1.3 ATR. Impulse disimpan dalam ATR units; zone volume menjumlah origin + tiga candle berikutnya.
- Lifecycle mulai setelah tiga candle pasca-origin. Zone test dimulai saat candle range overlap dan sebelumnya tidak overlap; test ditahan jika close keluar sisi aman atau bertahan sampai `Q.hold` candles; broken jika close melewati sisi jauh. Test yang belum selesai diberi state berjalan. Wick melewati batas jauh mencatat `sw`, tetapi close yang menentukan broken.
- Build dedupe dilakukan setelah sorting Strong dahulu, lalu terbaru. Kandidat yang overlap >50% lebar zona kandidat ditolak; ini bukan union geometry.
- Swing detector memakai kiri/kanan simetris `swL`; default 5. Candle terbaru belum menjadi confirmed swing sampai cukup candle kanan terbentuk.

### 43.2 Full standard Signal Center rubric
Standard mode memilih zona aktif terdekat yang sedang disentuh atau ≤3 ATR, dengan inside priority, kemudian distance, kemudian score. Jika tidak ada, WAIT.
- Kualitas zona: max20, proporsional zone score/100.
- Posisi harga: max15; inside=15, ≤0.15ATR=12, ≤0.35ATR=8, ≤1ATR=3, selainnya0.
- Tekanan: max12; aligned buyer/seller pressure linear clamp dari 45% ke65% (score 0–12).
- Order flow: max12; delta searah 5 candle +4, 20 candle +3, CVD divergence searah +3, absorption searah dalam 8 candle +4. Total di-clamp max12.
- Liquidity sweep: max10; sweep searah yang berumur maksimal10 candle memberi 10. Tidak ada sweep = N/A (opsional, bukan penalti).
- MTF breakout: max15; panel M15/M30/H1/H4 weights 4/3/4/4. Breakout searah +1, fakeout yang mendukung +0.7, breakout lawan −1, fakeout lawan −0.3, inside range 0. Weighted average di-clamp 0–1 lalu ×15.
- Structure/EMA: max8; EMA aligned +4, structure aligned +4.
- HTF + PD/OTE: max8; overlapping same-direction HTF confluence +4; aligned premium/discount +2; OTE overlap +2. Opposing HTF produces warning and penalty.
- Penalties: active high-impact news −10 and hard block; opposing HTF confluence −6 (warning, not hard block). RR TP1 below configured minimum creates hard block. Margin violation hard block. News flag does not rely solely on damped hold.
- Total = sum row points − penalties, clamped 0–100. Candidate requires total ≥ configured minimum and price inside/≤0.35 ATR, unless READY persistence holds within 0.5 ATR and total ≥ minimum−8. No blockers. Three consecutive candidate evaluations yield READY; otherwise WATCH/confirming. A softer WATCH can appear at max(40, minimum−20) and ≤1 ATR; APPROACH ≤3 ATR; otherwise WAIT. Stale tick state PAUSE.
- Signal rows have N/A excluded from valid-factor count. READY/WATCH is a decision-assistance state, not auto-entry; chart/manual confirmation and SL remain required.

### 43.3 FVG/iFVG Signal Center rubric and grade
- FVG mode uses independent structural candidate engine; do not reuse standard eight-factor score. Candidate rows are normalized by available (non-N/A) row max and multiplied to 0–100.
- A+ requires score ≥80, valid FVG/iFVG overlap with OTE, RR ≥2, and either MSS confirmation or fully inverted iFVG.
- MEDIUM requires structural confirmation, a valid FVG entry, score ≥60 and TP1 RR meeting configured minimum. Otherwise HIGH risk.
- Candidate states are ranked trigger > zone > wait > mss > late > sweep; invalid/done candidates removed. Hybrid may show best buy and sell candidates; Follow filters to configured direction. Best candidate chosen from eligible direction.
- FVG defaults from `fvSet()`: lookback 60, min gap 0.25 ATR, break confirm 3, entry CE50, Fibonacci enabled, auto mode enabled. CFG can override these defaults; source of CFG values is the Signal Center configuration bridge.
- FVG mode temporarily hides selected overlays (zone, midpoint, medium, breakout, liquidity, PD and planner) and saves their previous states under `qd_presaved`; restore on leaving mode. This is a view/configuration behavior, not deletion of the settings.

### 43.4 Monte Carlo panel — full defaults and bounds
- Default panel mode classic, pair gold, horizon 24 candles, paths 1,000 mobile-lite / 2,000 desktop, bias 50, volatility multiplier1, zone reaction on, session volatility on, path display off, SL 1.2 ATR, RR1.5, history60, reaction mode touch, plan hidden.
- Level overlays: ISO on, zone on, liquidity on, grid off, key levels off, custom levels on. Grid `0.5,1,2`; auto tracker on; tracker scope pair; auto calibration on.
- Gold pip size0.1; scanner gold targets `50,100,200,300,500`; non-gold point targets `25,50,100,150,200`; probability scan levels `0.25,0.5,1,2`; point size1; NAS conversion factor unset (0); direction scan off; simple view; direction path on; cycle lock on; min target50.
- Allowed path count: 500/1,000/2,000/5,000. History window: 40/60/100. Horizon clamp 2–480. Bias 0–100; volatility multiplier 0.6–1.6; SL ATR multiplier 0.4–4; RR0.8–5; pip size0.001–10; point size0.001–1000; minimum target1–5000.
- Version migration v2 sets bias to25 because tracker tests indicated direction guesses were not yet proven. If version key absent/older, this migration overrides the previous default50.
- `C` settings are persisted through localStorage wrappers; custom level config under `custom`; tracker snapshots under `track`. Despite helper name `SS`, this implementation writes localStorage, not sessionStorage.
- The separate Signal Center settings are `qs_min` (default70, clamp40–95), `qs_notif` true, `qs_snd` false, `qs_lay` side, `qs_preset` default, `qs_fv` FVG settings, `qs_ev` event log. These are distinct from the QMC panel's short keys.

### 43.5 Model interpretation and no-lookahead boundaries
- Zone detector, FVG structural detector and reaction tracker consume closed candles. Live candle is used for current price and remaining candle time, not as a completed structural bar.
- Scanner walk-forward uses historical origin points and actual future candles only for outcome comparison; it requires at least12 windows. The scanner probability and backtest comparison must be shown separately.
- The Monte Carlo path generator does not model broker spread, commission, swap, slippage, execution latency, partial fills, market impact or actual EA order execution. Planner lot sizing is a separate arithmetic layer and does not make the Monte Carlo path execution realistic.
- Historical calibration windows overlap in time by design (step max(2,H/6)); results are not independent samples. Calibration and scanner backtest are diagnostic, not proof of predictive edge.

### 43.6 QDOM static-audit completion boundary
Source-visible QDOM engine behavior is now documented across sections 36–37 and 42–43: zone detector/lifecycle, scoring, flow, MTF, liquidity map, whale estimate, heatmap, tape/wave, breakout, FVG/iFVG, planner, margin guard, news, Monte Carlo, scanner, calibration and reaction tracker. Remaining external dependency is the live data provider behavior (Binance responses/availability/rate limits) and `CFG` bridge values supplied by the host app. Runtime tests—including fallback, stale state, mobile performance, probability repeatability and data-empty scenarios—remain intentionally scheduled for the final testing stage.



## 44. Backtest Lab — audit lanjutan data pipeline, engine, rules dan persistensi

Audit statis terhadap `src/terminal/pages/backtest.ts`. Tidak mengubah source aplikasi dan tidak menjalankan simulasi runtime.

### 44.1 Data source dan timeframe
- Timeframe internal: M1 60s, M5 300s, M15 900s, M30 1800s, H1 3600s, H4 14400s, D1 86400s.
- Binance source memakai Spot REST `/api/v3/klines`, host utama `api.binance.com`, fallback `data-api.binance.vision`. Bukan Futures kline endpoint.
- Fetch paginasi per maksimal 1,000 candle, mundur memakai `endTime=firstOpenTime−1`; batas total berasal input bars. Jika kedua host gagal, tampilkan error dan sarankan CSV.
- Binance candle response dipetakan ke timestamp open time (ms→s), OHLC; volume dan taker data tidak dimasukkan ke model.
- Dataset CSV mengidentifikasi delimiter dari tab/semicolon/comma dan mendukung header date/time/OHLC atau positional format. Timestamp numeric 9–13 digit, ISO-like YYYY-MM-DD / DD-MM-YYYY dan Date.parse fallback; semua date string dibaca/ditulis sebagai UTC.
- CSV parser memakai split sederhana per delimiter dan bukan RFC4180 quote-aware parser. Field berisi delimiter dalam quoted string tidak didukung.
- Validasi candle: OHLC positif, high ≥ low, high/low dikoreksi agar mencakup open/close. Timestamp disortir ascending; duplikat timestamp dibuang dengan mempertahankan row pertama. Minimal 50 unique valid candles untuk dataset final.
- Multi-file import membaca file satu per satu; tiap file boleh lolos minimal1 row, lalu semua digabung, sort, dedupe dan finalisasi minimal50. File gagal dilewati dan dirangkum; file valid lainnya tetap dipakai.
- Base timeframe inferred dari sekitar 400 timestamp difference pertama, memakai nilai sekitar persentil30; decimals inferred dari maksimal80 close awal, dibatasi 0–5. Untuk Binance baseSec dipaksa sesuai timeframe pilihan.
- Instrument guess berdasarkan nama: XAU/GOLD/PAXG contract100, spread default0.3 bila falsy; BTC/ETH/SOL/BNB contract1, spread BTC10/ETH1/others0.1. Ini heuristic defaulting, bukan broker symbol specification; perhatikan spread nol bisa diganti ke default saat guess.
- Higher timeframe dibentuk dari base candles dengan agregasi OHLC. Current aggregate candle dihitung hanya sampai replay cursor; candle berikutnya tidak dibaca untuk current view. Cache per timeframe dibersihkan saat dataset diganti.

### 44.2 Replay engine and no-lookahead behavior
- Replay start index = max(min(60,n−1), floor(25% × n)); session begins with initial balance, empty positions/pending/closed and initial equity point.
- Play uses requestAnimationFrame accumulator and configurable speed; each frame processes up to500 base candles. Step processes N candles; Step Bar advances to end of current aggregated timeframe bar or next timeframe bar if current is complete.
- Rewind stores pre-candle snapshots in memory, max1,200 checkpoints. Snapshot includes positions, pending, closed length, balance, IDs, equity length/last point, peak/DD, day state, breach and violations. Rewind only works for candles processed since current page/session; it is not a persistent historical undo log.
- Current aggregated candle OHLC is truncated to replay cursor, avoiding future candles in chart/indicator calculation. Indicator computation uses data up to visible cursor.
- Equity sampling stride is max(1,ceil(n/4000)); manual action on same timestamp updates existing point rather than duplicate. Max DD is peak-to-equity; separate balancePeak is used for balance-based trailing DD.

### 44.3 Order pricing, spread and execution sequence
- Tick = 10^-decimals; pending proximity band = max(1.2×spread, 2 ticks). Pending price inside the band around bid/ask is rejected as too close; type is inferred by side and price.
- BUY market enters at close/current base price + spread; SELL market enters at current base price. Floating mark BUY=close; SELL=close+spread.
- BUY limit fill when candle low + spread ≤ limit; fill price min(limit, open+spread). BUY stop when high+spread ≥ stop; fill max(stop, open+spread). SELL limit when high ≥ limit; fill max(limit, open). SELL stop when low ≤ stop; fill min(stop, open).
- Pending fills are processed before existing-position exits. Margin is rechecked on fill; a triggered order is canceled if used margin exceeds equity or enabled prop margin limit.
- A newly filled order is checked for SL/TP on its fill candle. SL takes priority if both touch. TP for LIMIT is counted only if candle close also passes TP (to avoid assuming whether TP occurred after fill); STOP pending TP can use intrabar touch. Existing position SL/TP both touched same candle also gives SL priority.
- Existing BUY SL gap exit uses min(SL,open); BUY TP uses max(TP,open). SELL applies spread to stop/target comparisons and open fill. This is a deterministic conservative candle model, not tick-by-tick path reconstruction.
- Newly opened market positions are not evaluated by the existing-position loop on their opening candle; pending positions have a separate fill-candle SL/TP check.
- Manual close uses current cursor price (SELL includes spread), close all cancels pending. Reverse closes old side and opens opposite at market without carrying SL/TP; user must reapply brackets.
- Commission = configured commission × lots at close. No swap, overnight financing, variable commission tiers or separate exchange fees found. Spread is a constant configured input; no historical spread series or dynamic slippage model.
- Candle model cannot determine actual intrabar order of high/low; SL-first policy is conservative but can differ from real execution.

### 44.4 P/L, risk and performance formulas
- Margin per lot = contract × current price / max(1, leverage). Used margin = sum(marginPerLot × lots). Equity = balance + floating P/L. Margin limit = (balance or equity per config) × marginPct/100.
- Floating P/L = signed(mark−entry) × lots × contract. BUY mark=close; SELL mark=close+spread.
- Closed gross P/L = signed(exit−entry) × lots × contract; commission = comm × lots; net P/L = gross−commission; balance updated by net.
- Trade R = net P/L / (abs(entry−initial SL) × lots × contract); null without valid initial SL. MFE/MAE are favorable/adverse price distances, not money. The closed trade stores initial/current SL and TP, timestamps, indices, commission, reason, R, MFE and MAE.
- Risk lot formula = floor((balance × risk%)/(abs(entry−SL) × contract) ×100)/100; then UI may enforce minimum0.01, which can exceed requested risk. Formula does not include commission, slippage, gap risk or min-lot risk warning in computed budget.
- Default SL distance is max(manual autoSL input or ATR14, 5 ticks). ATR14 is simple mean true range over up to14 prior closed aggregate bars, not Wilder smoothing. RR presets derive TP = entry ± distance×RR; default bracket fallback RR1.5.
- Stats use closed trades only: wins pnl>0, losses pnl<0, zero excluded from win/loss; win rate wins/all closed; PF gross positive / abs gross negative (Infinity when positive gross and no loss); expectancy net/closed count; average win/loss; average R only among trades with valid R; max consecutive losses; best/worst trade. Return uses balance−initial, not equity−initial. Net statistic sums closed pnl and excludes floating P/L.
- Max DD uses peak equity sampled by engine; DD% = max dollar DD / peak equity at each sampled point. Equity curve can be downsampled to ~4,000 points, while peak/DD still updates every processed candle.
- Consistency = largest positive closed-trade day / total closed net profit ×100, grouped by UTC close date; evaluated only after target hit. This is a configured simulator rule, not universal prop firm rule.

### 44.5 Prop rules and Max Floating Loss
- Defaults: initial balance10,000; contract100; leverage100; spread0.3; commission0; prop mode on; margin limit80% balance; buffer10%; Max FL1%; Max FL buffer0.5%; no-SL grace30s; daily loss5%; overall loss10%; static DD; equity basis; target8%; consistency40%; block margin on; stop on breach; risk1%; auto bracket off; autoSL0; magnet off.
- Config keys: `ffx_bt_cfg`; legacy migration source `ffx_marginrule`; indicator visibility `ffx_bt_ind`.
- Daily loss reference resets at UTC date boundary and uses dayStartEq. Overall static floor = initial−initial×overall%; trailing floor = selected peak balance/equity−initial×overall%. Peak balance and peak equity are tracked separately.
- Rule evaluation order: daily loss, overall DD, then margin rule if positions remain. Target is tracked independently. Violation key dedupes same type per UTC day.
- If stop-on-breach enabled, positions are closed at current candle mark (SELL includes spread), pending orders cleared, breach state stored and replay paused. If stop disabled, violation is recorded but simulation continues.
- Margin order check first prevents used margin > equity; prop block additionally rejects new/filled order over margin limit. Max lot helper returns safe and max lots rounded down to0.01, with safe limit applying buffer.
- Max FL order risk = abs(entry−SL)×lots×contract; allowed money = initial balance × max(0,maxFL−clamped buffer)/100. SL may be omitted at entry but grace timer then forces close at current price if SL remains absent. Grace timer pauses background-tab elapsed time by adding large interval gap to due time.
- SL cannot be moved to a loss risk exceeding effective Max FL; break-even/profit-side SL allowed. Max FL is a local simulator rule, not a broker/EA enforcement.
- Prop rule parameters are configurable and must not be presented as identical to any named firm's actual policy without independent rule source.

### 44.6 Indicators, chart drawings and analysis
- Built-in overlays: EMA20, EMA50, EMA200, SMA50 and Bollinger20,2. EMA alpha=2/(n+1), SMA rolling mean, Bollinger population standard deviation (divide by n). Indicator arrays start only after warmup; EMA warmup up to5×period.
- Indicator state visibility persisted under `ffx_bt_ind`; indicator calculations only use bars up to replay cursor. No evidence of RSI/MACD/volume indicators in this overlay definition.
- Chart supports selectable timeframe aggregation, chart drawings, magnet snap, drawing drag/edit, trade position/pending overlays, SL/TP/entry lines, chart context menu and order placement from drawing/menu. Drawings persist in session snapshot.
- Drawing-based order placement is routed through same validation/order functions; chart interaction does not bypass margin, side, SL/TP or Max FL checks.
- Equity curve, account rule panels and result table update from simulator state. Closed trade table shows last200 trades, UI initially limits visible rows to20 with show-more control.

### 44.7 Local and Cloud persistence
- IndexedDB database `ffx_bt`, version1, object store `kv`, key `last`. Local save debounced1,500ms and stores full dataset arrays, cursor, positions, pending, closed, balance, equity, draw, DD, breach, violations, target and timeframe. Restore is offered as “resume last session”.
- Local config and indicator preferences use localStorage keys `ffx_bt_cfg`, `ffx_marginrule` migration and `ffx_bt_ind`. Cloud redirect migration marker `ffx_bt_cloud_redirect_migration`.
- Firestore path `users/{uid}/backtestSnapshots/latest` plus `chunks/{zero-padded-index}`. Snapshot v2 includes candle arrays, session trade state, equity/DD, drawings, day state, breach/violations, target, timeframe/view, indicators and config.
- Normal cloud save splits serialized snapshot into 350,000-character chunks, writes metadata, deletes old chunks in batches up to450 and writes chunks sequentially. Explicit auth/user required. Restore validates metadata chunk count, candle field presence and equal OHLC/time lengths, then rehydrates typed arrays.
- Cloud restore requires user confirmation and replaces currently open session. It does not merge two backtest sessions.
- Local `persist()` does not schedule cloud save: the `scheduleCloudSave()` call is explicitly disabled to avoid Firestore quota usage. Cloud backup is a separate explicit action / auth migration path, not continuous autosync.
- Anonymous-to-auth migration helper reads source cloud backup, asks before replacing existing target backup, writes larger 700,000-character chunks in batches of five, then metadata. Auth/redirect path may call cloud save/migration.
- Cloud security rules, actual project quota and deployed behavior are outside this file; verify at final integration stage.

### 44.8 Import/export and instrument assumptions
- CSV export includes id,side,lots,open_time,entry,close_time,exit,sl,tp,reason,R,commission,pnl. It exports closed trades only; no pending/open positions, candle data, equity curve or config.
- PNG report uses 1200×675 landscape and displays net, return, trades, win rate, PF, expectancy, max DD and avg R plus equity curve; label says historical simulation, not guaranteed results. Theme from `GBC_CERT_ENGINE.getTheme('BACKTEST')` with fallback palette.
- Dataset name drives instrument guess; this can silently set contract/spread assumptions. User must verify contract, leverage, spread and commission before interpreting results. Contract100 default is not universal across XAUUSD, crypto, indices, FX or CFD brokers.
- Binance source is Spot OHLC only. It is not equivalent to XAUUSD/FX broker candles, nor does symbol price imply matching broker contract, session, timezone or spread.
- Data source, instrument, timeframe, timezone and cost assumptions should be included in any exported report or displayed adjacent to results.

### 44.9 Static audit completeness and final test boundary
Source-visible Backtest Lab now documented across sections 13, 29, 38 and 44: data import/fetch, timeframe aggregation, replay/no-lookahead, order types, execution assumptions, P/L, margin, prop rules, Max FL, indicators, drawing, stats, exports, local IndexedDB, cloud snapshot and auth migration. Runtime testing remains deferred:
- CSV variants, malformed headers, timestamp zones, duplicate timestamps, merged files and minimum candle counts.
- Binance primary/fallback, pagination, rate limits, unavailable symbol and Spot-vs-broker data differences.
- BUY/SELL market and all pending types, gap fills, same-candle SL/TP, spread, commission and margin rejection.
- Daily reset UTC, static/trailing DD, balance/equity basis, Max FL grace, no-SL auto-close, consistency and breach stop.
- Indicator no-lookahead, HTF aggregation, replay speed, rewind and large dataset performance.
- IndexedDB resume, Firebase auth, cloud chunk integrity, restore replacement, permission-denied and quota errors.
- CSV/PNG accuracy and mobile chart interaction.



## 45. Terminal Chart — audit statis source, widget, AI bridge dan deployment

Audit utama pada `src/terminal/pages/terminal.ts`, ditambah routing dan access boundary dari `src/terminal/meta.ts`, `src/terminal/pages.ts`, `src/app/terminal/page.tsx`, `src/components/TerminalFrame.tsx`, serta `src/app/api/terminal-page/[name]/route.ts`. Tidak ada source aplikasi yang diubah.

### 45.1 Arsitektur pemuatan halaman
- Registry `MODULES` mendefinisikan `terminal` sebagai Terminal Chart, `ready:true`, minimum level `member`. Page key default sama dengan nama modul; dokumen HTML disediakan oleh `PAGES.terminal` dari `src/terminal/pages/terminal.ts`.
- Hub `/terminal` membaca akses melalui `/api/member/tool-access`; fallback `/api/member/me` memulihkan level jika endpoint akses gagal. Saat membuka alat, client meminta ID token lalu POST `/api/session` agar cookie sesi server tersedia.
- `TerminalFrame` memuat iframe ke `/api/terminal-page/terminal`, bukan mengimpor chart runtime sebagai React component. Route bersifat force-dynamic, validasi nama modul, cek `gb_session` dengan Firebase Admin, baca minimum level dari `siteSettings/tradingTools` dan fallback ke `MODULES`; admin punya pengecualian kecuali sedang mode View As.
- Route menghasilkan HTML hanya untuk sesi valid dan akses yang cukup. Modul Terminal Chart tidak membatasi subview melalui `mod.views`; seluruh konten HTML terminal disediakan.
- API base default lama adalah `https://funded-journey-nu.vercel.app`. Env `TERMINAL_API_BASE` opsional dapat mengganti literal base URL dalam pola tertentu `get('api') || '<base>'`; nilai `self` mengubahnya ke same-origin. Ini bukan rewrite semua URL eksternal.
- Di dalam dokumen, konten terminal dirender sebagai `iframe.srcdoc`. Tema host dibaca dari `document.documentElement.dataset.theme`; variabel CSS host disalin ke dokumen iframe, TradingView theme/background/grid disesuaikan dari luminance warna host. MutationObserver dan event `ffx-theme` menandai dokumen stale dan memuat ulang saat tab aktif; reload manual juga tersedia.
- Karena srcdoc dibangun ulang ketika tema berubah, widget dan chat iframe juga dibuat ulang. Tidak ditemukan penyimpanan local/sessionStorage khusus untuk state pilihan chart, simbol, mode MTF atau chat history pada source Terminal Chart.

### 45.2 Market widgets dan chart surfaces
- Terminal menggunakan TradingView embed eksternal: ticker tape, mini symbol overview, advanced chart, economic events, stock heatmap, crypto coins heatmap, forex heatmap, forex cross rates, timeline dan technical analysis.
- Konfigurasi ticker tape berisi BTC, ETH, XAUUSD, IHSG, S&P500, Nasdaq, EURUSD, USDIDR, Silver dan DXY. Ini adalah simbol provider TradingView, bukan feed yang diambil dan dihitung sendiri oleh aplikasi.
- Macro panel memakai beberapa advanced chart eksternal, termasuk DXY, US 10Y yield, WTI dan S&P 500. Market heatmap/forex heatmap/cross rates/timeline/technical analysis adalah widget provider dan tunduk pada ketersediaan simbol, jaringan serta kebijakan embed TradingView.
- Multi-Timeframe XAU view menyediakan enam advanced chart terpisah: M1, M5, M15, M30, H1 dan H4; simbol dasar OANDA:XAUUSD. Widget menggunakan timezone Asia/Jakarta pada konfigurasi yang mencantumkannya.
- Multi-Pair view membangun maksimal enam advanced chart berdasarkan input `mpSym1..mpSym6`; fallback tiap slot adalah `BINANCE:BTCUSDT`. Interval default D, timezone Asia/Jakarta, dan widget dibuat pertama kali ketika mode MP dibuka. `isMultiPairLoaded` mencegah pembuatan ulang otomatis setelah pertama kali dimuat dalam instance iframe.
- Single/MTF/MP switch hanya mengubah wrapper visibility dan status toggle. Ia tidak mengubah feed, menyinkronkan cursor antar chart, atau membentuk data multi-symbol lokal.
- Widget TradingView berjalan di origin pihak ketiga. Source repository tidak memiliki kendali terhadap OHLC raw, latensi, data plan, batas simbol, atau histori yang disediakan provider.

### 45.3 Historical Gold Chart dan Trend Log
- Historical chart lokal memakai Chart.js 4.4.2, bukan TradingView. `priceData` merupakan array statis 124 baris bulanan (2015–2025) yang berisi month, year, high dan low; tidak ada fetch harga real-time untuk chart ini.
- Chart merender dua dataset line: HIGH dan LOW. All-time memakai label bulan/tahun dan titik disembunyikan; pilihan tahun menampilkan nama bulan dan point radius3. Chart lama dihancurkan sebelum chart baru dibuat.
- Dropdown tahun chart dan tabel saling disinkronkan; default all-time, tabel narasi default ke tahun paling baru.
- Trend Log memakai `rawData` hardcoded berisi monthYear, trend, desc dan factor. Render table memfilter berdasarkan substring tahun; trend diberi warna melalui keyword uptrend/rebound/breakout atau downtrend/crash/koreksi.
- Angka high/low dan narasi tidak diambil dari live market API dalam file ini. Jangan menyebutnya sebagai harga live atau sumber resmi historis tanpa verifikasi sumber data terpisah.

### 45.4 News, macro, heatmap dan market context
- Market Feed & Tips memakai tab News/Analysis. News memakai TradingView Timeline embed; tips/analisis adalah konten yang tertanam di HTML, bukan hasil kalkulasi order-flow lokal.
- Economic Events memakai TradingView Events widget. Stock, crypto dan forex heatmaps memakai embed masing-masing; Forex cross rates menampilkan EUR, USD, JPY, GBP, CHF, AUD, CAD dan IDR.
- Clock menampilkan waktu Asia/Jakarta dengan update setiap detik. Session badge dihitung dari UTC hour menggunakan jam tetap: Sydney 21–06, Tokyo 00–09, London 07–16, New York 12–21 UTC. Label WEEKEND/CLOSED digunakan saat tidak ada sesi aktif; tidak ada pengecekan kalender hari libur atau jam DST dalam daftar jam statis ini.
- Session windows tersebut adalah heuristik jam tetap dalam source, bukan feed status exchange/holiday. Perbedaan daylight-saving dan hari libur tidak ditangani otomatis.
- Layout grid responsif: <768px satu kolom, <1100px dua kolom dengan sidebar260px, selebihnya sidebar300px. Mobile nav scroll ke section IDs.

### 45.5 AI Assistant, chart capture dan context
- Chat assistant mengirim POST `/api/gemini` dengan model `gemini-2.5-flash`. Teks user dan gambar diubah ke Gemini contents format; riwayat chat disimpan hanya pada array memory `chatHistory` di iframe, tidak ada persistence browser yang ditemukan.
- Sebelum setiap request, code mencoba membaca `window.parent.__FXAI.buildPromptFresh()`. Jika tersedia, fresh EA/Firestore context ditambahkan sebagai pesan user terpisah; jika gagal, request tetap dikirim tanpa EA context.
- `__FXAI` adalah parent-window bridge, bukan data source yang diimplementasikan oleh `terminal.ts`. Isi prompt, koleksi Firestore, freshness dan permission-nya perlu dirujuk ke implementasi parent/Account Dashboard, bukan diasumsikan dari Terminal Chart.
- Image upload dibaca FileReader sebagai base64 inline data. Jika teks kosong, default prompt adalah analisis teknikal chart secara detail.
- Auto-Capture menggunakan html2canvas pada parent container `priceLineChart`, scale2, menghasilkan `historical-chart.png`, lalu memasukkan file ke image input dan memanggil jalur analisis gambar yang sama. Ini menangkap chart historis lokal, bukan keseluruhan dashboard/TradingView iframe.
- Quick prompt chips hanya mengisi textarea; user tetap perlu mengirim prompt. Chat history tidak disimpan melintasi iframe reload/tema change.

### 45.6 External dependencies and security boundaries
- Runtime external dependencies: Google Fonts, Tailwind CDN, Chart.js CDN, Firebase compat scripts dan TradingView embed scripts; Gemini request melalui internal `/api/gemini`.
- Firebase compat scripts/config initialization ada dalam HTML, tetapi source Terminal Chart yang diaudit tidak menunjukkan query Firestore langsung. EA context diambil melalui parent bridge jika tersedia.
- Route access boundary memakai server-verified session cookie dan effective membership level; jangan menggantinya dengan sekadar client-side hiding.
- API base replacement hanya mengubah pola base tertentu yang tertanam dalam HTML. Endpoint Gemini relatif `/api/gemini` tetap same-origin dari iframe.
- External provider failure dapat menghasilkan widget kosong atau error meskipun route HTML berhasil. Route sukses/HTTP 200 tidak membuktikan semua widget, feed, AI, atau parent bridge berjalan.

### 45.7 Static audit completeness and final test boundary
Source-visible Terminal Chart architecture, widget inventory, symbol/timeframe configuration, static historical chart, trend log, session clock, theme propagation, iframe routing/access, AI bridge dan capture flow telah didokumentasikan. Runtime/integration tests ditunda:
- Auth cookie valid/expired, membership threshold, admin dan View As, denied redirect.
- Iframe srcdoc load/reload, parent theme changes, delayed inactive-tab reload, mobile sizing dan chart resize.
- TradingView widgets: symbol availability, MTF intervals, six custom pairs, heatmaps, events, cross rates, timeline, theme and provider-blocked network.
- Validate static 124 monthly records and historical data provenance; check trend log completeness and year filter behavior.
- Clock/session behavior across DST, weekend, holidays and Indonesia timezone.
- `__FXAI.buildPromptFresh()` success/failure, freshness, user permissions, and absence of sensitive context leakage.
- Gemini API errors, empty response, rate limits, multimodal upload, large image, chat history after reload.
- html2canvas availability, canvas taint/CORS, blob creation, image-input handoff and AI image analysis.
- API base override values (default/self/custom), session route, CSP and iframe origin behavior.



## 46. Cross-tool integration, routing, access and shared runtime audit

### 46.1 Module registry and route map
- `src/terminal/meta.ts` is the module registry consumed by the Terminal Hub and server-side terminal-page route. Registry keys include `terminal`, `backtest`, `qdom`, and account-tool aliases.
- `src/terminal/pages.ts` maps the four HTML payloads: `terminal`, `backtest`, `qdom`, and `akun`. Account aliases resolve to the same `akun` HTML payload through `pageKey: "akun"`; they are not separate independently implemented HTML applications.
- `src/app/terminal/page.tsx` renders the module catalogue and obtains the effective level/minimum levels from `/api/member/tool-access`. It requests a Firebase ID token, posts it to `/api/session` to set `gb_session`, then navigates to `getModuleHref(mod)`.
- `src/app/t/[name]/page.tsx` validates the module slug and renders `TerminalFrame`. `src/components/TerminalFrame.tsx` embeds `/api/terminal-page/{name}` in an iframe.
- `src/app/api/terminal-page/[name]/route.ts` is the server delivery boundary. It resolves the registry entry and HTML payload, validates session and module access, then applies presentation-only workspace CSS/injections and returns private no-store HTML.
- The page route's module validation, registry mapping and HTML delivery are distinct from the separate membership page's catalogue display. Hiding a card in the hub is not the security boundary; the API route performs the actual access check.

### 46.2 Membership and authorization flow
- Hub access metadata is read from Firestore `siteSettings/tradingTools.minLevels`; invalid/missing configured levels fall back to each module's `meta.ts` `minLevel`.
- The hub reads the user's effective level from `users/{uid}.level` and applies `levelExpiresAt` expiry. Its fallback to `/api/member/me` is for restoring the displayed level if tool-access configuration fails; the protected HTML route still independently verifies the session and current access.
- `POST /api/session` verifies the Firebase ID token and creates an HttpOnly, Secure, SameSite=Lax `gb_session` cookie with a five-day max age. `DELETE` clears it.
- The HTML route verifies `gb_session` with Firebase Admin, loads configured module minimum level, and independently checks effective membership. Super-admin bypass is conditional on the `gb_viewas` cookie when it is one of member/verified/vip; otherwise admin receives full access.
- Owner-only Account Dashboard control view is additionally gated: Trade Management's `control` view is filtered out unless the requester is super-admin and not in member/verified/vip view-as mode. Do not treat the general verified-level tool access as permission to operate owner controls.
- Runtime tests still required for expired/invalid session, expired membership, settings overrides, super-admin and view-as combinations, and owner-control denial.

### 46.3 Shared Account Dashboard runtime and alias model
- The Account Dashboard, Market Analysis, Trade Management, Performance, Risk & Compliance, Signal Center, Trading Journal, Account Manager, Command Intelligence, Share Center, and News registry entries point to the same `akun` payload.
- The server route filters visible tabs/views based on each alias's `views` list and activates the first permitted view. This is a scoped presentation of one runtime, not separate data engines.
- Existing DOM is intentionally retained when hiding views because shared listeners/runtime/data dependencies may refer to it. Future redesign must preserve the runtime's required DOM IDs, data attributes, events and initialization sequence unless a separately approved refactor maps those dependencies.
- Shared runtime means one correction to the `akun` source can affect multiple aliases. Visual isolation is applied at delivery time; it does not imply independent state or database boundaries.
- QDOM and Backtest have their own HTML payloads and are not Account Dashboard aliases. Terminal Chart is its own payload and additionally hosts its inner chart iframe.

### 46.4 API base and cross-repository dependency
- The terminal-page route defines the legacy API base `https://funded-journey-nu.vercel.app`. Optional `TERMINAL_API_BASE` replacement changes only the exact embedded fallback pattern `get('api') || '<legacy-base>'`; it does not rewrite every absolute URL or the relative `/api/gemini` route inside Terminal Chart.
- Empty environment value preserves the legacy endpoint; `self` replaces the matching legacy base with an empty same-origin base; a custom URL replaces only matching occurrences.
- This establishes a runtime dependency on the Funded Journey deployment for terminal API calls under the default configuration. The Funded Journey repository/deployment is a read-only dependency for this audit and must not be modified as part of the Mystery Gacha work.
- Source inspection alone does not establish that the external endpoint is reachable, compatible, healthy, or currently serving the expected EA/webhook schema. Confirm with a later controlled integration test and sanitized response evidence.

### 46.5 Theme, navigation and nested iframe boundaries
- `TerminalFrame` is the outer site iframe. Terminal Chart contains an additional inner `terminalFrame` iframe and the server route injects a load listener to apply editorial CSS to its same-origin document.
- The terminal page route injects shared workspace navigation/presentation CSS and tool-specific styling into the HTML response. These are delivery-layer presentation changes; do not mistake them for the underlying tool's original runtime logic.
- Account aliases share the parent Account Dashboard HTML/runtime but hide the global HUD/strips and unselected views through CSS scoping. QDOM, Backtest and Terminal Chart receive separate focused-tool polish.
- Theme synchronization and nested-frame reload behavior must be tested after all documentation is finished, especially whether child iframe state, chart embeds and AI chat survive theme changes/reloads.

### 46.6 Data ownership and dependency boundaries
- Account aliases consume the Account Dashboard's existing account/Firestore/EA runtime; they do not create separate account stores per alias.
- QDOM has its own market-data and local configuration/runtime; it can reference account context for planning but remains a separate market-analysis engine.
- Backtest Lab uses its own imported/historical market data and local simulation state; do not equate its simulated trades with MT5 account history or live account writes.
- Terminal Chart combines third-party TradingView embeds, local historical chart data, and optional parent `__FXAI` account context. Its external widget/feed data is not the same source as QDOM's Binance stream or the Account Dashboard's MT5/Firestore account state.
- Share/recap surfaces may consume Account Dashboard history/analytics, but generated share artifacts are presentation/export outputs, not authoritative MT5 records.
- These boundaries must be preserved during redesign: shared navigation and visual language do not imply shared data source, identical freshness, or interchangeable calculation semantics.

### 46.7 Static integration audit completion and deferred verification
The source-visible module registry, page mapping, hub access metadata, session-cookie creation, server-side module authorization, view filtering, shared Account Dashboard alias model, legacy API-base replacement and nested iframe presentation layer are documented. The following remain unverified until final testing:
- End-to-end sign-in, session creation, refresh, expiry and sign-out across hub and iframe route.
- All role/minimum-level permutations including admin View As and owner-only control gating.
- Actual deployment value of `TERMINAL_API_BASE`, endpoint reachability and response compatibility with EA/webhook data.
- Cross-tool account selection/data freshness consistency and whether any tool unintentionally writes to account records.
- Parent/child iframe navigation, CSP, same-origin behavior, theme propagation, reload and mobile layout.
- Real provider availability (Binance, TradingView, Gemini, Firebase, external API) and rate-limit/failure handling.
- No runtime, browser, database, or live-provider tests are claimed by this static audit.


## 47. External dependencies, environment contract and deployment evidence audit

### 47.1 Runtime package and framework baseline
- `package.json` declares Next.js 15.5.7, React 19.1.2, Firebase client 12, Firebase Admin 13, TypeScript 5.6, Three.js / React Three Fiber, AWS S3 SDK, pdf-lib and qrcode.
- Declared scripts are only `dev`, `build`, and `start`. No test, lint, typecheck, emulator, or deployment verification script is declared in this manifest.
- `next.config.mjs` enables React strict mode only. No repository-level image host, CSP, redirect, rewrite, or security-header configuration is declared there.
- This audit records declared dependencies; it does not claim installed lockfile resolution, production build success, or runtime compatibility.

### 47.2 Environment variable contract
The committed `.env.example` declares:
- Public Firebase client: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_VAPID_KEY`.
- Firebase Admin: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
- Authorization and scheduled endpoints: `ADMIN_EMAILS`, `CRON_SECRET`, `MT5_SIGNAL_WEBHOOK_SECRET`.
- Private PDF storage: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`.
- Source also reads `TERMINAL_API_BASE` in the terminal-page HTML delivery route, but this variable is absent from `.env.example`.
- Source also contains a relative `/api/gemini` dependency in the Terminal Chart path; its server route/configuration and required secret must be inventoried separately before claiming the AI path is deployable.
- An example file documents variable names only. It does not prove that Vercel Production/Preview/Development has the variables configured or that values match the intended Firebase/R2 projects. Never record secret values in this blueprint.

### 47.3 Firebase client, Admin and push dependencies
- `src/lib/firebase/client.ts` initializes the client app from the six public Firebase variables and obtains Firebase Auth.
- VIP push token registration requires browser Notification and Service Worker support, user permission, a supported Firebase Messaging environment, and `NEXT_PUBLIC_FIREBASE_VAPID_KEY`. iOS requires Safari Home Screen standalone mode.
- The service worker is `public/firebase-messaging-sw.js`; it receives Firebase config through its registration query string. The worker and browser permission flow require browser/device testing.
- `src/lib/firebase/admin.ts` initializes Admin SDK from `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`; escaped newline sequences are normalized. Missing variables throw at runtime.
- Firebase Admin Auth and Firestore are used server-side for session cookies, membership, terminal module access, notifications and other protected APIs.
- No `firebase.json`, `firestore.rules`, or `firestore.indexes.json` is present at the repository root on the inspected main branch. Consequently Firestore Rules, index deployment, emulator configuration and project alias mapping cannot be verified from this repository snapshot. Absence from this repo does not prove those configurations do not exist in Firebase Console or another deployment repository.

### 47.4 Funded Journey Firestore dependency used by VIP signal processing
- `src/lib/vipSignalEngine.ts` contains a fixed Firestore REST project target for project ID `funded-journey`, with a Firebase Web API key embedded in source, and reads account/history/marketBars documents through the Firestore REST API.
- The key is a client-style Firebase API key, not a substitute for Firestore authorization. Actual access still depends on the target project's Firestore Rules and document visibility.
- The signal webhook and VIP cron call this engine. The webhook validates `MT5_SIGNAL_WEBHOOK_SECRET`, validates accountId, reads the requested account, and rejects snapshots that are not LIVE before dispatching events.
- The scheduled VIP sync reads a selected realtime account when no accountId is passed; the webhook path is explicit-account scoped. Retry-only webhook requests process the push retry queue without rescanning the account.
- This creates a cross-project dependency on the Funded Journey Firestore database and its Rules/schema. The external repository/project is read-only for this task; no change is authorized or performed there.
- Verify exact target project, collection schema, Rules, freshness and sanitized REST responses during final integration testing. Source inspection alone cannot prove current database accessibility or correctness.

### 47.5 Binance and scheduled price alert dependency
- `src/app/api/cron/price-alerts/route.ts` reads `notificationSettings/global.priceAlerts`, checks category enablement, and requests Binance USDⓈ-M Futures `exchangeInfo` and 1-minute klines for BTCUSDT, XAUUSDT and QQQUSDT.
- Alert direction/threshold and cooldown are persisted through `priceAlertState/{symbol_direction}`; generated alert records are written to `notifications`; FCM tokens are read from user profiles and sent in batches.
- The route requires exact `Authorization: Bearer <CRON_SECRET>`. `src/app/api/cron/sync-vip-signals` uses the same secret; `/api/webhooks/mt5-signal` uses the distinct `MT5_SIGNAL_WEBHOOK_SECRET`.
- Both cron route handlers exist in source, but no `vercel.json` is present at the inspected repository root and no schedule definition is evidenced here. A route existing does not establish that it is scheduled or invoked by an external scheduler.
- The user's earlier preference to avoid cron for the notification feature is a product constraint to revisit before enabling or adding any scheduler. This audit only documents existing route code and does not create or activate a cron schedule.
- Binance availability, symbol listing, QQQUSDT contract existence, API limits, FCM delivery and dead-token cleanup need live verification. The handler skips unavailable/non-TRADING symbols but fails the request if exchangeInfo or a requested symbol's kline call returns a non-OK response.

### 47.6 R2 and document/export dependencies
- `.env.example` documents Cloudflare R2 credentials for private PDF storage; package manifest includes AWS S3-compatible SDK.
- Presence of credentials in the environment, bucket existence, access policy, upload/download signing behavior and CORS are not visible from source declarations alone and require deployment-side evidence.
- PDF, QR and share-card libraries are declared dependencies; actual production artifact delivery depends on their route implementation, storage configuration and browser/download testing.

### 47.7 Deployment configuration gaps and evidence register
Source-visible findings:
- `TERMINAL_API_BASE` is used but omitted from `.env.example`.
- `firebase.json`, root Firestore Rules/index files and `vercel.json` are absent from the inspected main-branch root.
- Cron route handlers exist, but schedule configuration is not evidenced in this repository snapshot.
- Firebase Admin, Firebase Messaging, R2, Gemini and cross-project Firestore availability cannot be inferred from environment variable declarations.
- Package scripts do not define automated test/lint/typecheck commands.
Required external evidence for final test stage:
1. Vercel project/branch and deployment environment variable names (values must remain secret), including `TERMINAL_API_BASE`, Firebase Admin, Firebase client, VAPID, R2 and webhook/cron secrets.
2. Firebase project identity, Auth configuration, Firestore Rules, indexes, service-account permissions and intended cross-project access for Funded Journey.
3. Whether and how existing cron endpoints are invoked; do not enable a new scheduler without explicit product approval.
4. Gemini endpoint configuration and quota/error behavior.
5. R2 bucket, CORS, object access and private PDF delivery behavior.
6. Live provider reachability and representative sanitized responses for Binance, TradingView, FCM and Funded Journey Firestore.
7. Build/typecheck and browser tests, including login, module access, nested iframes, notification permissions and API failure cases.

### 47.8 Audit status
The source-visible environment contract, Firebase initialization, push prerequisites, cross-project VIP signal reads, Binance price-alert route, secret-gated endpoints, R2 dependency and deployment-evidence gaps are documented. No environment secret was read or changed, no deployment setting was changed, no external Firebase/Cloudflare/Vercel project was modified, and no runtime test is claimed. Final integration tests remain deferred as requested.


## 48. Application API surface and supporting-service inventory

### 48.1 Inventory scope
- A recursive Git tree inventory of `main` returned 245 paths across `src/app/api`, `src/lib` and `src/components`. The API route inventory contains 70+ route handlers (the exact count can change as routes are added); this section groups them by product domain rather than treating every endpoint as a terminal dependency.
- API route existence and source-level auth checks are documented here. This is not a penetration test, route-by-route contract test, or proof that all handlers are deployed.

### 48.2 Gacha and reward economy APIs
- Public catalogue: `GET /api/gacha/packages` reads `gachaPackages`.
- Authenticated gacha flow: `POST /api/gacha/open`, `POST /api/gacha/pull`, `GET /api/gacha/history`, and `GET /api/gacha/me`. These use Firebase verified-user identity and collections `gachaSessions`, `users`, and `gachaPackages`.
- Redemption: `GET /api/redemptions` and `POST /api/redemptions/[id]/claim`; records include `redemptions`, `redemptionClaims`, package and user state.
- Challenge endpoints: `GET /api/challenges`, `GET /api/challenges/[id]`, join/task/claim routes; state includes `challenges`, `challengeProgress`, and `challengeClaims`.
- Credits and referral: `/api/credits/daily`, `/api/credits/promo`, and `/api/referral`; user balances, promo redemption and referral records are server-managed. These are business-critical economy endpoints and must not be replaced with client-only UI state during redesign.

### 48.3 Member and terminal-support APIs
- Member identity and access: `/api/me`, `/api/member/me`, `/api/member/tool-access`, and `/api/session`.
- Realtime account/signal surfaces: `/api/member/realtime-signals`, `/api/member/realtime-signals/trade-detail`, and `/api/member/vip-indicator`.
- Push subscription and tests: `/api/member/push-token` and `/api/member/test-push`.
- Member support: `/api/member/support` and `/api/member/support/[id]`, backed by `supportTickets` and `messages`.
- Member PDF: `/api/member/pdf`, `/api/member/pdf/[id]`, and `/api/member/pdf/advance`, backed by documents, settings, entitlements, advance payment and checkout/lock collections.
- IB/partner member APIs: `/api/member/ib` and `/api/member/partners`.
- Most member endpoints call `requireUser`; public partner listing is an exception and must be checked for its intended public data scope. Terminal HTML delivery separately validates the `gb_session` cookie and module-level access.

### 48.4 Community APIs and data domains
- Posts: `/api/community/posts` and `/api/community/posts/[id]` support feed reads, creation and post interactions/updates/deletion; related collections include `communityPosts`, `communityProfiles`, `communityFollows`, `likes`, `comments`, and `replies`.
- Profiles and discovery: `/api/community/profile`, `/api/community/profile/[username]`, and `/api/community/discover`; username mapping uses `communityUsernames`.
- Social graph: `/api/community/follow`, `/api/community/follow-requests`, and `/api/community/connections`.
- Messaging: `/api/community/messages` and `/api/community/messages/[conversationId]`; conversation membership and messages use `communityConversations` and nested `messages`.
- Media and reports: `/api/community/media`, `/api/community/media/upload`, and `/api/community/reports`.
- These handlers generally verify the Firebase user. Redesign must preserve server-side ownership, follow/privacy and conversation-participant checks; a hidden UI action is not an authorization control.

### 48.5 Admin API surface
- Admin route families include challenges, chat/presence/conversion, community moderation, credits, events, gacha, IB, live portfolio, members, moderators, notification settings/dispatch/tests, partner banners/partners, PDF documents/payments/settings, promos, push members/signals, redemptions, rewards, stats, storage/object, submissions, support, trading-tools and verification history.
- The inspected admin handlers commonly use `requireAdmin`, which verifies Firebase ID token and checks verified email against `ADMIN_EMAILS`. Moderator/support-specific paths may use `requireSupportStaff` and profile role checks instead; these roles are not interchangeable with super-admin.
- Admin mutations often append `adminLogs`; this is an audit trail and should remain distinct from UI notifications or ordinary user activity.
- Admin storage, PDF payment/proof, support and community moderation routes have separate data and permission boundaries. Each requires its own final permission and negative-case test.

### 48.6 Shared server libraries and UI services
- `src/lib/auth/server.ts`: Firebase ID-token verification, super-admin email allowlist, moderator/support-staff checks and common error handling.
- `src/lib/firebase/client.ts` and `src/lib/firebase/admin.ts`: browser and server Firebase initialization; do not mix client credentials and Admin credentials.
- `src/lib/server/members.ts`: membership/effective-level logic consumed by protected member and terminal flows.
- `src/lib/server/notifications.ts`: notification and admin-notification dispatch helpers.
- `src/lib/server/gacha.ts`, `economy.ts`, `gacha-constants.ts`, and `src/lib/server/rewards.ts`: economy constants, package/reward and server-side gacha behavior.
- `src/lib/server/live-chat.ts`: live-chat server behavior; `pdf-access.ts`, `pdf-storage.ts`, and `pdf-watermark.ts`: PDF authorization, storage and watermark pipeline.
- `src/lib/vipSignalEngine.ts`: external Funded Journey Firestore reader, signal normalization, event detection, notification and retry queue. It is a high-impact shared service used by webhook/cron/member signal flows.
- UI support components include `SessionSync`, `PushMessageHandler`, `PushOptInReminder`, `RealtimeSignalsSection`, `VipIndicatorPanel`, `LiveChatWidget`, `LiveAdminPortfolio`, and `TerminalFrame`. Their mount/unmount and auth context can affect subscriptions and session state; do not remove as visual clutter without tracing consumers.

### 48.7 Data-contract and security invariants for redesign
- Firebase Admin SDK writes must remain server-side. Client UI must call the existing authenticated API rather than writing privileged collections directly.
- User-owned records must remain scoped to verified UID; admin routes must remain protected by server-side role checks; guest live chat access tokens must remain separate from authenticated user identity.
- Gacha pulls, credit awards, promo redemption, referral, challenge claims and redemption claims are transactional/economy-sensitive flows. Preserve idempotency, validation, balance updates and server-generated outcomes.
- Push tokens are private user data; notification dispatch must retain category settings, recipient filtering, batch limits and dead-token cleanup.
- Community post/media/message/report data has privacy and ownership boundaries. UI filtering alone is insufficient.
- Terminal page authorization is independent from hub card visibility. Do not infer access from route slug or front-end state.
- Exact per-route request/response schemas, transaction atomicity, Firestore Rules interaction and all negative permission cases remain to be verified in the final test stage.

### 48.8 Inventory completion status
The route families, major data domains, shared server libraries, UI service components and high-impact security/economy invariants are now documented at source-inventory level. This section does not claim every route's full field-by-field schema has been transcribed. Routes unrelated to the four trading tools (community, gacha, PDF, support and admin operations) are included as application-level dependencies, not as instructions to redesign those systems in the current trading-tools phase. Runtime testing remains deferred.


## 49. Detailed shared contracts: authentication, member, economy, gacha and notification

### 49.1 Authentication contract
- `requireUser(req)` accepts a Firebase ID token only from the `Authorization: Bearer <token>` header and verifies it through Firebase Admin Auth. Missing/invalid token returns 401.
- `requireAdmin(req)` builds on `requireUser`; admin access requires verified email and membership in comma-separated `ADMIN_EMAILS`. Failure returns 403.
- `requireSupportStaff(req)` permits super-admin or a user whose `users/{uid}.role` equals `moderator`. This is a separate role contract.
- `handleError` passes through thrown Response objects; unexpected errors are logged server-side and returned as generic 500.
- `apiFetch(user,path,init)` obtains a fresh client ID token and adds Bearer authorization. For body requests it sets JSON content type. UI redesign must preserve this auth header convention.
- `/api/session` is a distinct session-cookie exchange used by terminal HTML; do not assume every API accepts the `gb_session` cookie as a substitute for Bearer token.

### 49.2 Validation contract
- `readJson` accepts only a non-null, non-array JSON object.
- `str` trims and enforces type/required/max length; `oneOf` enforces a literal enum; `int` enforces integer bounds; `isoDate` normalizes parseable date strings to ISO.
- `internalLink` accepts only a local absolute path beginning with one slash, rejects protocol-relative paths, backslashes and values longer than 200 characters. `httpsUrl` requires HTTPS and max 500 characters.
- Shared enums include event/challenge statuses, verification modes, reward types and notification categories. Front-end forms should use these exact allowed values, not invent alternate labels as stored values.

### 49.3 Member document and level contract
- Canonical member document: `users/{uid}`. `touchMember` initializes missing `credits` to 100, `createdAt`, and `level=member`; updates normalized email and display name when supplied.
- Effective level reads `level` and optional ISO `levelExpiresAt`; expired or unknown levels fall back to `member`. Access decisions should use effective level, not raw level alone.
- `INITIAL_CREDITS=100`. The helper `creditsOf` returns stored numeric credits or that default if absent; avoid rendering missing credit values as zero.
- `apiFetch` returns parsed JSON and throws an Error containing response text for non-2xx responses. UI should handle error states rather than assuming every response is JSON success.

### 49.4 Gacha contract and transaction lifecycle
- Rarity enum: `common | rare | epic | legendary`; rank order 0–3. Package statuses: `draft | active | archived`.
- `POST /api/gacha/pull` requires `packageId` (string max100, no slash), `requestId` (8–64 chars, alphanumeric/underscore/hyphen), optional `count` restricted to 1 or 10.
- Session ID is deterministic: `{uid}_{requestId}`. Existing session returns the same result, preventing a repeated request from drawing again.
- Pull runs in a Firestore transaction: reads session/user/package; resumes an existing pending session when present; enforces 1.5s per-user cooldown; checks package active/start/end, credits and stock; performs weighted crypto-random selection; applies optional pity; decrements finite pool stock; deducts credits; writes pending session and user pendingSessionId.
- Pity counter is per package in `users/{uid}.pity`; when configured, reaching the threshold attempts a reward at or above configured rarity and resets the counter after a qualifying win. If no eligible pity reward is available, normal weighted selection is attempted.
- Session persists `poolVersion`, `poolSnapshot` and `pitySnapshot` for audit. Reward payload exposed to the client is card metadata (id/title/rarity), not secret reward payload.
- `POST /api/gacha/open` requires `sessionId`, verifies session ownership, marks pending session opened and clears matching user pendingSessionId. Calling it again for an already-opened session succeeds idempotently.
- Important UX constraint: reveal animation completion triggers open; closing/reloading during pending state must recover/resume the pending session rather than issuing a fresh draw.
- `GET /api/gacha/history` and `GET /api/gacha/me` are authenticated user-scoped views. `GET /api/gacha/packages` is a public package catalogue.
- `ownedCounts` derives card ownership from opened sessions, with a maximum query limit of 2000 sessions. Collection progress is therefore derived from session history, not a separately authoritative inventory ledger.

### 49.5 Credit, check-in, promo and referral contracts
- Daily check-in uses WIB day key (UTC+7), seven-day reward cycle `[5,5,10,10,15,15,50]`; multipliers are member 1x, verified 1.5x, VIP 2x. GET returns claimedToday, streak, multiplier, rewards and nextReward; POST transactionally credits once per WIB date.
- Promo redemption POST requires `code` (3–32 uppercase alphanumeric/underscore/hyphen). Transaction checks prior redemption, active/expiry/quota and daily failed-attempt cap (8); increments promo used count and credits user in the same transaction. Per-user redemption ID is `{uid}_{code}`.
- Referral GET creates/returns a seven-character referral code and reports count/canApply/bonus/windowDays/max. POST accepts code, rejects self-referral, repeat use and accounts outside the seven-day window; both parties receive 20 credits and inviter count increments. Maximum referrals per inviter is 50.
- Referral codes are generated using cryptographic random selection. Applying a code updates both user documents and creates a notification record in one Firestore transaction.
- These are virtual credits in the app economy, not cash balances. Keep copy and UI labels explicit so they cannot be mistaken for withdrawable funds.

### 49.6 Reward secret and redemption contract
- `rewardSecrets/{rewardId}` stores secret reward payloads. Shared mode tracks `stock` and `claimed`; unique mode advances `nextIndex` and marks individual item documents claimedBy/claimedAt.
- Reward delivery uses a two-stage transaction helper: read secret and selected item first, then apply stock/index updates. Keep all transaction reads before writes.
- `creditAmount` converts a credits-type reward payload to a non-negative integer; non-credit reward types do not add credits.
- Redemption eligibility can depend on owned card count for a particular package/card or ownership across a package pool. This is calculated from opened gacha sessions, not client-supplied counts.

### 49.7 Notification delivery contract
- `notifyUser` first checks `notificationSettings/global.categories[category]`; optional community preference keys are checked against `communityProfiles/{uid}`.
- Inbox documents are stored in `notifications` with audience=user, userId, title/body (100/500 character caps), category, safe internal deepLink and createdAt. A supplied notificationId uses document create semantics; an existing ID avoids duplicate inbox creation.
- Push sends only when `users/{uid}.pushEnabled === true` and non-empty `fcmTokens` exist; tokens are deduplicated and sent in batches of up to 500.
- `notifyAllUsers` creates one audience=all inbox record and pages push-enabled users in groups of 500; it does not create a per-user inbox record for every recipient.
- Safe deep links must start with a single slash and reject protocol-relative paths/backslashes; invalid paths fall back to `/notifications`.
- Delivery helper catches and logs errors, returning null/void rather than throwing to the caller. A successful API response therefore does not necessarily prove push delivery succeeded.
- The inspected helper does not itself remove invalid FCM tokens from failed multicast responses. Do not document or assume dead-token cleanup until a separate verified implementation is found.

### 49.8 Remaining contract gaps
- This section transcribes shared helper and high-impact economy/gacha contracts. Full field-by-field schemas for all admin, PDF, support, community and storage routes remain outside this pass.
- Firestore indexes/rules and production values remain external configuration, not inferred from source.
- Idempotency, concurrent stock contention, failed push handling, and access-denial paths still require the final runtime/negative-case test stage.


## 50. Detailed contracts: private object storage, PDF access and community messaging

### 50.1 Cloudflare R2 private storage adapter
- `src/lib/server/pdf-storage.ts` creates an S3-compatible Cloudflare R2 client lazily using `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME`.
- The adapter exposes private object put/get/list/delete helpers; PDF helpers are aliases over the same private object operations.
- Object keys reject empty values, leading slash, `..` and backslash. Listing is capped to 1–1000 keys per call and returns truncated/items metadata.
- The adapter does not generate public URLs or signed download URLs. Consumers must enforce access before proxying object bytes; bucket access policy/CORS/public exposure must be verified in Cloudflare externally.
- Storage metadata is application-supplied; it is not itself an authorization boundary.

### 50.2 PDF Advance purchase and entitlement
- `GET /api/member/pdf/advance` is authenticated and returns eligibility, ownership, pending payment or checkout information. Eligibility requires effective VIP level; an approved entitlement is read from `pdfEntitlements/{uid}`.
- Checkout state is keyed by UID in `pdfAdvanceCheckouts/{uid}`, defaults to a 30-minute open checkout, and uses configured advancePrice (fallback 100000). The QRIS payload is generated from configured/static template, converts static POI to dynamic, inserts amount and recomputes CRC16.
- `POST /api/member/pdf/advance` accepts multipart form fields `proof` and `checkoutId`; checkoutId must equal authenticated UID. Proof accepts JPG/PNG/WEBP/PDF, 1 byte–5 MB.
- Proof bytes are written to private R2 under `payment-proofs/{uuid}.{ext}`. A Firestore transaction then verifies current VIP, no approved entitlement, no pending payment lock, and a valid unexpired checkout; creates `pdfAdvancePayments/{uuid}`, sets `pdfPaymentLocks/{uid}` pending and marks checkout submitted.
- If the transaction rejects/fails, uploaded proof is deleted. Admin notification is sent after successful submission. This is a manual review flow; source does not establish automatic payment confirmation.
- `memberPdfAccess(uid)` checks effective VIP, approved IB partner evidence and approved advance entitlements. Starter access requires VIP plus approved partner or advance; Advance tier requires approved advance. Preserve these server-side checks rather than deriving access from a front-end purchase flag.

### 50.3 Community media upload contract
- `POST /api/community/media/upload` requires Bearer-authenticated user and multipart field `files`; accepts 1–3 image files, JPEG/PNG/WebP, maximum 2 MB each.
- File bytes are checked against basic file signatures (JPEG, PNG, RIFF/WEBP) before storage. Objects are written privately under `community/{uid}/{uuid}.{ext}` with owner metadata.
- Response returns private object keys in `images` and profile nickname. These keys are not public URLs; downstream media read route must authorize access before serving.
- Source-level risk to record for final testing/review: validation and upload occur sequentially. If an earlier file has already been uploaded and a later file fails validation or storage, this handler does not visibly clean up earlier uploaded objects. This may leave orphaned private objects. Do not silently alter this behavior during UI redesign; handle as a separately approved backend fix.

### 50.4 Community conversation contract
- `GET /api/community/messages/[conversationId]` requires authenticated participant membership and rejects rejected conversations. It returns conversation metadata, the other participant's profile, and up to 100 messages ordered by createdAt ascending.
- `POST` accepts action enum `accept | reject | read`. Accept/reject is allowed only for a pending request addressed to the current user; read resets the caller's unread count and writes lastReadAt.
- Message send route is a separate POST handler and should retain its own validation and participant/status checks. The conversation endpoint must not be treated as a generic read/write document API.
- The guest live-chat access path is separate: `authorizeLiveChat` allows support staff, a verified member matching chat.userId, or a guest presenting a token whose SHA-256 hash matches guestTokenHash. Guest tokens must not be conflated with Firebase member tokens.

### 50.5 Storage and privacy invariants
- Private R2 object keys, payment proof, community media and PDF content must not be rendered as public links without a verified authorized delivery path.
- Firestore metadata and object bytes are separate resources: deleting or changing a Firestore record does not automatically prove the R2 object was deleted unless a route explicitly performs both.
- Any later UI redesign must preserve upload limits, MIME/signature checks, authenticated ownership, entitlement checks, conversation participant checks and manual payment-review state.
- External R2 credentials, bucket policy, lifecycle rules, CORS and deployed object visibility remain unverified until inspected in the provider console. Runtime tests remain deferred.


## 51. Detailed admin contracts: trading-tool access, members, notifications and operational controls

### 51.1 Trading-tool access settings
- `GET /api/admin/trading-tools` and `PUT /api/admin/trading-tools` require super-admin authorization through `requireAdmin`.
- Canonical setting: `siteSettings/tradingTools.minLevels`, a map from module key to `member | verified | vip`.
- GET merges stored values over defaults from `MODULES[].minLevel`. PUT rejects unknown module keys or invalid level values, fills all known modules from defaults, and writes `updatedAt` and `updatedBy`.
- The module catalogue and server-side terminal route authorization remain authoritative. The admin setting is not a substitute for terminal route enforcement.

### 51.2 Notification settings and broadcast
- `GET/PUT /api/admin/notification-settings` require super-admin. Canonical document is `notificationSettings/global`.
- Category switches include account_security, live_chat, ticket_support, payments, partners_ib, pdf_module, membership_vip, trading_signals, rewards_gacha, events_giveaways, announcements, new_challenges, reward_updates, custom and price_alert.
- Price alert configuration includes global enabled, intervalMinutes restricted to 1/5/15/30/60, cooldownMinutes 1–1440, and per-asset BTCUSDT/XAUUSDT/QQQUSDT enabled/upPercent/downPercent thresholds (each >0 and ≤20).
- PUT uses a full replacement write (`merge:false`) after normalizing known categories and all three assets. UI must submit the complete settings structure; a partial category-only payload will not preserve the previous settings.
- `GET/POST/DELETE /api/admin/notifications`: GET returns up to 200 broadcast inbox records; POST creates audience=all notification with title max100/body max500/category/deepLink, optionally sends FCM to push-enabled users; DELETE only removes audience=all records. Create/delete actions append `adminLogs`.
- Broadcast FCM paging is 500 user docs and multicast batches are up to 500 tokens. Invalid/unregistered tokens are removed from user documents. Response includes sentCount and failedCount; inbox creation and push delivery are distinct outcomes.

### 51.3 Push system test vs VIP push
- `POST /api/admin/notifications/test` uses `requireAdmin`; accepts category and targetLevel `all | member | verified | vip`. Sends a clearly marked `[SYSTEM TEST]` payload and returns eligibleTokens, sentCount, failedCount, cleanedTokens and failure reason summary. For targetLevel=all it also creates an audience=all systemTest inbox record; filtered tests do not create broadcast inbox entries.
- `POST /api/admin/push-signal` is a separate legacy VIP push path. It uses Bearer-authenticated `requireUser` plus a user document `isAdmin===true` or `isSuperAdmin(decoded)`; targets users whose raw `level === vip` and pushEnabled true, with a query cap of 200 user documents. Do not confuse this with the category-aware system test or general broadcast endpoint.
- `GET /api/admin/push-members` requires super-admin and scans at most 1000 users; response includes a truncated flag when the cap is reached. Its active status requires pushEnabled and at least one non-empty FCM token.
- Push endpoints have different recipient selection, caps and auth checks. Do not merge them into one UI action without preserving those semantics.

### 51.4 Member management and moderator role
- `GET/POST /api/admin/members` require super-admin. GET supports email-prefix query and otherwise returns 30 newest users; response exposes UID, email/name, raw and effective level, expiry, credits, adminNote, moderator flag and createdAt.
- POST accepts uid, level, optional days (0–3650) and note (max300). It updates level, levelExpiresAt, levelSource=admin and adminNote, then notifies the user and writes adminLogs. VIP changes additionally send a PDF-module access notice.
- `GET/POST /api/admin/moderators` requires super-admin. GET lists up to 200 users with role=moderator. POST toggles role for a UID; it refuses to demote/promote a super-admin account and logs grant/revoke. Moderator role is distinct from super-admin allowlist and must not imply full admin access.
- `GET /api/admin/stats` returns aggregate counts for users, gachaSessions, pending challenge submissions, active challenges/packages/events and challengeClaims. It is an aggregate dashboard endpoint, not a financial ledger.

### 51.5 Partner and IB administration
- `GET/POST/PATCH/DELETE /api/admin/partners` requires super-admin. Partner kinds: broker/prop; grant levels: verified/vip. Records include name, URL, tagline, promo code, logo, instructions, grantLevel, grantDays, bonusCredits, active, clicks and audit metadata.
- URLs and logos require HTTPS. Grant days are bounded 0–3650; bonus credits 0–100000. PATCH supports a dedicated active-only shape or full detail update. DELETE removes the partner document.
- `/api/admin/ib` reviews `ibSubmissions`; approve/reject is transactional and only pending submissions can be processed. Approval may raise a member's effective level (never lower it), grant configured bonus credits, mark `ibAccounts` approved and create an inbox notification; rejection deletes the account-key reservation to permit resubmission. Actions are logged.
- Partner grant, IB approval and manual member-level update are separate pathways. A redesigned admin panel must expose the source and expiry of a grant rather than assume all VIP grants have identical provenance.

### 51.6 Promo and reward administration
- `/api/admin/promos`: admin CRUD for `promoCodes`; code uppercase pattern 3–32 chars, credits 1–100000, maxUses 0–1,000,000, optional expiry, active flag. PATCH toggles active; DELETE deletes the code. Every mutation logs.
- `/api/admin/rewards`: CRUD for `rewardSecrets`; reward types url/code/text/image/credits and modes shared/unique. Shared mode stores one payload and stock; unique mode stores per-item payload documents and a nextIndex pointer. Credits reward is forbidden in unique mode. Secret payloads are masked in GET response.
- Reward deletion is blocked after any claim; unique items can be appended, shared stock can be incremented. Preserve secret masking and claim immutability in admin UI.

### 51.7 Public operational portfolio endpoint — security review finding
- The route is named `/api/admin/live-portofolio` (spelling as in repository) but its GET handler does not call `requireAdmin` or another auth helper in the inspected source.
- It reads the Funded Journey Firestore REST `accounts` collection and one selected account's `history`, then returns account label/broker/leverage, balance/equity, P/L, risk limits, MTF summary, top pairs and recent trades.
- Selection prefers a live account, then EA enabled, then latest updatedAt. Connection state is LIVE ≤45s, STALE ≤120s, otherwise OFFLINE. Cache TTL is 60s; stale fallback can be served for up to 300s after provider error.
- Because the route has no visible auth check and returns trading-account/portfolio fields, this is a high-priority exposure finding. Do not assume the endpoint is safe because of the `/admin/` path. Verify intended public-vs-private product behavior and authorize a separate backend fix before altering it. Do not expose embedded provider API key values in docs or UI.

### 51.8 Admin audit and UI invariants
- Admin mutation logs use `adminLogs` with actorUid, action, targetType, targetId, createdAt and sometimes details. They are operational audit records and should remain queryable.
- Access settings, notification category switches, push tests, member level, moderator role, partner grants, IB reviews, promo/reward stock and live portfolio are distinct admin capabilities with different request contracts.
- The spelling `live-portofolio` and `push-signal` is the current route contract; do not silently rename endpoints during visual redesign.
- This pass documents source contracts and findings only. It does not modify authorization, data or endpoint behavior. The live-portfolio auth finding requires owner decision and final negative-case testing.


## 52. Remaining admin contracts: challenge, event, gacha, PDF, support, moderation and storage

### 52.1 Challenge administration
- `GET/POST/PATCH/DELETE /api/admin/challenges` requires super-admin. GET lists up to 200 challenge summaries.
- POST accepts 1–10 tasks. Each task has generated id `t1...`, title max120, instruction max500, verification enum, HTTPS URL, optional buttonLabel max40. For code verification, answer codes are written to server-only `challengeSecrets/{challengeId}`, separate from public challenge document.
- Completion rule is `all | min`; min mode requires minTasks between 1 and task count. Start/end are ISO-normalized and end cannot precede start. Participant limit 0 means unlimited; max 1,000,000.
- Optional rewardId must reference existing `rewardSecrets`. Challenge stores title, description, status, timing, participant count/limit, completion rule, reward metadata, tasks, revision and audit fields.
- PATCH changes status only. DELETE is blocked when participantCount >0; archive instead. Delete also removes challengeSecrets. Active creation/status transition broadcasts notification.
- Keep challenge secret codes out of client payloads and preserve participant-count deletion guard.

### 52.2 Event administration
- `GET/POST/PATCH/DELETE /api/admin/events` requires super-admin. GET returns up to 200 records sorted by createdAt.
- POST stores title max120, description max2000, status enum, ISO start/end, and internal-only deep link; end must not precede start.
- PATCH updates status only. DELETE removes the event record. Scheduled/active creation and status changes broadcast an events_giveaways notification.
- Event deep links are constrained to safe local paths by `internalLink`.

### 52.3 Gacha package administration
- `GET/POST/PATCH/DELETE /api/admin/gacha` requires super-admin; GET returns up to 100 packages.
- POST requires pool size 1–30; each entry has generated id, title max60, rarity enum, integer weight 1–1,000,000 and optional stock 0–1,000,000 (null means unlimited).
- Package fields: name max80, description max500, cost 1–100,000 credits, status enum, foil hex color, optional start/end, optional pity rarity and pityEvery 2–200. Pity rarity must exist in pool. New package starts poolVersion=1.
- PATCH supports status change or transactional restock. Restock requires entryId and amount 1–1,000,000; unlimited-stock entries cannot be restocked. Successful restock increments poolVersion so later sessions can preserve a pool snapshot.
- DELETE removes package document; source does not visibly block deletion when sessions reference it. Record this as a potential historical-reference consistency issue for final testing/owner review, not as an assumed data-loss event.

### 52.4 Credit administration
- `POST /api/admin/credits` requires super-admin and accepts email plus amount 1–100,000. It resolves an existing Firebase Auth user by email, then transactionally increments `users/{uid}.credits` (default 100 if missing).
- Success sends a rewards_gacha inbox/push notification and creates an adminLogs record. This is a virtual-credit grant, not a cash payout or wallet transfer.

### 52.5 Redemption administration
- `/api/admin/redemptions` is super-admin-only and manages redemption campaign records. Its lifecycle is separate from a member's `POST /api/redemptions/[id]/claim` flow and from the underlying rewardSecrets stock/unique item delivery.
- Keep admin campaign status, user claim eligibility and secret reward delivery as three separate layers. Claiming must remain server-side and must not trust a client-provided ownership count.

### 52.6 PDF document and checkout settings
- `GET/POST/PUT/DELETE /api/admin/pdf/documents` requires super-admin. GET returns up to 200 documents ordered by createdAt.
- POST accepts multipart `file`, `title`, `description`, `tier`; tier is starter/advance, PDF max20MB, validates `%PDF-` signature and parses page count before storing privately under `documents/{uuid}.pdf`. Firestore metadata in `pdfDocuments/{id}` includes storageKey, fileName, size, pageCount, active and audit fields.
- PUT updates metadata and optionally replaces file. New object is uploaded first; Firestore metadata update follows; failed metadata update deletes the new object; after successful update old object is deleted.
- DELETE soft-deactivates the document then deletes its private object. This is not a hard delete of the Firestore document.
- `GET/POST /api/admin/pdf/settings` controls `pdfSettings/checkout`: advancePrice (1,000–100,000,000) and static QRIS template. QRIS validation checks TLV structure, CRC16, static POI and absence of amount tag; source includes a default QRIS template.
- `GET /api/admin/pdf/payments/[id]/proof` requires super-admin and streams private proof object with private/no-store and nosniff headers. Proof approval/rejection is handled by submissions endpoint, not by this proof-read endpoint.

### 52.7 Support ticket and live chat administration
- Support ticket list/read/reply/status routes use `requireSupportStaff`, not super-admin-only `requireAdmin`. Ticket list returns up to 200 `supportTickets`.
- Ticket detail supports message (max2000) and status enum updates; mutation runs a Firestore transaction, notifies the user and writes adminLogs.
- Live chat list uses `liveChats` ordered by updatedAt, max200; staff presence is stored in `chatPresence/{uid}`.
- Chat detail supports staff reply, attachment reference, status and assigned-admin changes within a transaction. Admin actions are logged. `/convert` transactionally converts a live chat into a support ticket and carries message context.
- Staff role is the moderator/support role from auth helper; do not expose support controls to ordinary members or assume every support agent is super-admin.
- Presence GET/POST is support-staff scoped in source; POST refreshes the caller's lastSeenAt. GET should be tested for its intended caller behavior because its signature has no Request argument in the inspected route.

### 52.8 Community moderation and verification submissions
- `GET/POST /api/admin/community-moderation` requires super-admin. GET lists up to 200 `communityReports`; POST accepts reportId and action enum `hide | restore | resolve | reopen`. It targets community post records and writes adminLogs. UI should distinguish content visibility actions from report workflow state.
- `GET/POST /api/admin/submissions` requires super-admin and aggregates review queues including challengeSubmissions, vipIndicatorRequests and pdfAdvancePayments. POST selects a source and decision `approve | reject`, optional reason max300; processing uses Firestore transactions and writes adminLogs. PDF advance review updates payment/lock/entitlement state and user notifications; challenge/indicator decisions update their respective domain state.
- `GET /api/admin/verification-history` requires super-admin and reads user-targeted adminLogs (up to 200) as verification history. This is a view over audit records, not a separate authoritative history collection.

### 52.9 Partner banner and storage manager
- `GET/PUT /api/admin/partner-banner` requires super-admin; canonical setting `siteSettings/partnerBanner` fields enabled, imageUrl, targetUrl, imageAlt, updatedAt and updatedBy. Both image and target URL permit HTTP or HTTPS in source; enabling requires both URLs. PUT uses full replacement (`merge:false`).
- `GET /api/admin/storage` requires super-admin; lists up to 1000 private R2 objects and correlates keys with up to 1000 PDF documents and live chats. It reports source, uploader, owner type, title, active and deletable; search is client-query parameter `q`. Result includes totalObjects, totalBytes, truncated and scannedAt.
- `GET/DELETE /api/admin/storage/object` requires super-admin. Only `documents/` and `live-chat/` keys are accepted; path traversal, leading slash and backslash are rejected. GET streams private object with attachment/no-store/nosniff. DELETE blocks objects still referenced by active PDF documents or live-chat attachments (409), otherwise deletes orphan and logs it.
- Storage list and delete checks are based on a bounded scan (1000 records/objects); truncated=true must be surfaced in UI so the operator does not mistake a partial inventory for a complete one.

### 52.10 Admin contract audit status and remaining caveats
- The remaining admin route families are now documented at source-contract level: challenge, event, gacha, credits, redemption, PDF, support, live chat, community moderation, submissions, verification history, partner banner and storage.
- Some aggregate endpoints (notably submissions and redemptions) still need a full field-by-field schema extraction and negative-case tests. This section intentionally avoids claiming every response property or every transaction branch has been exhaustively tested.
- Source-level observations needing final review: gacha package DELETE does not visibly guard existing session references; storage inventory is bounded and can be truncated; support-staff routes have a distinct role gate; partner banner accepts HTTP as well as HTTPS.
- No API behavior, database records, provider settings or deployment configuration were changed during this documentation pass.


## 53. Admin dashboard frontend inventory and API wiring

### 53.1 Shared page conventions
- Dashboard routes are App Router client pages under `src/app/dashboard/**/page.tsx`. Most use `useAdmin`, `apiFetch`, local React state and `useEffect`/callback-driven loading; support and live chat use `useSupportStaff`.
- Existing UI pages are separate route components, not one shared dashboard component. The redesign must preserve route URLs, access gates, API request shapes, form validation, refresh behavior, confirmations, and feedback/toast behavior.
- `Link` navigation and the admin dashboard landing page provide the navigation surface; do not infer hidden routes from labels alone.

### 53.2 Admin page-to-API map
| Frontend route | Source file | API dependencies visible in source |
|---|---|---|
| `/dashboard` | `src/app/dashboard/page.tsx` | Dashboard summary loads IB pending, open support and live-chat counters (inspect page for exact endpoints during detailed pass) |
| `/dashboard/challenges` | `dashboard/challenges/page.tsx` | `/api/admin/challenges`, `/api/admin/rewards` |
| `/dashboard/events` | `dashboard/events/page.tsx` | `/api/admin/events` |
| `/dashboard/gacha` | `dashboard/gacha/page.tsx` | `/api/admin/gacha`, `/api/admin/credits` |
| `/dashboard/members` | `dashboard/members/page.tsx` | `/api/admin/members`, `/api/admin/moderators` |
| `/dashboard/notification-settings` | `dashboard/notification-settings/page.tsx` | `/api/admin/notification-settings` |
| `/dashboard/notifications` | `dashboard/notifications/page.tsx` | `/api/admin/notifications`, `/api/admin/notifications/test` |
| `/dashboard/pdf` | `dashboard/pdf/page.tsx` | `/api/admin/pdf/documents`, `/api/admin/pdf/settings` |
| `/dashboard/storage` | `dashboard/storage/page.tsx` | `/api/admin/storage`, `/api/admin/storage/object` |
| `/dashboard/submissions` | `dashboard/submissions/page.tsx` | `/api/admin/submissions`, `/api/admin/pdf/payments/{id}/proof` |
| `/dashboard/support` | `dashboard/support/page.tsx` | `/api/admin/support`, `/api/admin/support/{id}` |
| `/dashboard/chat` | `dashboard/chat/page.tsx` | `/api/admin/chat`, `/api/admin/chat/{id}`, `/api/admin/chat/presence`, member attachment read `/api/chat/{id}/attachments/{fileId}` |
| `/dashboard/community-moderation` | `dashboard/community-moderation/page.tsx` | `/api/admin/community-moderation` |
| `/dashboard/tool-access` | `dashboard/tool-access/page.tsx` | `/api/admin/trading-tools` |
| `/dashboard/ib` | `dashboard/ib/page.tsx` | `/api/admin/ib`, `/api/admin/partners` |
| `/dashboard/promos` | `dashboard/promos/page.tsx` | `/api/admin/promos` |
| `/dashboard/redemptions` | `dashboard/redemptions/page.tsx` | `/api/admin/redemptions`, `/api/admin/gacha`, `/api/admin/rewards` |
| `/dashboard/rewards` | `dashboard/rewards/page.tsx` | `/api/admin/rewards` |
| `/dashboard/partner-banner` | `dashboard/partner-banner/page.tsx` | `/api/admin/partner-banner` |
| `/dashboard/verification-history` | `dashboard/verification-history/page.tsx` | `/api/admin/verification-history` |
| `/dashboard/push-members` | `dashboard/push-members/page.tsx` | `/api/admin/push-members` |

### 53.3 Interaction and state dependencies observed
- Challenge page: draft/active creation, reward selection, date range, participant limit, all/min task completion rule, task editor, status changes and deletion.
- Events page: create/edit form state for title, description, status, dates and internal link; status change and deletion.
- Gacha page: package pool builder, rarity/weight/stock, foil, time window, pity, package status, restock and manual credit grant.
- Members page: member search, level changes and moderator toggles. Preserve separate member and moderator operations.
- Notification settings: loads global category settings and saves them as one settings payload. Preserve all fields because API PUT replaces the whole document.
- Notifications: broadcast composer, category/deep link, optional push, test recipient level, test push and delete actions.
- PDF page: upload, metadata edit, replace file, checkout price/QRIS settings and soft-delete behavior.
- Storage page: search/filter, inventory summary, download and orphan-delete confirmation. Must show server truncated flag.
- Submissions page: review queue, proof preview and approve/reject decision.
- Support page: ticket selection, thread loading, reply and status update.
- Live chat page: inbox refresh every 5 seconds, selected thread refresh every 2.5 seconds, staff presence heartbeat every 15 seconds; attachment fetches use authenticated member chat attachment endpoint; supports reply and conversion to ticket. These polling intervals are current UI behavior and should not be silently changed during visual redesign.
- Community moderation: filter by report status and confirmation before hide/restore/resolve/reopen.
- Trading tool access: loads module registry and level mapping, saves access configuration.
- IB/partners: submission decision, partner create/toggle/delete.
- Promos: create, toggle, delete and copy code.
- Redemptions: campaign builder depends on gacha package and reward data; preserve these dependencies and refresh sequencing.
- Rewards: type-dependent payload editor, image compression/upload path, shared/unique stock operations and delete.
- Partner banner: enabled state, image URL, target URL and alt text.
- Verification history: category/search filtering over loaded audit history.
- Push members: search/query and recipient-list display.

### 53.4 Frontend redesign safety contract
- Treat each page's current API calls and state transitions as the functional contract. Redesign may replace layout and visual components but must not rename API routes, change HTTP methods, omit required request fields, alter enum values, bypass `useAdmin`/`useSupportStaff`, or change confirmation semantics without separate approval.
- Preserve authenticated `apiFetch` use. Direct `fetch` in live-chat attachment retrieval explicitly obtains Firebase ID token and sends Bearer auth; do not convert it to unauthenticated public storage URLs.
- Preserve busy/loading/error/empty states and mutation feedback. Do not leave controls visually active when their handler is gated by loading or role.
- Polling and object URL cleanup in live chat deserve dedicated lifecycle testing before any behavior refactor.
- This inventory is source-derived. It is not a claim that every visual control or responsive state has been exhaustively inspected; detailed component-by-component UI mapping and runtime tests remain pending.


## 54. Trading-tool UI control audit and external verification closure

Scope is restricted to the four trading tools served by the terminal registry: Account Dashboard (`akun`), Terminal Chart (`terminal`), QDOM (`qdom`), and Backtest Lab (`backtest`). The inventory below was extracted from the generated HTML payloads in `src/terminal/pages/*.ts`; it is a source-level control inventory, not a claim that every browser interaction has passed runtime testing.

### 54.1 Control inventory by tool

| Tool payload | Buttons | Inputs | Selects | Textareas | Total native controls |
|---|---:|---:|---:|---:|---:|
| Account Dashboard — `akun.ts` | 137 | 85 | 27 | 1 | 250 |
| QDOM — `qdom.ts` | 132 | 72 | 19 | 0 | 223 |
| Backtest Lab — `backtest.ts` | 81 | 34 | 10 | 0 | 125 |
| Terminal Chart — `terminal.ts` | 26 | 8 | 2 | 1 | 37 |
| **Total** | **376** | **199** | **58** | **2** | **635** |

Counts include dynamically generated controls represented by templates where the source emits them. Third-party controls inside TradingView embeds are not counted as native controls owned by this application.

### 54.2 Account Dashboard control groups

- Account selection and state: automatic account selector, account status, refresh, diagnostics, notification, low-resource/Firestore modes, export and limits.
- EA command controls: EA on/off, sync on/off, lot, SL, TP, BUY and SELL command controls.
- Position/order/history: search and filters, history search, result filtering and pagination/load-more.
- Calendar and analytics: month navigation, range and chart selectors, calibration and Monte Carlo controls.
- Margin/risk guard: mode, balance, lot, base, risk percentage, buffer, max lot, contract size, leverage, price, plan and risk inputs.
- News and signal alerts: title/time/impact/currency, sound/push toggles, minimum score and alert parameters.
- Portfolio and share/report tools: Capital Flow/ROI source, report upload, date/month, pair, pip size, ratio, theme, background image, dim/position, QR link/label, hide/show toggles, manual transaction form, sync/copy/download and calendar controls.
- Manual trade and ROI data: pair, side, lot, entry, SL, TP, exit, USD amount, firm/plan/size/quantity/cost/status/date/note, withdrawal date/amount/note, search and exchange-rate inputs.
- Liquidity/market panels: symbol, order-book/liquidation/range/timeframe selectors, share controls and alert distance/wall/liquidation/sound/price controls.
- Command Intel and reporting: diagnostics, replay selector, refresh, ROI card actions, chart/share controls, certificate controls, and modal close/clear actions.
- Dynamic template controls exist for configurable rows, diagnostics, certificates, and delete/edit actions; their runtime IDs are data-derived rather than fixed literals.

### 54.3 QDOM control groups

- Instrument and preset selection: symbol picker/favorites, Scalp/Intraday/Swing presets, timeframe/mode selectors and layout/focus controls.
- Signal configuration: threshold, lot, offset, stale seconds, hold, max zones, near distance, volume threshold, source, EMA period, swing length and FVG gap.
- Alerts: enable, sound, notification, distance, alert testing and breakout alert.
- Signal weights: impulse, freshness, volume, DOM and flow sliders; FVG mode and Fib/auto options.
- Liquidity Map: toggle, range, confidence threshold, basis, whale visibility, reference/retry and refresh controls.
- Order-flow and analysis panels: liquidity, plan, CVD, absorption, premium/discount, heatmap, news filter, news windows/impact/currency/damping, tape minimum and chart overlay controls.
- Chart and scanner: BUY/SELL setup search, clear pins, live mode, older/latest candle, zoom, help and chart navigation.
- Candle/price reference panel: candle count/source/refresh interval, reference, test and source controls.
- Monte Carlo and level tools: horizon, pair, bias/volatility, risk/RR, zone/session/path/DP options, pip/point settings, custom levels, chart placement, clear, scenario rerun and trade projection controls.
- Help, focus and close controls are present as separate interactions. Some buttons are generated from label maps and do not have fixed literal IDs.

### 54.4 Backtest Lab control groups

- Data source and import: source, file, dataset name, Binance symbol/timeframe/bar count/end date and load.
- Chart controls: indicators, magnet snapping, auto scale, zoom, fullscreen and chart sync.
- Replay: reset, select start candle, play/pause, rewind, step one/ten, step timeframe bar, speed, jump-to-time and resume.
- Cloud session: save, restore, auth panel, email/password, Google login, email-link and email login.
- Quick orders and tickets: quick BUY/SELL, lot decrement/increment, cursor and drawing tools, lot, entry, SL, TP, auto-SL, risk, RR, calculate lot, close all and drawing selection.
- Drawing tools: cursor, trendline, ray, horizontal/vertical line, zone, Fibonacci, measure, long/short RR, undo, clear, reverse and delete drawing.
- Result/history: CSV/PNG export, history expansion and history filter.
- Account and prop-firm rules: balance, contract, leverage, spread, commission, prop toggle, margin percentage/base, buffer, max floating loss, floating-loss buffer, SL grace, block toggle, daily/overall drawdown, drawdown mode/basis, target, consistency preset/custom value, stop toggle and apply settings.

### 54.5 Terminal Chart control groups

- The parent terminal page is primarily a TradingView/market-content iframe workspace. Its own fixed shell controls include the reload button and iframe container; most visible chart controls belong to TradingView's embedded UI and cannot be inventoried as app-owned DOM controls from this wrapper.
- The embedded terminal HTML contains section navigation, market session display, multi-pair and multi-timeframe chart containers, historical gold view, trend log, news/calendar panels and Gemini AI chat/image controls.
- AI interactions include text prompt submission, image attachment handling, busy/disabled states and `/api/gemini` calls.
- The terminal payload contains multiple responsive CSS media-query breakpoints (600, 768, 400, 1099, 767, 599, 900, 480 and 560 pixel families). The wrapper itself does not prove all embedded TradingView layouts are usable at each viewport.

### 54.6 UI audit coverage and remaining runtime evidence

- [x] Enumerated native control counts for all four generated tool payloads.
- [x] Grouped controls by functional area and identified dynamic/template-generated controls.
- [x] Identified the Account Dashboard mobile CSS breakpoint at 650px.
- [x] Identified Terminal Chart embedded responsive breakpoint families.
- [x] Recorded TradingView iframe ownership boundary.
- [ ] Browser exercise of every control, including keyboard, pointer, modal, validation, disabled/loading/error and confirmation states.
- [ ] Viewport verification on representative desktop, tablet and mobile widths; source CSS presence alone is not visual proof.
- [ ] End-to-end verification of controls that mutate MT5 state, Firestore data, local IndexedDB or browser storage.
- [ ] Verify that every dynamically generated row/action is reachable and has correct cleanup behavior.

### 54.7 External configuration cross-check

Source-level configuration references were compared against `.env.example`:

| Dependency | Variables referenced by source | Repository cross-check |
|---|---|---|
| Firebase Web SDK | `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Names present in `.env.example`; actual Vercel values and Firebase project settings are not visible from GitHub source. |
| Firebase Admin SDK | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Names present; source converts escaped `\\n` to newlines. Credential validity, service-account roles and Firestore permissions require Firebase/Vercel evidence. |
| Trading API base | `TERMINAL_API_BASE` | Used by terminal-page route but absent from `.env.example`; route has a hard-coded Funded Journey fallback. Deployment override is unverified. |
| Cloudflare R2 | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | All names present; source constructs S3-compatible endpoint. Bucket existence, CORS, key permissions, lifecycle and deployed secret values require Cloudflare/Vercel evidence. |
| MT5 signal webhook | `MT5_SIGNAL_WEBHOOK_SECRET` | Name present; route requires Bearer secret and returns 503 if unconfigured. Actual EA secret match and live webhook delivery are unverified. |
| Admin/cron support | `ADMIN_EMAILS`, `CRON_SECRET` | Names present in sample env; actual deployment values and scheduled invocation are unverified. Do not add or enable a cron schedule as part of this audit. |

### 54.8 Firebase, Vercel and R2 verification boundary

- Firebase source wiring: [x] Web SDK environment names identified; [x] Admin SDK environment names identified; [x] server-side Firebase Admin initialization and escaped private-key handling inspected.
- Firebase external console: [ ] project identity, Authentication providers/domains, Firestore Rules/indexes, service-account IAM and cross-project access cannot be confirmed from this repository. No Firebase console connector or authenticated console evidence is available in this audit.
- Vercel source/deployment wiring: [x] package scripts and Next configuration inspected; [x] `.env.example` compared against source references; [x] no `.github/workflows` CI workflow was present in the repository tree inspected.
- Vercel project settings: [ ] production/preview environment scopes, actual variable presence/value, build settings, domains, deployment status and function logs require authenticated Vercel project access. GitHub source cannot prove these.
- R2 source wiring: [x] private S3-compatible R2 client and four required variables identified in `src/lib/server/pdf-storage.ts`.
- R2 external permissions: [ ] bucket existence, object access, CORS, credentials, retention and production read/write/delete behavior require Cloudflare account access or sanitized test evidence.

### 54.9 API and live integration test boundary

- [x] Static route/source contracts identified in earlier sections for terminal page/session, webhook, Firebase and external data dependencies.
- [x] Confirmed `package.json` exposes only `dev`, `build`, and `start`; no repository test, lint or typecheck script is declared.
- [x] Confirmed no GitHub Actions workflow file was present in the inspected repository tree.
- [ ] Build/typecheck execution in a project-compatible environment.
- [ ] Authenticated API tests for account fetch, history, commands, webhook, terminal access and Gemini.
- [ ] Live MT5 EA payload test including authorization, account identity, timestamps, positions/orders/history and error/retry behavior.
- [ ] Live Firebase reads/writes and permission-denial tests.
- [ ] R2 upload/read/delete and unauthorized access tests.
- [ ] Browser end-to-end test for all four tools.

**Evidence status:** source inspection is complete for this pass, but external-console and live-runtime checks are not marked complete. They require authenticated access or sanitized evidence from the project owner. No secrets were requested, printed, or changed; no deployment, Firebase, R2, EA, database, or production configuration was modified.


## 42. Account Dashboard — native rebuild from the documented data contract

Implementation status: **initial native React page committed; build/browser/integration verification pending**.

This implementation was designed from the documented contracts in sections 11, 24, 35, 40 and 41. The legacy generated account HTML is not the UI template or runtime used by the new Account Dashboard.

### 42.1 New page and shared shell

- Canonical page: /account-dashboard.
- The existing /t/account-dashboard entry also renders the same native component.
- Catalogue href points to /account-dashboard.
- src/app/layout.tsx remains the sole owner of the global Nav, page shell and Footer. The Account Dashboard component does not render a second header, navbar or footer.
- The new route does not render TerminalFrame or an iframe.
- The Account Dashboard module no longer declares pageKey="akun" or an old internal views entry. Therefore /api/terminal-page/account-dashboard has no legacy HTML page mapping and returns not found. Other module routes are not changed by this decision.
- The global navigation still contains the same seven top-level links; only the active-state matcher includes /account-dashboard.

### 42.2 Authentication and access

- The new server page calls requireTradingToolAccess("account-dashboard").
- The access guard verifies gb_session with Firebase Admin, reads siteSettings/tradingTools.minLevels, preserves the super-admin branch and gb_viewas simulation, and checks the ordinary user's effective level from users/{uid}.
- The browser data component uses the existing Firebase app and existing AuthProvider user. Firebase configuration, login provider, session creation endpoint and logout behavior are not changed.
- Firestore reads remain subject to the existing Firebase Authentication state and Firestore Security Rules. Those rules are not modified here.

### 42.3 Data actually read by the first overview

| UI area | Source | Read contract in the new adapter |
|---|---|---|
| Automatic account identity | accounts | Realtime collection listener in realtime mode; getDocs poll every 120s in eco or 300s in ultra |
| Active account snapshot | accounts/{accountId} | Document listener in realtime mode; getDoc poll every 30s in eco or 90s in ultra |
| Open positions and pending-order counts | accounts/{accountId} fields positions, pendingOrders | Read from active account snapshot; no separate query |
| Closed-trade performance | accounts/{accountId}/history | Realtime: closeTime desc limit 4000; polling: initial closeTime desc limit 4000, then incremental read from newest closeTime, up to 500 new/overlapping rows per poll; in-memory cap 5000 |
| Equity chart | accounts/{accountId}/equityCurve | Realtime: ts asc limitToLast 1000; polling: initial ts asc limitToLast 1000, then incremental read from newest ts, up to 500 new/overlapping rows; cap 1000 |
| Recent EA command status | accounts/{accountId}/commands | createdAt desc limit 15; realtime listener or refresh on slow-data polling interval |

The first overview intentionally does not subscribe to signals, dailyPnl, newsEvents or marketBars, because the current page does not display those collections. Those sources remain documented for their relevant future tools and detail modules; they are not read unnecessarily by this overview.

### 42.4 Account choice and read modes

- Read mode comes from the documented fx_eco preference: eco, ultra or realtime; default for a new browser is eco.
- Automatic selection: account considered live within 20 seconds + mode polling interval; live accounts rank first, then the most recently updated account, then account ID lexical order for deterministic tie-breaking.
- Selected account ID is stored in faridfx_last_account.
- A selected-account change tears down the previous account listeners/pollers before creating the next ones.
- Polling timers skip reads while the document is hidden. Returning to the foreground triggers an immediate refresh.
- Realtime subscriptions, timers and visibilitychange handlers are removed in effect cleanup.
- New versioned, isolated browser caches are used for the initial history/equity display: gb_ad_v1_history_{accountId} and gb_ad_v1_curve_{accountId}. Existing legacy fx_c_* cache keys are left untouched and are not rewritten by this new component.

### 42.5 Displayed fields and calculations

- Identity: login, accountLabel, company, server, currency, leverage, eaVersion.
- Main financial values: balance, equity, floatingProfit, margin, marginFree, marginLevel.
- Balance fallback follows the documented order: equity - floatingProfit, then latest equity-curve balance.
- History metrics are derived only from loaded normalized netProfit records: net P/L, win/loss count, win rate, gross win/loss, profit factor, average win/loss, duration and volume. If no history rows are loaded, the component falls back to account.stats when present and labels the source.
- Risk summary displays the documented dailyLossLimitPct, overallLossLimitPct, riskPerPositionPct and marginLevel fields.
- Connection label uses the documented receivedAt presentation thresholds: LIVE ≤20 seconds, STALE ≤60 seconds, otherwise OFFLINE.
- Snapshot identity displays the documented login|server|company|currency|leverage|eaVersion fingerprint fields. The full source-pinning / multi-writer guard is not yet considered complete.

### 42.6 Explicit gaps before acceptance

- Exact nested EA schemas for positions and pendingOrders remain a documented gap. The first dashboard displays only the verified array counts; row-level position/order details are intentionally withheld until each field is checked against the producer contract.
- Equity-curve median-window/outlier cleanup from the documented legacy calculation has not yet been reimplemented or cross-checked. The current chart must therefore be treated as an initial presentation of loaded points, not a verified cleaned curve.
- Full snapshot source-pinning / duplicate-writer guard is not yet reimplemented.
- Independent webhook health probe and full diagnostic reason mapping are not yet included; the current connection status is the receivedAt freshness classification only.
- No live Firestore, MT5, webhook, Firebase Rules, Vercel environment, browser, mobile or build verification is claimed. Those checks remain in the agreed final QA stage.

### 42.7 Change boundary

- New files: src/components/AccountDashboard.tsx, src/components/AccountDashboard.module.css, src/lib/server/trading-tool-access.ts, src/app/account-dashboard/page.tsx.
- Updated: src/app/t/[name]/page.tsx, src/terminal/meta.ts, src/components/Nav.tsx.
- Not modified: src/terminal/pages/akun.ts, backup files, src/app/layout.tsx, src/lib/auth/AuthProvider.tsx, src/lib/firebase/client.ts, MT5 webhook routes, command service, Firestore writers, database documents, Firebase rules and existing login/session endpoints.

## 42. External MT5 OHLC producer — Market Analysis dependency

The OHLC writer is outside this repository. Source audit located:
- EA artifact in the user's Library: `FaridFX_FiboManager_EA_MaxFL_v4.16.mq5`.
- Webhook source in the separate repository `farid-store/funded-journey`, file `api/webhook.js`.
- Flow: MT5 EA `BuildChartBarsJson()` → POST `chartBars` to `/api/webhook` → webhook validation/filter/dedup → Firestore `accounts/{login}/marketBars` → this repository's `/api/market-analysis/bars` reader.

EA observations:
- `BuildChartBarsJson()` calls `CopyRates(_Symbol, InpShareChartTF, 1, wanted, rates)`; position 1 intentionally excludes the currently forming candle. The default `InpShareChartTF` is M5.
- It sends the initial requested history and then only bars newer than `g_lastChartBarSentTime`. It also appends per-trade context candles, which can include other symbols.
- EA advances its last-sent timestamp only after parsing the webhook's `marketBarsWritten` acknowledgement; an acknowledgement lower than `g_pendingChartBarsCount` produces an OHLC ACK error and retry.

Webhook observations:
- `api/webhook.js` defines `MARKET_BARS_MODE` from ENV, defaulting to `trade_only` when no override is supplied.
- In `trade_only`, accepted bars are restricted to windows around active positions and recently closed trades. Bars outside those windows are not written to `accounts/{login}/marketBars`.
- Writes use deterministic document IDs derived from symbol, timeframe and bar timestamp, then read existing docs and merge-write changed OHLC values. The handler tracks `lastMarketBarTs` per symbol/timeframe.
- Therefore this collection is not guaranteed to be a continuous market-history feed. The deployed ENV may override the default; source inspection cannot establish its current value.
- A saved EA journal from 17 Dec 2026 records repeated HTTP 200 responses where `marketBarsWritten` was 1–2 while dozens of chart candles were pending, followed by EA OHLC ACK ERROR/retry. This supports a filtering/acknowledgement mismatch, but does not prove the current deployment state.

Market Analysis implications:
- The current reader is correctly tied to the shared Admin MT5 account, but the usable history/MTF sample is bounded by what the external writer actually persists.
- Do not infer complete M5–D1 history or enable automated BOS/CHoCH/liquidity alerts from sparse trade-context bars.
- Any future event dispatch must originate from a newly closed bar that has passed webhook validation and persistence, and must be idempotent by account + symbol + timeframe + bar timestamp + alert type. Use the existing notification inbox/FCM pipeline; do not add cron or client polling.
- Before wiring dispatch, verify deployed `MARKET_BARS_MODE`, EA's active chart timeframe, actual symbols/timeframes persisted, and the webhook ACK behavior. The external EA/webhook repo has not been modified in this audit.

Verification status: source traced; deployment ENV, live Firestore coverage, MT5 delivery and push delivery remain unverified.
