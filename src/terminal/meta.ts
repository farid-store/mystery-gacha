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
 * Trading submenu catalogue intentionally cleared for the approved redesign.
 * Keep the Alat Trading hub and shared routing/access shell intact.
 * New modules will be registered here after the new menu structure is approved.
 */
export const MODULES: TerminalModule[] = [];

export function getModuleHref(mod: Pick<TerminalModule, "key" | "href">): string {
  return mod.href ?? `/t/${mod.key}`;
}
