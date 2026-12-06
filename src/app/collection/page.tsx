"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch, formatDate } from "@/lib/api";
import { RARITY_COLOR, RARITY_LABEL, type Rarity } from "@/lib/gacha-constants";

type H = {
  id: string;
  packageName: string;
  cost: number;
  reward: { id: string; title: string; rarity: Rarity };
  createdAt: string;
};

export default function CollectionPage() {
  const { user, loading, login } = useAuth();
  const [items, setItems] = useState<H[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ items: H[] }>(user, "/api/gacha/history")
      .then((d) => setItems(d.items))
      .catch((e) => setError(e.message));
  }, [user]);

  if (loading) return <p className="muted">Memuat...</p>;
  if (!user)
    return (
      <div className="card stack">
        <p>Masuk untuk melihat koleksi Anda.</p>
        <div><button className="btn btn-primary" onClick={login}>Masuk dengan Google</button></div>
      </div>
    );
  if (error) return <p className="muted">Error: {error}</p>;
  if (!items) return <p className="muted">Memuat koleksi...</p>;

  const groups = new Map<string, { title: string; rarity: Rarity; count: number }>();
  for (const i of items) {
    const key = `${i.reward.rarity}:${i.reward.title}`;
    const g = groups.get(key);
    if (g) g.count += 1;
    else groups.set(key, { title: i.reward.title, rarity: i.reward.rarity, count: 1 });
  }
  const list = [...groups.values()].sort(
    (a, b) => ["legendary", "epic", "rare", "common"].indexOf(a.rarity) - ["legendary", "epic", "rare", "common"].indexOf(b.rarity)
  );

  return (
    <div className="stack">
      <div className="row space">
        <h1>Koleksi Saya</h1>
        <Link href="/gacha" className="btn btn-primary">Buka paket</Link>
      </div>

      {items.length === 0 && <div className="card"><p>Koleksi masih kosong.</p></div>}

      <div className="grid">
        {list.map((g) => (
          <div className="card" key={g.rarity + g.title} style={{ borderColor: RARITY_COLOR[g.rarity] }}>
            <span className="badge" style={{ background: RARITY_COLOR[g.rarity] + "33", color: RARITY_COLOR[g.rarity] }}>
              {RARITY_LABEL[g.rarity]}
            </span>
            <h3>{g.title}</h3>
            <p>Dimiliki: {g.count}</p>
          </div>
        ))}
      </div>

      {items.length > 0 && (
        <div className="stack">
          <h2 className="section-title">Riwayat</h2>
          {items.slice(0, 50).map((i) => (
            <div className="card row space" key={i.id}>
              <div>
                <h3>{i.reward.title}</h3>
                <p className="small">{i.packageName} · {i.cost} kredit</p>
              </div>
              <span className="small">{formatDate(i.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
