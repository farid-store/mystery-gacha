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
