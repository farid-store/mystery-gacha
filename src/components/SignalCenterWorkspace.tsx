"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./SignalCenterWorkspace.module.css";

type Row = Record<string, any> & { id: string };
type Account = Row & { accountLabel?: string; name?: string; currency?: string; receivedAt?: unknown; updatedAt?: unknown };
type Side = { stage?: string; score?: number; price?: number; entry?: number; sl?: number; tp?: number; rr?: number; f?: string };
type LiveSignal = { tf: string; valid?: boolean; buy?: Side; sell?: Side; bias?: number };
type ReadMode = "eco" | "ultra" | "realtime";

const TIMEFRAMES = ["M1", "M3", "M5", "M15", "M30", "H1"];
const DEFAULT_TIMEFRAMES = ["M5", "M15", "M30", "H1"];

function numeric(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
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

function chooseAccount(accounts: Account[], now: number): Account | null {
  if (!accounts.length) return null;
  return [...accounts].sort((a, b) => {
    const aReceived = millis(a.receivedAt);
    const bReceived = millis(b.receivedAt);
    const aAge = aReceived > 0 ? Math.max(0, now - aReceived) : Number.POSITIVE_INFINITY;
    const bAge = bReceived > 0 ? Math.max(0, now - bReceived) : Number.POSITIVE_INFINITY;
    const aLive = aAge <= 20000;
    const bLive = bAge <= 20000;
    if (aLive !== bLive) return aLive ? -1 : 1;
    const aRecentlyOffline = aAge > 20000 && aAge <= 60000;
    const bRecentlyOffline = bAge > 20000 && bAge <= 60000;
    if (aRecentlyOffline !== bRecentlyOffline) return aRecentlyOffline ? -1 : 1;
    if (aReceived !== bReceived) return bReceived - aReceived;
    const aUpdated = millis(a.updatedAt);
    const bUpdated = millis(b.updatedAt);
    if (aUpdated !== bUpdated) return bUpdated - aUpdated;
    return a.id.localeCompare(b.id);
  })[0];
}

function accountFreshness(account: Account | null, now: number) {
  if (!account) return { label: "NO ACCOUNT", tone: "offline" as const };
  const receivedAt = millis(account.receivedAt);
  if (!receivedAt) return { label: "NO SNAPSHOT", tone: "offline" as const };
  const age = Math.max(0, Math.floor((now - receivedAt) / 1000));
  if (age <= 20) return { label: "LIVE", tone: "live" as const };
  if (age <= 60) return { label: "STALE", tone: "stale" as const };
  return { label: "OFFLINE", tone: "offline" as const };
}

function stageRank(side: Side | undefined): number {
  const stage = String(side?.stage || "none");
  const rank = stage === "trigger" ? 3000 : stage === "watch" ? 2000 : stage === "forming" ? 1000 : 0;
  return rank + numeric(side?.score);
}

function bestSide(signal: LiveSignal): { direction: "BUY" | "SELL"; side: Side } {
  const buy = signal.buy || {};
  const sell = signal.sell || {};
  return stageRank(buy) >= stageRank(sell)
    ? { direction: "BUY", side: buy }
    : { direction: "SELL", side: sell };
}

function stageLabel(stage: string): string {
  if (stage === "trigger") return "TRIGGER";
  if (stage === "watch") return "WATCH";
  if (stage === "forming") return "FORMING";
  return "NO SETUP";
}

function formatMoney(value: number, currency?: string): string {
  const code = String(currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: /^[A-Z]{3}$/.test(code) ? code : "USD",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
}

function formatPrice(value: unknown): string {
  const number = numeric(value);
  return number ? number.toLocaleString("en-US", { maximumFractionDigits: 5 }) : "—";
}

function formatDate(value: unknown): string {
  const time = millis(value);
  if (!time) return "Waktu tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(time) + " WIB";
}

function signalTime(row: Row): number {
  return millis(row.ts ?? row.time ?? row.createdAt);
}

function directionOf(row: Row): "BUY" | "SELL" | "—" {
  const value = String(row.dir ?? row.direction ?? row.type ?? "").toLowerCase();
  if (value.includes("buy") || value === "0") return "BUY";
  if (value.includes("sell") || value === "1") return "SELL";
  return "—";
}

function reasonOf(value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => String(item)).slice(0, 3).join(" · ");
  return String(value ?? "").split(",").filter(Boolean).slice(0, 3).map((item) => item.split("|")[0]).join(" · ");
}

export default function SignalCenterWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountSnapshot, setAccountSnapshot] = useState<Account | null>(null);
  const [signals, setSignals] = useState<Row[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<ReadMode>("eco");
  const [now, setNow] = useState(Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedTimeframes, setSelectedTimeframes] = useState<string[]>(DEFAULT_TIMEFRAMES);
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState<"all" | "tp" | "sl" | "pending">("all");

  useEffect(() => {
    const storedMode = window.localStorage.getItem("fx_eco");
    if (storedMode === "realtime" || storedMode === "ultra" || storedMode === "eco") setMode(storedMode);
    try {
      const storedTfs = JSON.parse(window.localStorage.getItem("fx_sig_tfs") || "null");
      if (Array.isArray(storedTfs)) {
        const safe = storedTfs.filter((value): value is string => TIMEFRAMES.includes(value));
        if (safe.length) setSelectedTimeframes(safe);
      }
    } catch {}
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setAccounts([]);
      setAccountsLoading(false);
      setDataLoading(false);
      setError("Sesi anggota belum aktif. Silakan masuk kembali.");
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    setAccountsLoading(true);
    const refreshAccounts = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5/accounts?tool=signal-center", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("Daftar akun MT5 tidak dapat dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) {
          setAccounts(Array.isArray(payload.accounts) ? payload.accounts as Account[] : []);
          setError("");
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : "Daftar akun MT5 tidak dapat dimuat.");
      } finally {
        busy = false;
        if (!stopped) setAccountsLoading(false);
      }
    };
    const interval = mode === "realtime" ? 5000 : mode === "ultra" ? 300000 : 120000;
    const tick = async () => {
      if (document.visibilityState === "visible") await refreshAccounts();
      if (!stopped) timer = setTimeout(tick, interval);
    };
    void refreshAccounts().then(() => { if (!stopped) timer = setTimeout(tick, interval); });
    const onVisibility = () => { if (document.visibilityState === "visible") void refreshAccounts(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user, authLoading, mode, reloadKey]);

  const selectedAccount = useMemo(() => chooseAccount(accounts, now), [accounts, now]);
  const accountId = selectedAccount?.id ?? "";
  const accountLabel = selectedAccount
    ? String(selectedAccount.accountLabel || selectedAccount.name || ("MT5 " + selectedAccount.id))
    : "Akun MT5 belum tersedia";
  const freshness = accountFreshness(selectedAccount, now);

  useEffect(() => {
    if (!accountId) {
      setAccountSnapshot(null);
      setSignals([]);
      setDataLoading(!accountsLoading);
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    setDataLoading(true);
    setAccountSnapshot(null);
    setSignals([]);
    const endpoint = "/api/mt5/accounts/" + encodeURIComponent(accountId) + "?part=signals";
    const refresh = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const response = await fetch(endpoint, { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Sumber sinyal MT5 tidak dapat dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) {
          setAccountSnapshot(payload.account && typeof payload.account === "object" ? payload.account as Account : null);
          setSignals(Array.isArray(payload.signals) ? payload.signals as Row[] : []);
          setError("");
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : "Sumber sinyal MT5 tidak dapat dimuat.");
      } finally {
        busy = false;
        if (!stopped) setDataLoading(false);
      }
    };
    void refresh();
    const interval = mode === "realtime" ? 30000 : mode === "ultra" ? 300000 : 120000;
    const tick = async () => {
      if (document.visibilityState === "visible") await refresh();
      if (!stopped) timer = setTimeout(tick, interval);
    };
    timer = setTimeout(tick, interval);
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [accountId, mode, reloadKey, accountsLoading]);

  const liveSignals = useMemo(() => {
    const raw = accountSnapshot?.sig;
    return Array.isArray(raw) ? raw as LiveSignal[] : [];
  }, [accountSnapshot]);

  const metrics = useMemo(() => {
    const completed = signals.filter((row) => ["tp", "sl", "timeout"].includes(String(row.res || "").toLowerCase()));
    const wins = completed.filter((row) => String(row.res).toLowerCase() === "tp").length;
    const losses = completed.filter((row) => String(row.res).toLowerCase() === "sl").length;
    const netR = completed.reduce((sum, row) => sum + numeric(row.r), 0);
    const triggers = liveSignals.filter((signal) => signal.valid && bestSide(signal).side.stage === "trigger").length;
    const watches = liveSignals.filter((signal) => signal.valid && bestSide(signal).side.stage === "watch").length;
    return {
      triggers, watches, completed: completed.length, wins, losses,
      winRate: wins + losses ? wins / (wins + losses) * 100 : 0,
      expectancy: completed.length ? netR / completed.length : 0,
    };
  }, [signals, liveSignals]);

  const visibleSignals = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...signals]
      .sort((a, b) => signalTime(b) - signalTime(a))
      .filter((row) => {
        const tf = String(row.tf || "").toUpperCase();
        const result = String(row.res || "").toLowerCase();
        if (selectedTimeframes.length && !selectedTimeframes.includes(tf)) return false;
        if (resultFilter === "tp" && result !== "tp") return false;
        if (resultFilter === "sl" && result !== "sl") return false;
        if (resultFilter === "pending" && result) return false;
        if (needle) {
          const text = [row.tf, row.dir, row.stage, row.score, row.symbol, row.f, row.flags, row.res]
            .map((value) => String(value ?? "")).join(" ").toLowerCase();
          if (!text.includes(needle)) return false;
        }
        return true;
      })
      .slice(0, 250);
  }, [signals, selectedTimeframes, resultFilter, query]);

  const toggleTimeframe = (timeframe: string) => {
    const next = selectedTimeframes.includes(timeframe)
      ? selectedTimeframes.filter((value) => value !== timeframe)
      : [...selectedTimeframes, timeframe];
    setSelectedTimeframes(next);
    try { window.localStorage.setItem("fx_sig_tfs", JSON.stringify(next)); } catch {}
  };

  if (authLoading || accountsLoading && !accounts.length) {
    return <div className={styles.loading}><span className={styles.loader} />Menghubungkan ke sumber akun MT5…</div>;
  }

  return (
    <section className={styles.workspace + " gb-signal-center-workspace"}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>SIGNAL INTELLIGENCE <span /> MT5 LIVE FEED</div>
          <h1>Signal Center</h1>
          <p>Konfluensi multi-timeframe dan outcome tracker langsung dari data EA MT5.</p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.status + " " + styles[freshness.tone]}><i />{freshness.label}</span>
          <button type="button" className={styles.refresh} onClick={() => setReloadKey((value) => value + 1)}>Refresh data</button>
        </div>
      </header>

      <div className={styles.accountBar}>
        <div className={styles.accountIdentity}>
          <span className={styles.accountMark}>GB</span>
          <div><small>SUMBER ADMIN MT5</small><strong>{accountLabel}</strong><span>ID akun: {accountId || "—"}</span></div>
        </div>
        <span className={styles.feedState}><i />{dataLoading ? "Memperbarui feed" : "Snapshot diterima"}</span>
      </div>
      {error ? <div className={styles.error}>{error}</div> : null}

      <div className={styles.metrics}>
        <article><small>LIVE TRIGGER</small><strong>{metrics.triggers}</strong><span>Konfirmasi EA saat ini</span></article>
        <article><small>WATCH SETUP</small><strong>{metrics.watches}</strong><span>Menunggu konfirmasi lanjutan</span></article>
        <article><small>HISTORICAL WIN RATE</small><strong>{metrics.completed ? metrics.winRate.toFixed(1) + "%" : "—"}</strong><span>{metrics.wins} TP · {metrics.losses} SL</span></article>
        <article><small>AVERAGE OUTCOME</small><strong className={metrics.expectancy >= 0 ? styles.positive : styles.negative}>{metrics.completed ? (metrics.expectancy >= 0 ? "+" : "") + metrics.expectancy.toFixed(2) + "R" : "—"}</strong><span>{metrics.completed} sinyal terselesaikan</span></article>
      </div>

      <div className={styles.sectionHead}>
        <div><h2>Live multi-timeframe</h2><p>Nilai berikut berasal dari field sinyal aktif pada snapshot akun MT5.</p></div>
        <span className={styles.feedTag}>EA SNAPSHOT</span>
      </div>
      <div className={styles.liveGrid}>
        {liveSignals.filter((signal) => TIMEFRAMES.includes(String(signal.tf || "").toUpperCase())).sort((a, b) => TIMEFRAMES.indexOf(a.tf) - TIMEFRAMES.indexOf(b.tf)).map((signal) => {
          const selected = bestSide(signal);
          const stage = String(selected.side.stage || "none");
          const score = numeric(selected.side.score);
          const tone = stage === "trigger" ? (selected.direction === "BUY" ? styles.buy : styles.sell) : stage === "watch" ? styles.watch : stage === "forming" ? styles.forming : styles.neutral;
          return (
            <article className={styles.liveCard} key={signal.tf}>
              <div className={styles.liveTop}><span>{signal.tf}</span><em className={tone}>{stageLabel(stage)}</em></div>
              {signal.valid ? (
                <>
                  <div className={styles.liveDirection}><strong className={selected.direction === "BUY" ? styles.positive : styles.negative}>{stage === "none" ? "NEUTRAL" : selected.direction}</strong><b>{stage === "none" ? "—" : score}</b></div>
                  <div className={styles.scoreTrack}><i style={{ width: Math.max(0, Math.min(100, score)) + "%" }} /></div>
                  <div className={styles.levels}>
                    <span><small>ENTRY</small><b>{formatPrice(selected.side.price ?? selected.side.entry)}</b></span>
                    <span><small>STOP LOSS</small><b>{formatPrice(selected.side.sl)}</b></span>
                    <span><small>TAKE PROFIT</small><b>{formatPrice(selected.side.tp)}</b></span>
                  </div>
                  <div className={styles.rr}>R:R <strong>{numeric(selected.side.rr) ? numeric(selected.side.rr).toFixed(2) + "R" : "—"}</strong></div>
                </>
              ) : <div className={styles.invalid}>Indikator timeframe belum siap pada snapshot EA.</div>}
            </article>
          );
        })}
        {!liveSignals.length ? <div className={styles.empty}><strong>Belum ada snapshot sinyal aktif</strong><small>Pastikan EA MT5 mengirim field sinyal pada dokumen akun yang dipilih.</small></div> : null}
      </div>

      <div className={styles.sectionHead + " " + styles.historyHead}>
        <div><h2>Signal outcome history</h2><p>Log evaluasi yang tersimpan dari subkoleksi signals pada akun MT5.</p></div>
        <span className={styles.feedTag}>MAX 250 ROWS</span>
      </div>
      <div className={styles.filters}>
        <div className={styles.timeframes}>
          {TIMEFRAMES.map((timeframe) => <button key={timeframe} type="button" className={selectedTimeframes.includes(timeframe) ? styles.activeTf : ""} onClick={() => toggleTimeframe(timeframe)}>{timeframe}</button>)}
        </div>
        <input className={styles.search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari timeframe, arah, stage, atau alasan…" />
        <select value={resultFilter} onChange={(event) => setResultFilter(event.target.value as "all" | "tp" | "sl" | "pending")} aria-label="Filter outcome">
          <option value="all">Semua outcome</option><option value="tp">Take profit</option><option value="sl">Stop loss</option><option value="pending">Belum selesai</option>
        </select>
      </div>

      <div className={styles.tableWrap}>
        <table>
          <thead><tr><th>WAKTU WIB</th><th>TF</th><th>ARAH</th><th>STAGE</th><th>SKOR</th><th>ENTRY</th><th>SL / TP</th><th>OUTCOME</th><th>HASIL</th><th>KONTEKS / ALASAN</th></tr></thead>
          <tbody>
            {visibleSignals.map((row) => {
              const direction = directionOf(row);
              const result = String(row.res || "").toLowerCase();
              const sideClass = direction === "BUY" ? styles.buy : direction === "SELL" ? styles.sell : "";
              const resultClass = result === "tp" ? styles.positive : result === "sl" ? styles.negative : "";
              return (
                <tr key={row.id}>
                  <td className={styles.dateCell}>{formatDate(row.ts ?? row.time ?? row.createdAt)}</td>
                  <td><b>{String(row.tf || "—")}</b></td>
                  <td><span className={styles.directionTag + " " + sideClass}>{direction}</span></td>
                  <td>{String(row.stage || "—")}</td>
                  <td className={styles.numberCell}>{numeric(row.score) || "—"}</td>
                  <td className={styles.numberCell}>{formatPrice(row.price ?? row.entry)}</td>
                  <td className={styles.numberCell}>{formatPrice(row.sl)} / {formatPrice(row.tp)}</td>
                  <td><span className={styles.outcome + " " + resultClass}>{result ? result.toUpperCase() : "TRACKING"}</span></td>
                  <td className={styles.numberCell + " " + resultClass}>{row.r === undefined ? "—" : (numeric(row.r) >= 0 ? "+" : "") + numeric(row.r).toFixed(2) + "R"}</td>
                  <td className={styles.reasonCell}>{[row.sess, row.reg, reasonOf(row.f ?? row.flags)].filter(Boolean).join(" · ") || "—"}</td>
                </tr>
              );
            })}
            {!visibleSignals.length ? <tr><td colSpan={10} className={styles.emptyCell}>{dataLoading ? "Memuat riwayat sinyal…" : signals.length ? "Tidak ada hasil yang cocok dengan filter." : "Belum ada riwayat sinyal pada akun ini."}</td></tr> : null}
          </tbody>
        </table>
      </div>
      <footer className={styles.footerNote}>
        <span>DATA SOURCE <b>MT5 ADMIN → FIRESTORE → SERVER API</b></span>
        <span>Win rate dihitung dari TP/SL; timeout tidak dihitung sebagai win atau loss.</span>
      </footer>
    </section>
  );
}
