"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { RarityCard } from "@/components/gacha/RarityCard";
import { apiFetch, formatDate } from "@/lib/api";
import { shareCard } from "@/lib/shareCard";
import { RARITY_COLOR, RARITY_LABEL, type Rarity } from "@/lib/gacha-constants";

type H = {
  id: string;
  packageName: string;
  cost: number;
  reward: { id: string; title: string; rarity: Rarity };
  createdAt: string;
};

type Pkg = { id: string; name: string; items: { title: string; rarity: Rarity; soldOut: boolean }[] };

type Card = {
  key: string;
  title: string;
  rarity: Rarity;
  count: number;
  owned: boolean;
  firstAt: string | null;
  isNew: boolean;
  from: string[];
};

type Filter = "all" | "owned" | "missing" | Rarity;

const ORDER: Rarity[] = ["legendary", "epic", "rare", "common"];

export default function CollectionPage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();
  const [history, setHistory] = useState<H[] | null>(null);
  const [pkgs, setPkgs] = useState<Pkg[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sel, setSel] = useState<Card | null>(null);

  useEffect(() => {
    fetch("/api/gacha/packages")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Pkg[] }) => setPkgs(d.items))
      .catch(() => setPkgs([]));
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ items: H[] }>(user, "/api/gacha/history")
      .then((d) => setHistory(d.items))
      .catch(() => setHistory([]));
  }, [user]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && setSel(null);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const cards = useMemo<Card[]>(() => {
    const map = new Map<string, Card>();
    const now = Date.now();

    for (const h of history ?? []) {
      const key = `${h.reward.rarity}:${h.reward.title}`;
      const c = map.get(key);
      if (c) {
        c.count += 1;
        if (!c.firstAt || h.createdAt < c.firstAt) c.firstAt = h.createdAt;
        if (!c.from.includes(h.packageName)) c.from.push(h.packageName);
      } else {
        map.set(key, {
          key, title: h.reward.title, rarity: h.reward.rarity, count: 1,
          owned: true, firstAt: h.createdAt, isNew: false, from: [h.packageName],
        });
      }
    }
    for (const c of map.values()) {
      c.isNew = !!c.firstAt && now - new Date(c.firstAt).getTime() < 86400000;
    }

    for (const p of pkgs ?? []) {
      for (const it of p.items) {
        const key = `${it.rarity}:${it.title}`;
        const c = map.get(key);
        if (c) {
          if (!c.from.includes(p.name)) c.from.push(p.name);
        } else {
          map.set(key, {
            key, title: it.title, rarity: it.rarity, count: 0,
            owned: false, firstAt: null, isNew: false, from: [p.name],
          });
        }
      }
    }

    return [...map.values()].sort((a, b) => {
      const r = ORDER.indexOf(a.rarity) - ORDER.indexOf(b.rarity);
      if (r !== 0) return r;
      if (a.owned !== b.owned) return a.owned ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
  }, [history, pkgs]);

  async function share(c: Card) {
    try {
      const r = await shareCard(c.title, c.rarity, c.from[0]);
      toast(r === "downloaded" ? "Gambar kartu diunduh 📥" : "Dibagikan! 🎉", "ok");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      toast("Gagal membagikan kartu.", "err");
    }
  }

  if (loading) return <div className="skeleton" style={{ height: 300 }} />;

  if (!user) {
    return (
      <div className="card stack" style={{ textAlign: "center", padding: 32 }}>
        <div style={{ fontSize: 48 }}>🃏</div>
        <h2>Koleksi kartu kamu</h2>
        <p>Masuk untuk melihat kartu yang sudah kamu kumpulkan.</p>
        <div><button className="btn btn-primary btn-lg" onClick={login}>Masuk dengan Google</button></div>
      </div>
    );
  }

  if (!history || !pkgs) return <div className="skeleton" style={{ height: 400 }} />;

  const total = cards.length;
  const ownedCount = cards.filter((c) => c.owned).length;
  const pct = total > 0 ? Math.round((ownedCount / total) * 100) : 0;

  const visible = cards.filter((c) => {
    if (filter === "all") return true;
    if (filter === "owned") return c.owned;
    if (filter === "missing") return !c.owned;
    return c.rarity === filter;
  });

  if (history.length === 0 && total === 0) {
    return (
      <div className="card stack" style={{ textAlign: "center", padding: 32 }}>
        <div style={{ fontSize: 48 }}>🃏</div>
        <h2>Koleksi masih kosong</h2>
        <p>Buka paket pertamamu dan kartunya akan muncul di sini.</p>
        <div><Link href="/gacha" className="btn btn-primary btn-lg btn-glow">🎁 Buka paket</Link></div>
      </div>
    );
  }

  const chips: { id: Filter; label: string; n: number }[] = [
    { id: "all", label: "Semua", n: total },
    { id: "owned", label: "Dimiliki", n: ownedCount },
    { id: "missing", label: "Belum", n: total - ownedCount },
    ...ORDER.map((r) => ({
      id: r as Filter,
      label: RARITY_LABEL[r],
      n: cards.filter((c) => c.rarity === r).length,
    })).filter((c) => c.n > 0),
  ];

  return (
    <div className="stack">
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row space">
          <div>
            <h1>Koleksi</h1>
            <p className="small" style={{ marginTop: 2 }}>{history.length} kartu sudah dibuka</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 30, fontWeight: 900 }}>{ownedCount}<span className="muted" style={{ fontSize: 18 }}>/{total}</span></div>
            <span className="small">kartu unik</span>
          </div>
        </div>
        <div className="progress"><i style={{ width: `${pct}%` }} /></div>
      </div>

      <div className="chips scroll">
        {chips.map((c) => (
          <button key={c.id} className={`chip ${filter === c.id ? "on" : ""}`} onClick={() => setFilter(c.id)}>
            {c.label} <span className="muted">{c.n}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="card"><p>Tidak ada kartu di filter ini.</p></div>
      ) : (
        <div className="cards-grid">
          {visible.map((c, i) => (
            <RarityCard
              key={c.key}
              title={c.title}
              rarity={c.rarity}
              count={c.count}
              locked={!c.owned}
              isNew={c.isNew}
              delay={Math.min(i, 20) * 25}
              onClick={() => setSel(c)}
            />
          ))}
        </div>
      )}

      <div><Link href="/gacha" className="btn btn-primary btn-lg">🎁 Buka paket lagi</Link></div>

      {sel && (
        <div className="modal-back" onClick={() => setSel(null)}>
          <div className="modal stack" onClick={(e) => e.stopPropagation()} style={{ justifyItems: "center", textAlign: "center" }}>
            <div style={{ width: 200 }}>
              <RarityCard title={sel.title} rarity={sel.rarity} count={sel.count} locked={!sel.owned} />
            </div>
            <span className="badge" style={{ background: RARITY_COLOR[sel.rarity] + "33", color: RARITY_COLOR[sel.rarity], marginBottom: 0 }}>
              {RARITY_LABEL[sel.rarity]}
            </span>
            {sel.owned ? (
              <>
                <h2>{sel.title}</h2>
                <p className="muted">
                  Dimiliki ×{sel.count} · pertama didapat {formatDate(sel.firstAt)}
                </p>
              </>
            ) : (
              <>
                <h2>Belum ditemukan</h2>
                <p className="muted">Kartu {RARITY_LABEL[sel.rarity]} ini bisa kamu dapatkan dari paket:</p>
              </>
            )}
            <p className="small">Dari paket: {sel.from.join(", ")}</p>
            <div className="row" style={{ justifyContent: "center" }}>
              {sel.owned && <button className="btn btn-primary" onClick={() => share(sel)}>📤 Bagikan</button>}
              {!sel.owned && <Link href="/gacha" className="btn btn-primary">🎁 Cari di gacha</Link>}
              <button className="btn" onClick={() => setSel(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
