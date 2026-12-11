import type { LevelKey } from "@/lib/brand";

// Daftar modul terminal yang dipindahkan ke Member Hub.
// ready=false  -> tampil sebagai "Segera" (belum dipindahkan).
// minLevel     -> level minimal untuk membuka modul (dicek di server).
export type TerminalModule = {
  key: string;
  title: string;
  icon: string;
  desc: string;
  minLevel: LevelKey;
  ready: boolean;
};

export const MODULES: TerminalModule[] = [
  {
    key: "backtest",
    title: "Backtest Lab",
    icon: "⏪",
    desc: "Replay pasar dan simulasi trading dengan aturan prop firm (margin, drawdown, target).",
    minLevel: "member",
    ready: true,
  },
  {
    key: "terminal",
    title: "Terminal Chart",
    icon: "🖥️",
    desc: "Chart TradingView, multi-timeframe, heatmap, berita, dan asisten AI dalam satu layar.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "qdom",
    title: "Quantum DOM",
    icon: "⚛️",
    desc: "Order flow dua pasar (XAU dan QQQ), zona Supply/Demand, panel sinyal realtime, dan mode Monte Carlo.",
    minLevel: "verified",
    ready: true,
  },
  {
    key: "akun",
    title: "Dashboard Akun",
    icon: "🏰",
    desc: "Overview, posisi, order, riwayat, analitik, risk, portofolio, kalender PnL, news, trend & sinyal, key levels, liquidity, journal, edge lab, trade card, sertifikat, dan share center.",
    minLevel: "verified",
    ready: true,
  },
];
