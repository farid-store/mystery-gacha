"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDate } from "@/lib/api";

type Ev = {
  id: string;
  title: string;
  description: string;
  status: "scheduled" | "active" | "ended";
  startAt: string | null;
  endAt: string | null;
  link: string | null;
};

const LABEL = { active: "Berlangsung", scheduled: "Akan datang", ended: "Selesai" } as const;

export default function EventsPage() {
  const [items, setItems] = useState<Ev[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/events")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Error ${r.status}`))))
      .then((d) => setItems(d.items))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="muted">Gagal memuat event: {error}</p>;
  if (!items) return <p className="muted">Memuat event...</p>;

  const groups: { key: Ev["status"]; items: Ev[] }[] = [
    { key: "active", items: items.filter((i) => i.status === "active") },
    { key: "scheduled", items: items.filter((i) => i.status === "scheduled") },
    { key: "ended", items: items.filter((i) => i.status === "ended") },
  ];

  return (
    <div className="stack">
      <h1>Events &amp; Giveaways</h1>
      {items.length === 0 && (
        <div className="card">
          <p>Belum ada event. Cek lagi nanti.</p>
        </div>
      )}
      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <section className="stack" key={g.key}>
              <h2 className="section-title">{LABEL[g.key]}</h2>
              <div className="grid">
                {g.items.map((e) => (
                  <div className="card" key={e.id}>
                    <span className={`badge badge-${e.status}`}>{LABEL[e.status]}</span>
                    <h3>{e.title}</h3>
                    {e.description && <p>{e.description}</p>}
                    <p className="small">
                      {formatDate(e.startAt)}
                      {e.endAt ? ` → ${formatDate(e.endAt)}` : ""}
                    </p>
                    {e.link && (
                      <div style={{ marginTop: 12 }}>
                        <Link href={e.link} className="btn">Lihat detail</Link>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )
      )}
    </div>
  );
}
