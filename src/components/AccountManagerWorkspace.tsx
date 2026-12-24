"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./AccountManagerWorkspace.module.css";

type Row = Record<string, any> & { id: string };
type Freshness = "live" | "stale" | "offline";

function numeric(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return 0;
}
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
function freshness(row: Row, now: number): Freshness {
  const time = millis(row.receivedAt);
  if (!time) return "offline";
  const age = Math.max(0, (now - time) / 1000);
  if (age <= 20) return "live";
  if (age <= 60) return "stale";
  return "offline";
}
function formatMoney(value: unknown, currency?: string): string {
  const code = String(currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: /^[A-Z]{3}$/.test(code) ? code : "USD",
      maximumFractionDigits: 2,
    }).format(numeric(value));
  } catch {
    return numeric(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
}
function formatDate(value: unknown): string {
  const time = millis(value);
  return time
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(time) + " WIB"
    : "—";
}
function AccountStatus({ value }: { value: Freshness }) {
  const label = value === "live" ? "LIVE" : value === "stale" ? "STALE" : "OFFLINE";
  return <span className={styles.status + " " + styles[value]}><i />{label}</span>;
}

export default function AccountManagerWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const [accounts, setAccounts] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setAccounts([]);
      setLoading(false);
      setError("Sesi anggota belum aktif. Silakan masuk kembali.");
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    setLoading(true);
    const refresh = async () => {
      if (stopped || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5/accounts?tool=account-manager", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("Daftar akun sumber MT5 gagal dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) {
          setAccounts(Array.isArray(payload.accounts) ? payload.accounts as Row[] : []);
          setError("");
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : "Gagal memuat akun MT5.");
      } finally {
        busy = false;
        if (!stopped) setLoading(false);
      }
    };
    const tick = async () => {
      if (document.visibilityState === "visible") await refresh();
      if (!stopped) timer = setTimeout(tick, 30000);
    };
    void refresh().then(() => { if (!stopped) timer = setTimeout(tick, 30000); });
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user, authLoading, reloadKey]);

  const ordered = useMemo(() => [...accounts].sort((a, b) => {
    const aStatus = freshness(a, now), bStatus = freshness(b, now);
    const rank: Record<Freshness, number> = { live: 0, stale: 1, offline: 2 };
    if (rank[aStatus] !== rank[bStatus]) return rank[aStatus] - rank[bStatus];
    return millis(b.receivedAt) - millis(a.receivedAt) || millis(b.updatedAt) - millis(a.updatedAt);
  }), [accounts, now]);

  const active = ordered.find((item) => item.id === selectedId) || ordered[0] || null;
  const totals = useMemo(() => {
    const byCurrency = new Map<string, { balance: number; equity: number; floating: number }>();
    accounts.forEach((item) => {
      const currency = String(item.currency || "USD").toUpperCase();
      const current = byCurrency.get(currency) || { balance: 0, equity: 0, floating: 0 };
      current.balance += numeric(item.balance);
      current.equity += numeric(item.equity);
      current.floating += numeric(item.floatingProfit);
      byCurrency.set(currency, current);
    });
    return {
      currencies: [...byCurrency.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      positions: accounts.reduce((sum, item) => sum + (Array.isArray(item.positions) ? item.positions.length : 0), 0),
      live: accounts.filter((item) => freshness(item, now) === "live").length,
      stale: accounts.filter((item) => freshness(item, now) === "stale").length,
    };
  }, [accounts, now]);

  const detailRows: [string, string][] = active ? [
    ["Login / account number", String(active.login ?? active.accountNumber ?? active.id)],
    ["Broker / company", String(active.company ?? active.broker ?? "—")],
    ["Server", String(active.server ?? "—")],
    ["Currency", String(active.currency ?? "—")],
    ["Leverage", active.leverage ? "1:" + String(active.leverage) : "—"],
    ["Balance", formatMoney(active.balance, active.currency)],
    ["Equity", formatMoney(active.equity, active.currency)],
    ["Floating P/L", formatMoney(active.floatingProfit, active.currency)],
    ["Margin", formatMoney(active.margin, active.currency)],
    ["Free margin", formatMoney(active.marginFree, active.currency)],
    ["Margin level", active.marginLevel == null ? "—" : numeric(active.marginLevel).toFixed(2) + "%"],
    ["Starting balance", formatMoney(active.startingBalance ?? active.initialBalance, active.currency)],
    ["Day start balance", formatMoney(active.dayStartBalance, active.currency)],
    ["EA", active.eaEnabled === true ? "Enabled" : active.eaEnabled === false ? "Disabled" : "—"],
    ["Sync", active.syncEnabled === true ? "Enabled" : active.syncEnabled === false ? "Disabled" : "—"],
    ["Last snapshot", formatDate(active.receivedAt)],
  ] : [];

  if (authLoading || loading) {
    return <div className={styles.loading}><span className={styles.loader} />Menghubungkan inventaris akun MT5 admin…</div>;
  }

  return (
    <section className={styles.workspace + " gb-account-manager-workspace"}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>ACCOUNT INTELLIGENCE <span /> ADMIN SOURCE INVENTORY</div>
          <h1>Account Manager</h1>
          <p>Inventaris akun MT5 dari sumber admin. UID hanya digunakan untuk autentikasi dan penentuan level akses.</p>
        </div>
        <button className={styles.refresh} type="button" onClick={() => setReloadKey((value) => value + 1)}>Refresh data</button>
      </header>
      {error ? <div className={styles.error}>{error}</div> : null}

      <div className={styles.metrics}>
        <article><small>MT5 ACCOUNTS</small><strong>{accounts.length}</strong><span>Seluruh akun pada sumber admin</span></article>
        <article><small>LIVE FEEDS</small><strong>{totals.live}</strong><span>{totals.stale} stale · {accounts.length - totals.live - totals.stale} offline</span></article>
        <article><small>EQUITY BY CURRENCY</small><strong className={styles.currencyTotals}>{totals.currencies.length ? totals.currencies.map(([currency, value]) => currency + " " + formatMoney(value.equity, currency)).join(" · ") : "—"}</strong><span>Setiap currency dijumlahkan terpisah</span></article>
        <article><small>OPEN POSITIONS</small><strong>{totals.positions}</strong><span>{totals.currencies.map(([currency, value]) => currency + " " + formatMoney(value.floating, currency)).join(" · ") || "Tidak ada akun"}</span></article>
      </div>

      <div className={styles.sectionHead}>
        <div><h2>MT5 account inventory</h2><p>Urutan akun: live, baru offline/stale, lalu snapshot terbaru.</p></div>
        <span className={styles.count}>{ordered.length} akun</span>
      </div>
      <div className={styles.tableWrap}>
        <table>
          <thead><tr><th>ACCOUNT</th><th>LOGIN / ID</th><th>BROKER / SERVER</th><th>BALANCE</th><th>EQUITY</th><th>FLOATING</th><th>POSITIONS</th><th>EA</th><th>FEED</th></tr></thead>
          <tbody>
            {ordered.map((item) => {
              const state = freshness(item, now);
              return (
                <tr key={item.id} className={active?.id === item.id ? styles.selected : ""} onClick={() => setSelectedId(item.id)}>
                  <td><b>{String(item.accountLabel || item.name || ("MT5 " + item.id))}</b></td>
                  <td className={styles.mono}>{String(item.login ?? item.accountNumber ?? item.id)}</td>
                  <td>{String(item.company ?? item.broker ?? "—")}<small>{String(item.server ?? "")}</small></td>
                  <td className={styles.mono}>{formatMoney(item.balance, item.currency)}</td>
                  <td className={styles.mono}>{formatMoney(item.equity, item.currency)}</td>
                  <td className={styles.mono + " " + (numeric(item.floatingProfit) >= 0 ? styles.positive : styles.negative)}>{formatMoney(item.floatingProfit, item.currency)}</td>
                  <td className={styles.mono}>{Array.isArray(item.positions) ? item.positions.length : 0}</td>
                  <td>{item.eaEnabled === true ? "ON" : item.eaEnabled === false ? "OFF" : "—"}</td>
                  <td><AccountStatus value={state} /></td>
                </tr>
              );
            })}
            {!ordered.length ? <tr><td colSpan={9} className={styles.empty}>Belum ada akun MT5 pada sumber admin.</td></tr> : null}
          </tbody>
        </table>
      </div>

      {active ? (
        <section className={styles.detail}>
          <div className={styles.sectionHead}>
            <div><h2>{String(active.accountLabel || active.name || ("MT5 " + active.id))}</h2><p>Detail snapshot akun yang dipilih pada daftar.</p></div>
            <AccountStatus value={freshness(active, now)} />
          </div>
          <div className={styles.detailGrid}>
            {detailRows.map(([label, value]) => <article key={label}><small>{label.toUpperCase()}</small><b>{value}</b></article>)}
          </div>
          <div className={styles.note}>Halaman ini bersifat inventory/read-only. Pengaitan akun ke member, pengaturan EA, dan kontrol sinkronisasi tidak dilakukan dari Account Manager.</div>
        </section>
      ) : null}
      <footer className={styles.footer}>DATA SOURCE <b>ADMIN MT5 → FIRESTORE ACCOUNTS</b></footer>
    </section>
  );
}
