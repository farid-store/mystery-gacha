"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch, formatDate } from "@/lib/api";

type Item = {
  id: string;
  title: string;
  body: string;
  category: string;
  deepLink: string | null;
  createdAt: string;
  read: boolean;
};

const CATS: Record<string, string> = {
  events_giveaways: "Event & Giveaway",
  new_challenges: "Challenge Baru",
  reward_updates: "Hadiah",
  account_security: "Akun",
  announcements: "Pengumuman",
};

export default function NotificationsPage() {
  const dialogs = useDialogs();
  const { user, loading, login } = useAuth();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const d = await apiFetch<{ items: Item[] }>(user, "/api/notifications");
      setItems(d.items);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  async function deleteNotifications(ids: string[]) {
    if (!user || ids.length === 0) return;
    if (!(await dialogs.confirm(ids.length === 1 ? "Hapus notifikasi ini dari inbox Anda?" : `Hapus ${ids.length} notifikasi dari inbox Anda?`, {title:"Hapus notifikasi", confirmLabel:"Hapus"}))) return;
    const previous = items;
    setItems((prev) => prev?.filter((i) => !ids.includes(i.id)) ?? prev);
    try {
      await apiFetch(user, "/api/notifications", {
        method: "DELETE",
        body: JSON.stringify({ ids: ids.slice(0, 100) }),
      });
    } catch (e) {
      setItems(previous);
      setError((e as Error).message);
    }
  }

  async function markRead(ids: string[]) {
    if (!user || ids.length === 0) return;
    setItems((prev) => prev?.map((i) => (ids.includes(i.id) ? { ...i, read: true } : i)) ?? prev);
    try {
      await apiFetch(user, "/api/notifications", {
        method: "POST",
        body: JSON.stringify({ ids: ids.slice(0, 100) }),
      });
    } catch {
      load();
    }
  }

  if (loading) return <p className="muted">Memuat...</p>;
  if (!user)
    return (
      <div className="card stack">
        <p>Masuk untuk melihat notifikasi Anda.</p>
        <div><button className="btn btn-primary" onClick={login}>Masuk dengan Google</button></div>
      </div>
    );
  if (error) return <p className="muted">Error: {error}</p>;
  if (!items) return <p className="muted">Memuat notifikasi...</p>;

  const unreadIds = items.filter((i) => !i.read).map((i) => i.id);

  return (
    <div className="stack">
      <div className="row space">
        <h1>Notifikasi</h1>
        <div className="row">
          <button className="btn" disabled={unreadIds.length === 0} onClick={() => markRead(unreadIds)}>
            Tandai semua dibaca
          </button>
          <button className="btn btn-danger" disabled={items.length === 0} onClick={() => deleteNotifications(items.map((i) => i.id))}>
            Hapus semua
          </button>
        </div>
      </div>

      {items.length === 0 && (
        <div className="card"><p>Belum ada notifikasi.</p></div>
      )}

      <div className="stack">
        {items.map((n) => (
          <div className={`card notif ${n.read ? "" : "unread"}`} key={n.id}>
            <div className="row space">
              <span className="badge">{CATS[n.category] ?? n.category}</span>
              <span className="small">{formatDate(n.createdAt)}</span>
            </div>
            <h3>{n.title}</h3>
            <p>{n.body}</p>
            <div className="row" style={{ marginTop: 12 }}>
              {n.deepLink && (
                <Link href={n.deepLink} className="btn" onClick={() => markRead([n.id])}>
                  Buka
                </Link>
              )}
              {!n.read && (
                <button className="btn" onClick={() => markRead([n.id])}>Tandai dibaca</button>
              )}
              <button className="btn btn-danger" onClick={() => deleteNotifications([n.id])}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
