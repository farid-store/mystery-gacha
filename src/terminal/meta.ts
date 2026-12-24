import type { LevelKey } from "@/lib/brand";
import type { IconName } from "@/components/Icon";

export type TerminalModule = {
  key: string;
  title: string;
  iconName: IconName;
  desc: string;
  minLevel: LevelKey;
  ready: boolean;
  href?: string;
  pageKey?: string;
  views?: string[];
};

/**
 * Logical Trading Tools registry.
 *
 * Each entry is a user-facing tool. Multiple related views may share the
 * existing authenticated "akun" runtime; this avoids duplicating the legacy
 * Firebase integration and keeps the existing data contract intact.
 */
export const MODULES: TerminalModule[] = [
  {
    key: "account-dashboard",
    title: "Account Dashboard",
    iconName: "candles",
    desc: "Ringkasan kondisi akun, performa utama, dan status koneksi MT5.",
    minLevel: "verified",
    ready: true,
    href: "/account-dashboard",
  },
  {
    key: "market-analysis",
    title: "Market Analysis",
    iconName: "trending-up",
    desc: "Trend multi-timeframe, liquidity, market structure, Fibonacci, key levels, dan synthetic liquidity analysis.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "trade-management",
    title: "Trade Management",
    iconName: "layers",
    desc: "Open positions, pending orders, trade history, serta kontrol EA khusus pemilik.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["control", "positions", "orders", "history"],
  },
  {
    key: "performance",
    title: "Performance",
    iconName: "bar-chart",
    desc: "Analytics, performance calendar, portfolio snapshot, dan Edge Lab.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["analytics", "calendar", "portfolio", "edge"],
  },
  {
    key: "risk-compliance",
    title: "Risk & Compliance",
    iconName: "shield-check",
    desc: "Risk monitor, margin guard, compliance auditor, dan challenge tracker.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["risk", "compliance", "challenge"],
  },
  {
    key: "signal-center",
    title: "Signal Center",
    iconName: "target",
    desc: "Signal confluence, alert, dan riwayat sinyal dari sumber data yang tersedia.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["sig"],
  },
  {
    key: "trading-journal",
    title: "Trading Journal",
    iconName: "book",
    desc: "Catatan trading dan evaluasi transaksi dengan penyimpanan akun.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["journal"],
  },
  {
    key: "account-manager",
    title: "Account Manager",
    iconName: "users",
    desc: "Informasi akun MT5 yang terhubung dan status akun yang dipilih sistem.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["accounts"],
  },
  {
    key: "command-intelligence",
    title: "Command Intelligence",
    iconName: "atom",
    desc: "Data integrity, survival metrics, konfluensi, dan command intelligence.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["intel"],
  },
  {
    key: "share-center",
    title: "Share Center",
    iconName: "share",
    desc: "Trade recap, kalender hasil, share card, dan sertifikat.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["share"],
  },
  {
    key: "news",
    title: "News",
    iconName: "bell",
    desc: "Kalender ekonomi, event, dan market context.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["news"],
  },
  {
    key: "terminal-chart",
    title: "Terminal Chart",
    iconName: "monitor",
    desc: "Multi-timeframe, multi-pair, macro radar, heatmap, news, dan chart workspace.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "backtest-lab",
    title: "Backtest Lab",
    iconName: "flask",
    desc: "Historical replay, multi-position, pending orders, drawing tools, risk guard, dan report.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "quantum-dom",
    title: "Quantum DOM",
    iconName: "atom",
    desc: "Order-flow, liquidity depth, market replay, dan analisis DOM.",
    minLevel: "vip",
    ready: true,
    pageKey: "qdom",
  },
  {
    key: "payout-wallet",
    title: "Payout Wallet",
    iconName: "wallet",
    desc: "Live tracking saldo dan transaksi masuk wallet payout dari blockchain publik.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    views: ["wallet"],
  },
];

export function getModuleHref(mod: Pick<TerminalModule, "key" | "href">): string {
  return mod.href ?? `/t/${mod.key}`;
}
