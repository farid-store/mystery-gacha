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
 * Trading tools are registered one at a time as each redesign is completed.
 * Keep the shared route, session verification, and access-control flow intact.
 */
export const MODULES: TerminalModule[] = [
  {
    key: "terminal-chart",
    title: "Terminal Chart",
    iconName: "candles",
    desc: "Chart multi-timeframe, multi-pair, macro radar, heatmap, kalender ekonomi, dan AI workspace.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "market-analysis",
    title: "Market Analysis",
    iconName: "trending-up",
    desc: "Multi-timeframe trend, liquidity map, market structure, Fibonacci, dan order flow dari feed MT5 Admin.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "backtest-lab",
    title: "Backtest Lab",
    iconName: "activity",
    desc: "Historical backtest, candle replay, entry/SL/TP, risk-reward, statistik, equity curve, drawdown, dan report.",
    minLevel: "member",
    ready: true,
  },
  {
    key: "account-dashboard",
    title: "Account Dashboard",
    iconName: "candles",
    desc: "Ringkasan kondisi akun, performa utama, dan status koneksi MT5.",
    minLevel: "verified",
    ready: true,
    href: "/account-dashboard",
  },
];

export function getModuleHref(mod: Pick<TerminalModule, "key" | "href">): string {
  return mod.href ?? `/t/${mod.key}`;
}
