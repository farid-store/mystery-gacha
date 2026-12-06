"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch, formatDate } from "@/lib/api";

type Item = {
  id: string;
  title: string;
  description: string;
  status: string;
  startAt: string | null;
  endAt: string | null;
  participantLimit: number;
  participantCount: number;
  rewardLabel: string;
  tasks: unknown[];
  progress: { overallStatus: string; done: number } | null;
};

const STATUS: Record<string, string> = { active: "Aktif", paused: "Dijeda", ended: "Selesai" };
const PROG: Record<string, string> = {
  in_progress: "Sedang dikerjakan",
  completed: "Siap diklaim",
  claimed: "Sudah diklaim",
};

export default function ChallengesPage() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    (async () => {
      try {
        if (user) {
          const d = await apiFetch<{ items: Item[] }>(user, "/api/challenges");
          setItems(d.items);
        } else {
          const r = await fetch("/api/challenges");
          if (!r.ok) throw new Error(`Error ${r.status}`);
          setItems((await r.json()).items);
        }
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [user, loading]);

  if (error) return <p className="muted">Gagal memuat: {error}</p>;
  if (!items) return <p className="muted">Memuat challenge...</p>;

  return (
    <div className="stack">
      <h1>Challenges</h1>
      {items.length === 0 && <div className="card"><p>Belum ada challenge.</p></div>}
      <div className="grid">
        {items.map((c) => (
          <Link href={`/challenges/${c.id}`} className="card card-link" key={c.id}>
            <span className={`badge ${c.status === "active" ? "badge-active" : "badge-ended"}`}>
              {STATUS[c.status] ?? c.status}
            </span>
            <h3>{c.title}</h3>
            {c.description && <p>{c.description.slice(0, 120)}{c.description.length > 120 ? "…" : ""}</p>}
            {c.rewardLabel && <p className="small">Hadiah: {c.rewardLabel}</p>}
            <p className="small">
              {c.tasks.length} tugas · {c.participantCount}
              {c.participantLimit > 0 ? `/${c.participantLimit}` : ""} peserta
            </p>
            {c.endAt && <p className="small">Berakhir: {formatDate(c.endAt)}</p>}
            {c.progress && (
              <p className="small" style={{ color: "#ff6b76" }}>
                {PROG[c.progress.overallStatus] ?? c.progress.overallStatus}
              </p>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
