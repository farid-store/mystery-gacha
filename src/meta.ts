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
    desc: "Chart TradingView, heatmap, dan analisis teknikal.",
    minLevel: "member",
    ready: false,
  },
  {
    key: "calendar",
    title: "Kalender & News",
    icon: "🗓️",
    desc: "Agenda berita ekonomi dan kabar pasar.",
    minLevel: "member",
    ready: false,
  },
  {
    key: "qdom",
    title: "Quantum DOM",
    icon: "⚛️",
    desc: "Order flow dua pasar, panel sinyal, dan mode Monte Carlo.",
    minLevel: "verified",
    ready: false,
  },
  {
    key: "journal",
    title: "Journal",
    icon: "📝",
    desc: "Catatan trading pribadi yang tersimpan di akunmu.",
    minLevel: "member",
    ready: false,
  },
  {
    key: "intel",
    title: "Trade Card & Sertifikat",
    icon: "🧠",
    desc: "Kartu hasil trading dan studio sertifikat.",
    minLevel: "member",
    ready: false,
  },
  {
    key: "akun",
    title: "Dashboard Akun",
    icon: "🏰",
    desc: "Posisi, riwayat, analitik, risk, dan sinyal dari akun MT5.",
    minLevel: "verified",
    ready: false,
  },
];
