import type { LevelKey } from "@/lib/brand";
import type { IconName } from "@/components/Icon";

// Daftar modul terminal di Member Hub.
// ready=false  -> tampil sebagai "Segera" (belum dipindahkan).
// minLevel     -> level minimal untuk membuka modul (dicek di SERVER, bukan hanya tampilan).
//
// Pembagian level:
//   Member   : alat dasar yang menarik pendaftar (chart dan backtest)
//   Verified : data live akun dan sinyal EA (hadiah untuk yang membuka akun lewat partner)
//   VIP      : alat order flow tingkat lanjut & indikator eksklusif TradingView
export type TerminalModule = {
  key: string;
  title: string;
  iconName: IconName;
  desc: string;
  minLevel: LevelKey;
  ready: boolean;
};

export const MODULES: TerminalModule[] = [
  {
    key: "terminal",
    title: "Terminal Chart",
    iconName: "candles",
    desc: "Chart TradingView, multi-timeframe, heatmap, berita, dan asisten AI dalam satu layar.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "backtest",
    title: "Backtest Lab",
    iconName: "flask",
    desc: "Replay pasar dan simulasi trading dengan aturan prop firm: margin, drawdown, dan target.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "akun",
    title: "Dashboard Akun",
    iconName: "grid",
    desc: "Overview, posisi, riwayat, analitik, risk, kalender PnL, sinyal EA, key levels, liquidity, jurnal, dan sertifikat.",
    minLevel: "verified",
    ready: true,
  },
  {
    key: "qdom",
    title: "Quantum DOM",
    iconName: "atom",
    desc: "Order flow dua pasar (XAU dan QQQ), zona Supply/Demand, panel sinyal realtime, dan mode Monte Carlo.",
    minLevel: "vip",
    ready: true,
  },
  {
    key: "golden-zone-vip",
    title: "Golden Zone Confluence (VIP)",
    iconName: "target",
    desc: "Indikator eksklusif TradingView (SMC · OTE · FVG) untuk memetakan zona konfluensi probabilitas tinggi.",
    minLevel: "vip",
    ready: true,
  },
];
