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
    key: "account-dashboard",
    title: "Account Dashboard",
    iconName: "candles",
    desc: "Ringkasan kondisi akun, performa utama, dan status koneksi MT5.",
    minLevel: "verified",
    ready: true,
    pageKey: "akun",
    href: "/account-dashboard",
    views: ["overview"],
  },
];

export function getModuleHref(mod: Pick<TerminalModule, "key" | "href">): string {
  return mod.href ?? `/t/${mod.key}`;
}
