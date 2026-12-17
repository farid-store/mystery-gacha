# Changelog

## 2026-12-18 — Community navigation and responsive UI

- Added a circular center Home control to Community mobile navigation. It returns users to the original homepage at `/`, restoring the standard site navigation.
- Standardized Community mobile navigation to Feed, Search, Home, Connections, and Profile.
- Improved partner card proportions with consistent logo sizing, contained logo rendering, equal-height cards, and full-width actions.
- Tightened account page spacing and stacked account panels on mobile.
- Reduced mobile footer padding and reorganized footer content into a compact two-column layout while retaining navigation and the risk disclaimer.

### Not included in this change

- Per-tool access-level administration (Member / Verified / VIP). This requires persistent per-module settings, an admin editor, and server-side enforcement in every module route. Existing access defaults and server checks are unchanged.
- Dedicated terminal-workspace navbar styling. Requires inspection and coordinated changes in the embedded terminal HTML/runtime.

## 2026-12-18 — Completion pass: navigation, access enforcement, and responsive UI

- Community now reuses the same global mobile tab bar as the homepage, including the centered Home control; the duplicate mobile Community bar is removed.
- Community desktop section navigation is restyled to follow the site header typography, spacing, borders, and active-state treatment.
- Account panels, verification form, request history, notifications, and member activity receive a consistent responsive hierarchy.
- Partner cards use consistent logo dimensions, flexible copy regions, and aligned actions.
- Mobile footer is reduced in height; brand and footer links share a row while the risk notice remains available below.
- Trading Tools workspace navigation receives a restrained graphite/gold treatment without editing the generated terminal HTML or changing its runtime logic.
- Golden Zone Confluence now reads its minimum level from the same per-tool Firestore setting as other tools. Its API checks access server-side and honors the admin “Lihat sebagai” cookie.
- Existing `home` icon remains in use; no `house` icon alias is introduced.

## 2026-12-18 — Trading tool access controls

- Added **Dashboard Admin → Akses Alat Trading** at `/dashboard/tool-access`.
- Admin can set the minimum access level independently for each available trading tool: Member, Verified, or VIP.
- Settings are stored in Firestore at `siteSettings/tradingTools` and validated against the registered tool list.
- The trading tools hub now displays locks and required levels using the saved settings.
- Server route `/t/[name]` rechecks the saved minimum level before returning the terminal HTML; changing or bypassing the client UI does not grant access.
- Admin preview mode (Lihat sebagai) uses the same configured access thresholds; full admin access remains unchanged.
- Community navigation currently uses the supported `home` icon name (not the invalid `house` alias reported by the older deployment log).
