# Trading Tools ZIP Integration

Branch: `feature/integrate-trading-tools-zip`

## Integration decision

The archive `trading-tools.zip` contains a menu page, 15 generated HTML tool pages, one small CSS file, one small JavaScript file, and a Python page generator. The generator itself states that the 15 pages are produced from a shared `index.html` source. That source and the referenced `css/*.css` / `js/*.js` dependency tree are not included in the archive.

The generated pages also reference dozens of missing local assets. Importing the HTML pages as-is would therefore produce incomplete workspaces and duplicate the existing monolithic runtime. The archive is used as a feature inventory and source for the missing Payout Wallet view markup; the live Golden Break runtimes remain authoritative.

## Golden Break module mapping

| ZIP capability | Golden Break module | Runtime |
|---|---|---|
| Trend Multi-TF | Market Analysis | Existing `MarketAnalysisWorkspace` |
| Liquidity Heatmap | Market Analysis | Existing `MarketAnalysisWorkspace` |
| Key Levels | Market Analysis | Existing `MarketAnalysisWorkspace` |
| Quantum DOM | Quantum DOM | Existing `qdom` runtime |
| Sinyal | Signal Center | `akun` view `sig` |
| Terminal | Terminal Chart | Existing `TerminalChartWorkspace` |
| Backtest Lab | Backtest Lab | Existing `BacktestLabWorkspace` |
| Edge Lab | Performance | `akun` view `edge` |
| Journal | Trading Journal | `akun` view `journal` |
| Challenge | Risk & Compliance | `akun` view `challenge` |
| Risk & Margin Guard | Risk & Compliance | `akun` view `risk` |
| Compliance Auditor | Risk & Compliance | `akun` view `compliance` |
| Share & Sertifikat | Share Center | `akun` view `share` |
| Command Intel | Command Intelligence | `akun` view `intel` |
| Payout Wallet | Payout Wallet | `akun` view `wallet` |

The 15 user-facing modules also include Account Dashboard, Trade Management, Account Manager, and News as standalone menu entries. Related legacy views are grouped into a single logical module where that is the established product boundary.

## Changes made on this branch

- Expanded `src/terminal/meta.ts` from four entries to 15 logical modules. This automatically feeds the existing Terminal hub, public tool list, member access response, and admin tool-access configuration.
- Reused the existing server-side route and access gates: Firebase session cookie, member level, admin/view-as checks, and per-tool settings in `siteSettings/tradingTools`.
- Reused existing specialized React workspaces for Market Analysis, Terminal Chart, and Backtest Lab rather than replacing their calculations with the ZIP's generated pages.
- Reused the existing `akun` runtime for its independent views. A new Payout Wallet tab, view, and admin modal are stored in HTML templates and materialized only for the `payout-wallet` route. This prevents its wallet listener from starting on unrelated tools.
- Kept the Payout Wallet's existing Firestore `payoutWallets/config` listener and existing PIN-protected `/api/commands` integration. No new private key, wallet secret, Firestore collection, or schema migration was introduced.

## Access defaults

- Member: Market Analysis, Terminal Chart, Backtest Lab.
- Verified: Account Dashboard and the account-oriented modules (Trade Management, Performance, Risk & Compliance, Signal Center, Trading Journal, Account Manager, Command Intelligence, Share Center, News, Payout Wallet).
- VIP: Quantum DOM.

These are registry defaults only. The existing administrator override in `siteSettings/tradingTools` remains authoritative, and the server continues to verify access independently of client-side navigation.

## Data and safety boundary

- No database collections or historical records are deleted or migrated.
- No MT5 webhook or source-account selection logic is changed.
- No `funded-journey` repository or service code is modified. Existing configured API calls are left intact.
- Existing Backtest Lab cloud session API and Market Analysis data routes remain the data sources for their current React workspaces.
- The ZIP's unsupported/missing asset tree is not copied into production.

## Validation record

- ZIP safety inspection and extraction passed in GitHub Actions.
- `npx tsc --noEmit` passed after correcting the pre-existing Backtest Lab text annotation callback to use the existing `drawLabel` state. Drawing behavior and data model were otherwise left unchanged.
- `npm run build` reached Next.js compilation but failed inside `next/font/google` while loading `JetBrains_Mono` from `src/app/layout.tsx` (`TypeError: Cannot read properties of null (reading '1')`). This layout file is unchanged from `main`; the log does not establish whether the Google Fonts response or the runner environment caused the failure. Production build is therefore not marked as passed.
- `npm install` reported 14 dependency audit findings (9 moderate, 5 high). No automatic dependency upgrades or audit fixes were applied.

An authenticated browser test and desktop/mobile regression pass are still required before merging. In particular, verify each of the 15 module routes, the admin/view-as restriction on Trading Control, Payout Wallet read/write permissions, and the existing MT5 data paths. Source commits alone are not proof of deployment or runtime success.
