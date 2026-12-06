"use client";

import { useRef } from "react";
import { RARITY_LABEL, type Rarity } from "@/lib/gacha-constants";

const GLYPH: Record<Rarity, string> = { common: "✦", rare: "◆", epic: "❖", legendary: "★" };

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

type Props = {
  title: string;
  rarity: Rarity;
  count?: number;
  locked?: boolean; // belum dimiliki: siluet "???"
  soldOut?: boolean;
  isNew?: boolean;
  sub?: string;
  delay?: number;
  onClick?: () => void;
};

export function RarityCard({ title, rarity, count, locked, soldOut, isNew, sub, delay, onClick }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--ry", `${(px - 0.5) * 18}deg`);
    el.style.setProperty("--rx", `${-(py - 0.5) * 18}deg`);
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
  }

  function leave() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--rx", "0deg");
  }

  const cls = [
    "tcard",
    `r-${rarity}`,
    "tcard-pop",
    locked ? "locked" : "",
    soldOut ? "sold" : "",
    isNew ? "new" : "",
  ].join(" ");

  return (
    <div
      ref={ref}
      className={cls}
      style={{ "--h": hash(title), "--d": `${delay ?? 0}ms` } as React.CSSProperties}
      onPointerMove={move}
      onPointerLeave={leave}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <div className="tcard-inner">
        <div className="tcard-top">
          <span>{RARITY_LABEL[rarity]}</span>
          {count && count > 1 ? <span className="tcard-count">×{count}</span> : null}
        </div>
        <div className="tcard-art">{locked ? "?" : GLYPH[rarity]}</div>
        <div className="tcard-title">{locked ? "???" : title}</div>
        {sub && <div className="tcard-sub">{sub}</div>}
        <div className="tcard-shine" />
      </div>
    </div>
  );
}
