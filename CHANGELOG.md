# Changelog

## 2026-12-18 — Documentation consolidation

- Added [docs/UPGRADE-REGISTER.md](./docs/UPGRADE-REGISTER.md), a consolidated record of the major platform upgrades tracked in Git.
- The register groups the work across homepage/navigation, member dashboard, partner promotions, PDF learning modules, Community Hub, support/moderator tools, push notifications, trading tools/access control, trade history/replay, cloud storage, and PWA compatibility.
- Documentation distinguishes implemented code changes from production QA/deployment status; a commit alone is not proof of successful end-to-end production verification.

## 2026-12-18 — Community navigation and responsive UI

- Added a centered Home control to Community mobile navigation, returning to the homepage at `/`.
- Standardized Community mobile navigation to Feed, Search, Home, Connections, and Profile, reusing the global navigation and removing the duplicate Community bar.
- Restyled Community desktop navigation to align with the site header and global visual language.
- Improved partner card proportions, logo sizing, title wrapping, compact category badges, and consistent CTA placement.
- Aligned the verification lock, explanatory label, and access-level badge in one row.
- Positioned promo codes consistently above the “Buka akun” action.
- Tightened account page spacing and made account panels more responsive on mobile.
- Reduced mobile footer height while retaining footer navigation and the risk disclaimer.

## 2026-12-18 — Trading tool access controls

- Added **Dashboard Admin → Akses Alat Trading** at `/dashboard/tool-access`.
- Admin can set the minimum access level independently for each registered trading tool: Member, Verified, or VIP.
- Settings are stored in Firestore at `siteSettings/tradingTools` and validated against the registered tool list.
- The trading tools hub displays lock states and required levels using saved settings.
- Server route `/t/[name]` rechecks the saved minimum level before returning terminal HTML; changing or bypassing the client UI does not grant access.
- Admin preview mode (“Lihat sebagai”) uses the configured access thresholds; full admin access remains unchanged.
- Golden Zone Confluence/VIP Indicator uses the same per-tool minimum-level setting, checks access server-side, and honors admin preview mode.

## Documentation notes

- The upgrade register summarizes major changes across the repository's recorded history; it groups related commits rather than listing every implementation/fix commit individually.
- Deployment/build success and complete production QA are not implied unless separately verified.
