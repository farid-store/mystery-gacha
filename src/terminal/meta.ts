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
    key: "intel",
    title: "Trade Card & Sertifikat",
    icon: "🧠",
    desc: "Kartu hasil trading, pelacak biaya dan ROI, studio sertifikat, dan kartu bagikan.",
    minLevel: "member",
    ready: false,
  },
  {
    key: "analitik",
    title: "Edge, Journal & Liquidity",
    icon: "📊",
    desc: "Edge lab, jurnal, tantangan, kepatuhan, key levels, dan peta likuiditas.",
    minLevel: "member",
    ready: false,
  },
  {
    key: "sinyal",
    title: "Trend & Sinyal",
    icon: "📡",
    desc: "Bias multi-timeframe dan sinyal dari EA.",
    minLevel: "verified",
    ready: false,
  },
  {
    key: "akun",
    title: "Dashboard Akun",
    icon: "🏰",
    desc: "Overview, posisi, riwayat, analitik, risk, kalender PnL, dan berita dari akun MT5.",
    minLevel: "verified",
    ready: false,
  },
];
