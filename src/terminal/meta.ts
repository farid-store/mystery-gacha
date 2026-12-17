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

const accountTools: TerminalModule[] = [
  { key: "account-dashboard", title: "Account Dashboard", iconName: "grid", desc: "Ringkasan akun, equity, balance, status sinkronisasi EA, dan kalender ekonomi ringkas.", minLevel: "verified", ready: true, pageKey: "akun", views: ["overview"] },
  { key: "market-analysis", title: "Market Analysis", iconName: "candles", desc: "Trend multi-timeframe, liquidity heatmap, key levels, berita, dan kalender ekonomi realtime.", minLevel: "verified", ready: true, pageKey: "akun", views: ["mtf", "liq", "kl", "news"] },
  { key: "trade-management", title: "Trade Management", iconName: "trending-up", desc: "Pantau posisi berjalan, pending orders, dan riwayat transaksi dalam satu alat.", minLevel: "verified", ready: true, pageKey: "akun", views: ["positions", "orders", "history"] },
  { key: "performance", title: "Performance", iconName: "bar-chart", desc: "Analitik performa, kalender PnL, portfolio, dan Edge Lab.", minLevel: "verified", ready: true, pageKey: "akun", views: ["analytics", "calendar", "portfolio", "edge"] },
  { key: "risk-compliance", title: "Risk & Compliance", iconName: "shield-check", desc: "Risk monitor, compliance auditor, dan challenge tracker.", minLevel: "verified", ready: true, pageKey: "akun", views: ["risk", "compliance", "challenge"] },
  { key: "signal-center", title: "Signal Center", iconName: "target", desc: "Radar sinyal, key levels, akurasi, kalibrasi, dan signal log.", minLevel: "verified", ready: true, pageKey: "akun", views: ["sig"] },
  { key: "trading-journal", title: "Trading Journal", iconName: "book", desc: "Catatan dan evaluasi perjalanan trading.", minLevel: "verified", ready: true, pageKey: "akun", views: ["journal"] },
  { key: "account-manager", title: "Account Manager", iconName: "users", desc: "Kelola akun trading dan detail koneksi akun.", minLevel: "verified", ready: true, pageKey: "akun", views: ["accounts"] },
  { key: "command-intel", title: "Command Intelligence", iconName: "sparkles", desc: "Intel performa, market replay, prop firm survival, capital flow, dan insight.", minLevel: "verified", ready: true, pageKey: "akun", views: ["intel"] },
  { key: "share-center", title: "Share Center", iconName: "share", desc: "Buat dan bagikan recap kalender PnL.", minLevel: "verified", ready: true, pageKey: "akun", views: ["share"] },
  { key: "economic-news", title: "News", iconName: "calendar", desc: "Kalender ekonomi realtime dari sinkronisasi MT5, lengkap dengan filter event dan dampak.", minLevel: "verified", ready: true, pageKey: "akun", views: ["overview"] },
];

export const MODULES: TerminalModule[] = [
  { key: "terminal", title: "Terminal Chart", iconName: "candles", desc: "Chart TradingView, multi-timeframe, heatmap, berita, dan asisten AI dalam satu layar.", minLevel: "member", ready: true },
  { key: "backtest", title: "Backtest Lab", iconName: "flask", desc: "Replay pasar dan simulasi trading dengan aturan prop firm: margin, drawdown, dan target.", minLevel: "member", ready: true },
  ...accountTools,
  { key: "qdom", title: "Quantum DOM", iconName: "atom", desc: "Order flow dua pasar (XAU dan QQQ), zona Supply/Demand, panel sinyal realtime, dan mode Monte Carlo.", minLevel: "vip", ready: true },
  { key: "golden-zone-vip", title: "Golden Zone Confluence (VIP)", iconName: "target", desc: "Indikator eksklusif TradingView (SMC · OTE · FVG) untuk memetakan zona konfluensi probabilitas tinggi.", minLevel: "vip", ready: true, href: "/vip-indicator" },
];

export function getModuleHref(mod: Pick<TerminalModule, "key" | "href">): string {
  return mod.href ?? `/t/${mod.key}`;
}
