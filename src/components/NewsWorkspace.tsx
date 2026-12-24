"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./NewsWorkspace.module.css";

type Row = Record<string, any> & { id: string };
type Account = Row & { accountLabel?: string; name?: string; receivedAt?: unknown; updatedAt?: unknown };
type Impact = "high" | "medium" | "low";

function millis(value: unknown): number {
  if (value && typeof value === "object") {
    const item = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof item.toMillis === "function") return item.toMillis();
    if (typeof item.seconds === "number") return item.seconds * 1000;
    if (typeof item._seconds === "number") return item._seconds * 1000;
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value > 0 && value < 100000000000 ? value * 1000 : value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function chooseAccount(accounts: Account[], now: number): Account | null {
  if (!accounts.length) return null;
  return [...accounts].sort((a, b) => {
    const aReceived = millis(a.receivedAt), bReceived = millis(b.receivedAt);
    const aAge = aReceived > 0 ? Math.max(0, now - aReceived) : Number.POSITIVE_INFINITY;
    const bAge = bReceived > 0 ? Math.max(0, now - bReceived) : Number.POSITIVE_INFINITY;
    const aLive = aAge <= 20000, bLive = bAge <= 20000;
    if (aLive !== bLive) return aLive ? -1 : 1;
    const aRecent = aAge > 20000 && aAge <= 60000, bRecent = bAge > 20000 && bAge <= 60000;
    if (aRecent !== bRecent) return aRecent ? -1 : 1;
    if (aReceived !== bReceived) return bReceived - aReceived;
    return millis(b.updatedAt) - millis(a.updatedAt);
  })[0];
}

function accountStatus(account: Account | null, now: number) {
  if (!account) return { label: "NO ACCOUNT", tone: "offline" as const };
  const time = millis(account.receivedAt);
  if (!time) return { label: "NO SNAPSHOT", tone: "offline" as const };
  const age = Math.max(0, (now - time) / 1000);
  if (age <= 20) return { label: "LIVE", tone: "live" as const };
  if (age <= 60) return { label: "STALE", tone: "stale" as const };
  return { label: "OFFLINE", tone: "offline" as const };
}

function formatDate(value: unknown): string {
  const time = millis(value);
  if (!time) return "Waktu tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(time) + " WIB";
}

function localInputValue(time: number): string {
  const date = new Date(time);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(time - offset).toISOString().slice(0, 16);
}

function impactOf(value: unknown): Impact {
  return value === "high" || value === "medium" || value === "low" ? value : "low";
}

export default function NewsWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [events, setEvents] = useState<Row[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState("");
  const [impactFilter, setImpactFilter] = useState<"all" | Impact>("all");
  const [currencyFilter, setCurrencyFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [title, setTitle] = useState("");
  const [timeValue, setTimeValue] = useState("");
  const [impact, setImpact] = useState<Impact>("high");
  const [currency, setCurrency] = useState("USD");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setAccounts([]);
      setAccountsLoading(false);
      setEventsLoading(false);
      setError("Sesi anggota belum aktif. Silakan masuk kembali.");
      return;
    }
    let stopped = false;
    setAccountsLoading(true);
    const loadAccounts = async () => {
      try {
        const response = await fetch("/api/mt5/accounts?tool=news", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Daftar akun MT5 tidak dapat dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) {
          setAccounts(Array.isArray(payload.accounts) ? payload.accounts as Account[] : []);
          setError("");
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : "Daftar akun MT5 tidak dapat dimuat.");
      } finally {
        if (!stopped) setAccountsLoading(false);
      }
    };
    void loadAccounts();
    return () => { stopped = true; };
  }, [user, authLoading, reloadKey]);

  const selectedAccount = useMemo(() => chooseAccount(accounts, now), [accounts, now]);
  const accountId = selectedAccount?.id ?? "";
  const label = selectedAccount ? String(selectedAccount.accountLabel || selectedAccount.name || ("MT5 " + selectedAccount.id)) : "Akun MT5 belum tersedia";
  const status = accountStatus(selectedAccount, now);

  useEffect(() => {
    if (!accountId) {
      setEvents([]);
      setEventsLoading(!accountsLoading);
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    setEventsLoading(true);
    const refresh = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5/accounts/" + encodeURIComponent(accountId) + "?part=news", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("Kalender event tidak dapat dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) {
          setEvents(Array.isArray(payload.events) ? payload.events as Row[] : []);
          setError("");
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : "Kalender event tidak dapat dimuat.");
      } finally {
        busy = false;
        if (!stopped) setEventsLoading(false);
      }
    };
    void refresh();
    const tick = async () => {
      if (document.visibilityState === "visible") await refresh();
      if (!stopped) timer = setTimeout(tick, 120000);
    };
    timer = setTimeout(tick, 120000);
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [accountId, reloadKey, accountsLoading]);

  const currencies = useMemo(() => [...new Set(events.map((event) => String(event.currency || "").toUpperCase()).filter(Boolean))].sort(), [events]);
  const filteredEvents = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...events].sort((a, b) => millis(a.time) - millis(b.time)).filter((event) => {
      if (impactFilter !== "all" && impactOf(event.impact) !== impactFilter) return false;
      if (currencyFilter !== "all" && String(event.currency || "").toUpperCase() !== currencyFilter) return false;
      if (needle && ![event.title, event.currency, event.impact].map((value) => String(value ?? "")).join(" ").toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [events, query, impactFilter, currencyFilter]);

  const stats = useMemo(() => {
    const future = events.filter((event) => millis(event.time) >= now);
    const high = future.filter((event) => impactOf(event.impact) === "high");
    return {
      total: events.length,
      upcoming: future.length,
      high: high.length,
      currencies: currencies.length,
    };
  }, [events, now, currencies]);

  const addEvent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accountId || saving) return;
    const eventTime = new Date(timeValue).getTime();
    if (!title.trim() || !Number.isFinite(eventTime) || eventTime <= 0) {
      setError("Judul dan waktu event harus diisi dengan benar.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/mt5/accounts/" + encodeURIComponent(accountId) + "/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ title: title.trim(), time: eventTime, impact, currency: currency.trim().toUpperCase() }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Event gagal disimpan.");
      setTitle("");
      setTimeValue("");
      setImpact("high");
      setCurrency("USD");
      setShowForm(false);
      setReloadKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Event gagal disimpan.");
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async (id: string) => {
    if (!accountId || deletingId) return;
    if (!window.confirm("Hapus event ini dari kalender akun MT5?")) return;
    setDeletingId(id);
    setError("");
    try {
      const response = await fetch("/api/mt5/accounts/" + encodeURIComponent(accountId) + "/news?id=" + encodeURIComponent(id), {
        method: "DELETE",
        credentials: "same-origin",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Event gagal dihapus.");
      setEvents((current) => current.filter((event) => event.id !== id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Event gagal dihapus.");
    } finally {
      setDeletingId("");
    }
  };

  if (authLoading || accountsLoading) {
    return <div className={styles.loading}><span className={styles.loader} />Menghubungkan kalender ke akun MT5…</div>;
  }

  return (
    <section className={styles.workspace + " gb-news-workspace"}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>MARKET EVENTS <span /> ECONOMIC CALENDAR</div>
          <h1>News & Calendar</h1>
          <p>Jadwal event ekonomi dan konteks pasar yang tersimpan pada akun sumber MT5 admin.</p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.status + " " + styles[status.tone]}><i />{status.label}</span>
          <button type="button" className={styles.refresh} onClick={() => setReloadKey((value) => value + 1)}>Refresh</button>
          <button type="button" className={styles.addButton} onClick={() => setShowForm((value) => !value)} disabled={!accountId}>+ Tambah event</button>
        </div>
      </header>

      <div className={styles.accountBar}>
        <div className={styles.accountIdentity}>
          <span className={styles.accountMark}>GB</span>
          <div><small>SUMBER ADMIN MT5</small><strong>{label}</strong><span>ID akun: {accountId || "—"}</span></div>
        </div>
        <span className={styles.feedState}><i />{eventsLoading ? "Memperbarui kalender" : "Feed diperbarui otomatis tiap 2 menit"}</span>
      </div>
      {error ? <div className={styles.error}>{error}</div> : null}

      {showForm ? (
        <form className={styles.form} onSubmit={addEvent}>
          <div className={styles.formHead}><div><strong>Tambah market event</strong><small>Event disimpan di newsEvents akun yang sedang dipilih.</small></div><button type="button" onClick={() => setShowForm(false)} aria-label="Tutup form">×</button></div>
          <label className={styles.titleField}>Judul event<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} placeholder="Contoh: US CPI y/y" required /></label>
          <div className={styles.formFields}>
            <label>Waktu event (zona waktu perangkat)<input type="datetime-local" value={timeValue} onChange={(event) => setTimeValue(event.target.value)} required /></label>
            <label>Impact<select value={impact} onChange={(event) => setImpact(event.target.value as Impact)}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
            <label>Currency<input value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} maxLength={8} placeholder="USD" /></label>
          </div>
          <div className={styles.formActions}><small>Jam akan ditampilkan dalam WIB pada daftar event.</small><button type="submit" disabled={saving}>{saving ? "Menyimpan…" : "Simpan event"}</button></div>
        </form>
      ) : null}

      <div className={styles.metrics}>
        <article><small>TOTAL EVENTS</small><strong>{stats.total}</strong><span>Event tersimpan pada akun</span></article>
        <article><small>UPCOMING</small><strong>{stats.upcoming}</strong><span>Belum melewati waktu event</span></article>
        <article><small>HIGH IMPACT UPCOMING</small><strong>{stats.high}</strong><span>Perlu diperhatikan</span></article>
        <article><small>CURRENCY COVERAGE</small><strong>{stats.currencies}</strong><span>Instrumen mata uang</span></article>
      </div>

      <div className={styles.sectionHead}>
        <div><h2>Event schedule</h2><p>Urutan berdasarkan waktu event; kalender menggunakan zona waktu Asia/Jakarta.</p></div>
        <span className={styles.count}>{filteredEvents.length} event</span>
      </div>
      <div className={styles.filters}>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari judul atau currency…" aria-label="Cari event" />
        <select value={impactFilter} onChange={(event) => setImpactFilter(event.target.value as "all" | Impact)} aria-label="Filter impact">
          <option value="all">Semua impact</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
        </select>
        <select value={currencyFilter} onChange={(event) => setCurrencyFilter(event.target.value)} aria-label="Filter currency">
          <option value="all">Semua currency</option>{currencies.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>

      <div className={styles.eventList}>
        {filteredEvents.map((event) => {
          const eventTime = millis(event.time);
          const upcoming = eventTime >= now;
          const impactValue = impactOf(event.impact);
          return (
            <article className={styles.eventRow} key={event.id}>
              <div className={styles.eventDate}><strong>{eventTime ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short" }).format(eventTime) : "—"}</strong><small>{eventTime ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).format(eventTime) + " WIB" : "Waktu tidak tersedia"}</small></div>
              <div className={styles.eventMain}><div className={styles.eventTitle}><strong>{String(event.title || "Untitled event")}</strong><span className={styles[impactValue]}>{impactValue.toUpperCase()}</span></div><small>{String(event.currency || "—").toUpperCase()} · {formatDate(event.time)}</small></div>
              <span className={upcoming ? styles.upcoming : styles.past}>{upcoming ? "AKAN DATANG" : "SELESAI"}</span>
              <button type="button" className={styles.delete} onClick={() => void deleteEvent(event.id)} disabled={deletingId === event.id}>{deletingId === event.id ? "…" : "Hapus"}</button>
            </article>
          );
        })}
        {!filteredEvents.length ? <div className={styles.empty}><strong>{events.length ? "Tidak ada event yang cocok" : "Belum ada event kalender"}</strong><small>{events.length ? "Ubah filter atau kata pencarian." : "Tambahkan event ekonomi agar tersimpan bersama data akun MT5."}</small></div> : null}
      </div>

      <footer className={styles.footerNote}>
        <span>DATA SOURCE <b>ADMIN MT5 → ACCOUNTS → NEWS EVENTS</b></span>
        <span>Event yang ditambah atau dihapus hanya mengubah subkoleksi newsEvents pada akun terpilih.</span>
      </footer>
    </section>
  );
}
