# Trading Tools — BEFORE / AFTER Redesign Register

Status: **BEFORE inventory recorded; initial native Account Dashboard rebuild committed; QA pending**
Repository: `farid-store/mystery-gacha`
Branch reviewed: `main`

## 1. Scope and safety boundary

This register covers the four existing HTML workspace sources only:

- `src/terminal/pages/akun.ts`
- `src/terminal/pages/terminal.ts`
- `src/terminal/pages/qdom.ts`
- `src/terminal/pages/backtest.ts`

The main **Alat Trading** catalogue and its routing/access shell are not to be removed. The redesign must preserve authentication, membership gating, Firebase/Firestore contracts, MT5 webhook/commands, external market feeds, calculations, storage keys, and existing API payloads unless a separate change is explicitly approved.

`golden-zone-vip` is a separate `/vip-indicator` route and is not one of these four embedded HTML files. It is recorded as an out-of-scope catalogue item, not part of the four-file reset.

## 2. BEFORE — current catalogue tree

The current module registry in `src/terminal/meta.ts` exposes:

```text
ALAT TRADING (catalogue / main entry — KEEP)
|
+-- Terminal Chart ----------------------> terminal.ts
+-- Backtest Lab ------------------------> backtest.ts
+-- Account Dashboard -------------------> akun.ts [overview]
+-- Market Analysis ---------------------> akun.ts [mtf, liq, kl]
+-- Trade Management --------------------> akun.ts [control, positions, orders, history]
+-- Performance -------------------------> akun.ts [analytics, calendar, portfolio, edge]
+-- Risk & Compliance -------------------> akun.ts [risk, compliance, challenge]
+-- Signal Center -----------------------> akun.ts [sig]
+-- Trading Journal ---------------------> akun.ts [journal]
+-- Account Manager ---------------------> akun.ts [accounts]
+-- Command Intelligence ----------------> akun.ts [intel]
+-- Share Center ------------------------> akun.ts [share]
+-- News --------------------------------> akun.ts [overview, news]
+-- Quantum DOM -------------------------> qdom.ts
+-- Golden Zone Confluence (VIP) --------> /vip-indicator (separate route)
```

The four file-backed workspaces are **not** equivalent to four independent top-level menu items. Account Dashboard, Market Analysis, Trade Management, Performance, Risk & Compliance, Signal Center, Trading Journal, Account Manager, Command Intelligence, Share Center, and News are catalogue aliases/views that share one `akun.ts` runtime.

## 3. BEFORE — Account Dashboard / shared account runtime

Source: `akun.ts`

### 3.1 Existing view IDs

| View ID | Current menu / functional area | Existing contents and responsibilities |
|---|---|---|
| `overview` | Account Dashboard / News landing | Account summary, balance/equity and connection/EA status; shared overview and news entry surface. |
| `control` | Trade Management | EA/control commands and owner-restricted control surface. |
| `positions` | Trade Management | Open positions, position details and position actions. |
| `orders` | Trade Management | Pending orders and order management. |
| `history` | Trade Management | Closed trade history and trade details. |
| `analytics` | Performance | Performance statistics and analytics. |
| `calendar` | Performance | Daily PnL calendar and date-based performance view. |
| `portfolio` | Performance | Portfolio/equity and capital-performance presentation. |
| `risk` | Risk & Compliance | Account risk, exposure and drawdown monitoring. |
| `news` | News | Economic/news event data, user-added events and alerts. |
| `accounts` | Account Manager | Connected MT5 accounts and account selection/details. |
| `mtf` | Market Analysis | Multi-timeframe market/trend analysis. |
| `sig` | Signal Center | Signal radar, signal state and signal-related analysis. |
| `edge` | Performance | Edge Lab and win/loss-derived performance measures. |
| `journal` | Trading Journal | Journal records, notes and review workflow. |
| `challenge` | Risk & Compliance | Challenge/prop-firm target and survival analysis. |
| `compliance` | Risk & Compliance | Compliance checks and rule monitoring. |
| `share` | Share Center | Recap/share-card generation and sharing. |
| `kl` | Market Analysis | Key Levels view. |
| `liq` | Market Analysis | Liquidity Heatmap view. |
| `intel` | Command Intelligence | Command Intel, reporting and additional intelligence panels. |

### 3.2 Shared data and supporting functions

The shared runtime reads account and related Firestore data, including account snapshots, history, equity curve, signals, daily PnL, news events, market bars, commands, journal, and payout wallet configuration. Account selection/state is shared across the aliases; these aliases must not be treated as isolated data modules.

Other documented capabilities include EA command/acknowledgement handling, risk and margin calculations, analytics, challenge simulation, compliance checks, journal persistence, capital-flow/ROI data, wallet lookups, share-card generation, market context and signal reporting.

Detailed field names, query limits, storage keys, formulas, external providers, permissions, and API contracts remain in `TRADING-TOOLS-TECHNICAL-BLUEPRINT.md`. This file is the navigation/BEFORE register, not a replacement for that technical contract.

## 4. BEFORE — Terminal Chart

Source: `terminal.ts`

This is one standalone workspace, not a collection of separately routed submenu pages. Its existing visible functional areas include:

- Market overview and ticker/market summary.
- Multi-timeframe chart workspace (six XAUUSD TradingView chart intervals, M1 through H4).
- Multi-pair chart workspace (six chart slots; existing defaults include BTCUSDT).
- Macro dashboard.
- News and economic calendar.
- Market heatmaps.
- Historical Gold Chart (existing static monthly history, 2015–2025).
- Trend Log.
- Market session clock.
- Gemini AI assistant, including text/image analysis and chart-capture bridge.

The chart embeds and AI bridge have their own runtime boundaries. Existing chart providers, inner iframe behavior, AI endpoint/bridge, and persistence behavior must be preserved unless explicitly redesigned and separately verified.

## 5. BEFORE — Quantum DOM (QDOM)

Source: `qdom.ts`

This is one standalone workspace. Existing functional areas documented from source include:

- Symbol/market selection and trading presets.
- Signal configuration, alert configuration and scoring weights.
- Liquidity Map and estimated liquidity/positioning views.
- Order Flow, tape/wave and buyer/seller pressure.
- Chart, market scanner and candle-source selection.
- Supply/Demand and structural market analysis.
- FVG/iFVG, liquidity sweep, MSS/CHoCH, OTE and trading-level analysis.
- Signal Center states, candidate/ready/watch/approach/wait logic and risk blocks.
- Monte Carlo simulation and probability/planner outputs.
- Help, focus and supporting controls.

QDOM consumes Binance Spot/Futures REST and WebSocket sources with fallback behavior. Its calculations, feed cadence, symbol mappings, scoring, simulation assumptions, and local settings are recorded in the technical blueprint and must not be changed as an incidental UI reset.

## 6. BEFORE — Backtest Lab

Source: `backtest.ts`

This is one standalone workspace. Existing functional areas documented from source include:

- Market data source, Binance loading and CSV/multiple-file import.
- Timeframe and chart controls.
- Historical replay controls: play/pause, rewind, step, speed and jump.
- Simulated market and pending orders, quick orders and trade tickets.
- Position/order management, SL/TP, risk sizing and RR presets.
- Drawing tools, drawing selection, undo/clear and chart interaction.
- Account/prop-firm settings, margin and drawdown rules.
- Trade history, results, statistics and equity display.
- Session reset and recovery.
- Cloud authentication, snapshot save and restore.
- CSV and PNG export.

Backtest uses historical OHLC simulation rather than tick-by-tick execution. Existing simulation rules, storage, cloud snapshot format, import/export and prop-firm calculations must be preserved.

## 7. Backup plan — before any deletion

The intended backup location is:

```text
src/terminal/backup/trading-tools-before-redesign/
|-- akun.ts
|-- terminal.ts
|-- qdom.ts
\-- backtest.ts
```

Backup requirements:

1. Copy the four source files byte-for-byte from the exact reviewed `main` revision.
2. Record each original Git blob SHA and source path in a backup manifest.
3. Verify that all four backup files exist and match their original SHA/content.
4. Do not move or delete the originals until the backup verification succeeds.
5. Keep the technical blueprint and this BEFORE/AFTER register outside the reset area.

No backup or deletion is claimed by this document. These actions are pending until separately executed and verified.

## 8. AFTER — target state following the approved reset

```text
ALAT TRADING (catalogue / main entry — KEEP)
|
\-- New submenu structure — to be designed and approved from zero
```

The AFTER tree is intentionally not populated yet. New submenu names, grouping, order, page composition and feature placement will be decided before implementation. Do not infer or auto-create a replacement menu from the old structure.

The reset must be limited to the four workspace UI sources and their old submenu presentation. Shared shell, routing, access control, data/API layers, and unrelated product areas are not deletion targets.

## 9. AFTER — change ledger template

For every new or rebuilt submenu, record:

| Field | Required record |
|---|---|
| New submenu name | Final approved label |
| New parent/group | Where it appears in Alat Trading |
| Source file/component | New implementation location |
| Rebuilt from old | Old view/panel IDs that it replaces |
| Retained behavior | Existing data reads, calculations, actions and exports preserved |
| Updated behavior | UI/UX or interaction intentionally improved |
| New behavior | Truly new feature, separately identified |
| Data/API dependencies | Exact existing paths/endpoints and payloads reused |
| Persistence | Existing storage keys or approved migration |
| Access | Existing membership/admin/owner rules |
| Acceptance status | Source-reviewed / browser-tested / integration-tested |

## 10. Progress checklist

- [x] Confirm four source files and their roles.
- [x] Record current top-level catalogue mapping from `meta.ts`.
- [x] Record all 21 shared Account runtime view IDs and their current functional areas.
- [x] Record the documented functional areas of Terminal Chart.
- [x] Record the documented functional areas of QDOM.
- [x] Record the documented functional areas of Backtest Lab.
- [x] Define the exact backup destination and verification requirements.
- [x] Define the AFTER reset boundary: keep Alat Trading main entry; replace old submenu presentation.
- [x] Create and verify byte-identical backups of all four files.
- [x] Perform the approved submenu reset (clear the module registry; preserve the Alat Trading hub).
- [ ] Design and approve the new submenu tree.
- [ ] Implement and document the AFTER structure.

**Current state:** BEFORE inventory is recorded; all four source files are backed up byte-identically; the old submenu registry has been cleared. The four original runtime source files remain in place and are not deleted. The Alat Trading hub, routing/access shell, and separate PDF Learning Module link remain intact. New submenu design and implementation are pending.


## 11. AFTER — Account Dashboard native rebuild (initial implementation)

The first replacement is now a native React page, not a reskinned legacy workspace.

| Item | Implemented state |
|---|---|
| Canonical route | /account-dashboard |
| Catalogue destination | src/terminal/meta.ts href points to /account-dashboard |
| Native UI | src/components/AccountDashboard.tsx + CSS module |
| Server access | requireTradingToolAccess("account-dashboard") |
| Global shell | Reuses the single Nav and Footer from src/app/layout.tsx |
| Old iframe | Not used for Account Dashboard |
| Legacy HTML mapping | Removed from this module's metadata (pageKey / old views removed); old HTML endpoint for this module no longer resolves |
| Data sources used in overview | accounts, active account document, history, equityCurve, commands |
| Account selection | Automatic live-first / newest / account-ID deterministic selection |
| Read modes | Existing fx_eco modes: eco, ultra, realtime |
| Listener/poller lifecycle | Account switch cleanup; hidden-tab pause; foreground refresh; effect cleanup |
| Login and MT5 service | Existing providers, session route, webhook and command service not modified |
| Runtime test | Pending |
| Build/typecheck | Pending |

The component is an initial implementation, not an accepted final release. Nested positions/orders schema, curve outlier cleanup, source-pinning guard and independent webhook diagnostics remain explicit gaps in the technical blueprint. The akun.ts source and its backups were not edited or used as the UI template.

### 11.1 Initial implementation commits

- Native component: 2217d8040657784bb78852851c5d3db77d57e99b
- Responsive styling: 6bfa0a9095cbbca6683cda062a56b42d8f537903
- Server access guard: 716a2943ad8abc4410ea0d9fb595e6681810b7b9
- Canonical route: 027c830cb788e4507630d6d35ad22cc716d50a70
- Native route integration: 0db47436641573936040443affb728f7676057e7
- Overview read reduction: d60be1dd3a422c5e9f401c33684a03cfa60cfc1c
- Catalogue detachment from legacy HTML: 97838e170bfa3bbab51f87b6dfe01ea22fe1a7e5
- Navigation active-state alignment: 4b64b4839ada50169e579639cd427d3c89585a08
- Verified exposure-count-only presentation and safe nested-field deferral: 84a402ad8bca8d1a909086bd67c330397b92ebc2
- Incremental read bounds and exposure-summary styling: cc9e6864ffd8c3e0fb579415d72254d8ca55f28d / efe1757fed77c76ef5203cff4a55d83ad6f03f3e
- Cache-first refresh ordering: aaec80eeb8a41d6174963365c4440e4382bdbf80
- Missing-currency handling: 477f8198c445a1941c6ca16dfd94c78d9cd5f027
