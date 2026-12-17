import type { ReactNode } from "react";
import { levelInfo } from "@/lib/brand";

export type IconName =
  | "home" | "candles" | "trending-up" | "bar-chart" | "flask" | "layers" | "monitor" | "atom" | "grid"
  | "users" | "user" | "gift" | "target" | "shield" | "shield-check" | "lock" | "key" | "bell" | "sliders"
  | "arrow-right" | "external" | "check" | "x" | "menu" | "star" | "crown" | "award" | "link" | "copy"
  | "share" | "search" | "clock" | "calendar" | "plus" | "chevron-down" | "info" | "wallet" | "percent"
  | "megaphone" | "sparkles" | "logout" | "book" | "zap" | "layout" | "message-circle" | "image";

const P: Record<IconName, ReactNode> = {
  home: (<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9v12h14V9" /><path d="M9.5 21v-6h5v6" /></>),
  candles: (<><path d="M7 3v3" /><rect x="5" y="6" width="4" height="9" rx="1" /><path d="M7 15v6" /><path d="M17 2v4" /><rect x="15" y="6" width="4" height="11" rx="1" /><path d="M17 17v4" /></>),
  "trending-up": (<><polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" /></>),
  "bar-chart": (<><path d="M3 3v18h18" /><path d="M8 17v-5" /><path d="M13 17V8" /><path d="M18 17v-3" /></>),
  flask: (<><path d="M9 3h6" /><path d="M10 3v6L4.6 19a1.6 1.6 0 0 0 1.4 2.3h12a1.6 1.6 0 0 0 1.4-2.3L14 9V3" /><path d="M7.5 15h9" /></>),
  layers: (<><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></>),
  monitor: (<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8" /><path d="M12 16v4" /></>),
  atom: (<><circle cx="12" cy="12" r="1.6" /><ellipse cx="12" cy="12" rx="9" ry="3.6" /><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)" /></>),
  grid: (<><rect x="3" y="3" width="7" height="9" rx="1.2" /><rect x="14" y="3" width="7" height="5" rx="1.2" /><rect x="14" y="12" width="7" height="9" rx="1.2" /><rect x="3" y="16" width="7" height="5" rx="1.2" /></>),
  users: (<><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><circle cx="17" cy="9" r="2.6" /><path d="M16.4 14.2c2.9.3 4.6 2.5 4.6 5.8" /></>),
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" /></>),
  gift: (<><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></>),
  target: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>),
  shield: (<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6l-8-3Z" />),
  "shield-check": (<><path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></>),
  lock: (<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>),
  key: (<><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9" /><path d="m16 7 3 3" /></>),
  bell: (<><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z" /><path d="M10 21a2 2 0 0 0 4 0" /></>),
  sliders: (<><path d="M4 6h10" /><path d="M18 6h2" /><circle cx="16" cy="6" r="2" /><path d="M4 12h2" /><path d="M10 12h10" /><circle cx="8" cy="12" r="2" /><path d="M4 18h10" /><path d="M18 18h2" /><circle cx="16" cy="18" r="2" /></>),
  "arrow-right": (<><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>),
  external: (<><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>),
  check: (<path d="m5 12.5 4.5 4.5L19 7.5" />),
  x: (<><path d="M6 6l12 12" /><path d="M18 6 6 18" /></>),
  menu: (<><path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" /></>),
  star: (<polygon points="12 3 14.8 9 21.3 9.7 16.4 14.1 17.8 20.6 12 17.3 6.2 20.6 7.6 14.1 2.7 9.7 9.2 9" />),
  crown: (<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z" />),
  award: (<><circle cx="12" cy="9" r="5.5" /><path d="m8.6 13.6-1.6 7.4 5-2.5 5 2.5-1.6-7.4" /></>),
  link: (<><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>),
  copy: (<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>),
  share: (<><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4" /><path d="m8.2 13.2 7.6 4.4" /></>),
  search: (<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  calendar: (<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18" /><path d="M8 3v4" /><path d="M16 3v4" /></>),
  plus: (<><path d="M12 5v14" /><path d="M5 12h14" /></>),
  "chevron-down": (<path d="m6 9 6 6 6-6" />),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" /></>),
  wallet: (<><path d="M4 7a2 2 0 0 1 2-2h12v4" /><path d="M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2Z" /><circle cx="16.5" cy="14.5" r="1" /></>),
  percent: (<><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>),
  megaphone: (<><path d="M3 11v3a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1Z" /><path d="M14 8a6 6 0 0 1 0 8" /><path d="M17 5a10 10 0 0 1 0 14" /></>),
  sparkles: (<><path d="M12 3v4" /><path d="M12 17v4" /><path d="M3 12h4" /><path d="M17 12h4" /><path d="m6 6 2 2" /><path d="m16 16 2 2" /><path d="m18 6-2 2" /><path d="m8 16-2 2" /></>),
  logout: (<><path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4" /><path d="m16 8 4 4-4 4" /><path d="M20 12H9" /></>),
  book: (<><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" /><path d="M4 19a2 2 0 0 1 2-2h13" /></>),
  zap: (<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />),
  layout: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18" /><path d="M9 9v11" /></>),
  "message-circle": (<><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" /></>),
  image: (<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>),
};

type IconProps = { name: IconName; size?: number; strokeWidth?: number; className?: string; title?: string };

export function Icon({ name, size = 20, strokeWidth = 1.75, className, title }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {P[name]}
    </svg>
  );
}

const LEVEL_ICON: Record<string, IconName> = { member: "user", verified: "shield-check", vip: "crown" };

export function levelIconName(level: string): IconName {
  return LEVEL_ICON[level] ?? "user";
}

// Lencana level: ikon + nama, berwarna sesuai level.
export function LevelBadge({ level, size = 16 }: { level: string; size?: number }) {
  const info = levelInfo(level);
  return (
    <span className="gb-level" style={{ color: info.color }}>
      <Icon name={levelIconName(info.key)} size={size} />
      {info.name}
    </span>
  );
}
