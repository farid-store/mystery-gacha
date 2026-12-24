"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./TradingJournalWorkspace.module.css";

type Row = Record<string, unknown> & { id: string };
type Account = Row & { accountLabel?: string; name?: string; currency?: string; receivedAt?: unknown; updatedAt?: unknown };
type JournalEntry = { tag?: string; rate?: string; note?: string };
type JournalMap = Record<string, JournalEntry>;
type ReadMode = "eco" | "ultra" | "realtime";

const TAGS = ["SnR", "Breakout", "CISD", "OTE", "Fibo", "News", "Revenge", "FOMO", "Lainnya"];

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

function freshness(account: Account | null, now: number) {
  if (!account) return { label: "NO ACCOUNT", tone: "offline" as const };
  const receivedAt = millis(account.receivedAt);
  if (!receivedAt) return { label: "NO SNAPSHOT", tone: "offline" as const };
  const age = Math.max(0, Math.floor((now - receivedAt) / 1000));
  if (age <= 20) return { label: "LIVE", tone: "live" as const };
  if (age <= 60) return { label: "STALE", tone: "stale" as const };
  return { label: "OFFLINE", tone: "offline" as const };
}

function ticketOf(trade: Row): string {
  return String(trade.ticket ?? trade.id);
}

function directionOf(trade: Row): "BUY" | "SELL" | "TRADE" {
  const raw = String(trade.type ?? trade.side ?? trade.action ?? trade.cmd ?? "").toLowerCase();
  if (raw.includes("buy") || raw === "0") return "BUY";
  if (raw.includes("sell") || raw === "1") return "SELL";
  return "TRADE";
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
  }).format(time) + " WIB";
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
    return "$" + value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
}

function readLocalJournal(accountId: string): JournalMap {
  try {
    const value = window.localStorage.getItem("ffx_j_" + accountId);
    const parsed = value ? JSON.parse(value) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as JournalMap : {};
  } catch {
    return {};
  }
}

export default function TradingJournalWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [history, setHistory] = useState<Row[]>([]);
  const [entries, setEntries] = useState<JournalMap>({});
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState("");
  const [syncState, setSyncState] = useState<"loading" | "synced" | "local" | "saving">("loading");
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState<"all" | "win" | "loss">("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [mode, setMode] = useState<ReadMode>("eco");
  const [now, setNow] = useState(Date.now());
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const stored = window.localStorage.getItem("fx_eco");
    if (stored === "realtime" || stored === "ultra" || stored === "eco") setMode(stored);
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
        const response = await fetch("/api/mt5/accounts?tool=trading-journal", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("Akun MT5 tidak dapat dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) {
          setAccounts(Array.isArray(payload.accounts) ? payload.accounts as Account[] : []);
          setError("");
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : "Akun MT5 tidak dapat dimuat.");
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
    void refreshAccounts().then(() => {
      if (!stopped) timer = setTimeout(tick, interval);
    });

    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshAccounts();
    };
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
  const accountStatus = freshness(selectedAccount, now);

  useEffect(() => {
    if (!accountId) {
      setHistory([]);
      setEntries({});
      setDataLoading(!accountsLoading);
      return;
    }

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    setDataLoading(true);
    setError("");
    setEntries(readLocalJournal(accountId));
    setSyncState("loading");

    const historyUrl = "/api/mt5/accounts/" + encodeURIComponent(accountId) + "?part=journal";
    const journalUrl = "/api/mt5/accounts/" + encodeURIComponent(accountId) + "/journal";

    const refreshHistory = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const response = await fetch(historyUrl, { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Riwayat MT5 tidak dapat dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) {
          setHistory(Array.isArray(payload.history) ? payload.history as Row[] : []);
          setError("");
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : "Riwayat MT5 tidak dapat dimuat.");
      } finally {
        busy = false;
        if (!stopped) setDataLoading(false);
      }
    };

    const loadJournal = async () => {
      try {
        const response = await fetch(journalUrl, { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Cloud journal tidak dapat dibaca.");
        const payload = await response.json();
        const remote = payload.entries && typeof payload.entries === "object" ? payload.entries as JournalMap : {};
        if (!stopped) {
          const merged = { ...readLocalJournal(accountId), ...remote };
          setEntries(merged);
          setSyncState("synced");
        }
      } catch {
        if (!stopped) setSyncState("local");
      }
    };

    void Promise.all([refreshHistory(), loadJournal()]);
    const interval = mode === "realtime" ? 30000 : mode === "ultra" ? 300000 : 120000;
    const tick = async () => {
      if (document.visibilityState === "visible") await refreshHistory();
      if (!stopped) timer = setTimeout(tick, interval);
    };
    timer = setTimeout(tick, interval);

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [accountId, mode, reloadKey, accountsLoading]);

  const persistLocal = (next: JournalMap) => {
    setEntries(next);
    if (accountId) {
      try {
        window.localStorage.setItem("ffx_j_" + accountId, JSON.stringify(next));
      } catch {}
    }
  };

  const saveEntry = async (ticket: string, patch: Partial<JournalEntry>) => {
    const nextEntry = { ...(entries[ticket] || {}), ...patch };
    const next = { ...entries, [ticket]: nextEntry };
    persistLocal(next);
    setSyncState("saving");
    try {
      const response = await fetch("/api/mt5/accounts/" + encodeURIComponent(accountId) + "/journal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ ticket, entry: nextEntry }),
      });
      if (!response.ok) throw new Error("Cloud save failed");
      setSyncState("synced");
    } catch {
      setSyncState("local");
    }
  };

  const updateNote = (ticket: string, note: string) => {
    const next = { ...entries, [ticket]: { ...(entries[ticket] || {}), note } };
    persistLocal(next);
  };

  const metrics = useMemo(() => {
    const wins = history.filter((trade) => numeric(trade.netProfit) > 0).length;
    const losses = history.filter((trade) => numeric(trade.netProfit) < 0).length;
    const net = history.reduce((sum, trade) => sum + numeric(trade.netProfit), 0);
    const tagged = history.filter((trade) => {
      const entry = entries[ticketOf(trade)];
      return Boolean(entry && (entry.tag || entry.rate || entry.note));
    }).length;
    return { wins, losses, net, tagged, count: history.length, winRate: history.length ? wins / history.length * 100 : 0 };
  }, [history, entries]);

  const visibleTrades = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return history.filter((trade) => {
      const ticket = ticketOf(trade);
      const entry = entries[ticket] || {};
      const pnl = numeric(trade.netProfit);
      if (resultFilter === "win" && pnl <= 0) return false;
      if (resultFilter === "loss" && pnl >= 0) return false;
      if (tagFilter !== "all" && entry.tag !== tagFilter) return false;
      if (needle) {
        const haystack = [trade.symbol, trade.ticket, trade.type, entry.tag, entry.note]
          .map((value) => String(value ?? "")).join(" ").toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [history, entries, query, resultFilter, tagFilter]);

  if (authLoading || accountsLoading && !accounts.length) {
    return <div className={styles.loading}><span className={styles.loader} />Menghubungkan ke sumber akun MT5…</div>;
  }

  return (
    <section className={styles.workspace + " gb-trading-journal-workspace"}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>EXECUTION REVIEW <span /> ACCOUNT JOURNAL</div>
          <h1>Trading Journal</h1>
          <p>Evaluasi setup dan kualitas eksekusi berdasarkan histori transaksi MT5 yang tercatat.</p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.syncPill + " " + styles[syncState]}>
            <i />{syncState === "saving" ? "Menyimpan" : syncState === "synced" ? "Tersinkron" : syncState === "local" ? "Mode lokal" : "Sinkronisasi"}
          </span>
          <button type="button" className={styles.refresh} onClick={() => setReloadKey((value) => value + 1)}>Refresh data</button>
        </div>
      </header>

      <div className={styles.accountBar}>
        <div className={styles.accountIdentity}>
          <span className={styles.accountMark}>GB</span>
          <div><small>SUMBER ADMIN MT5</small><strong>{accountLabel}</strong><span>ID akun: {accountId || "—"}</span></div>
        </div>
        <span className={styles.status + " " + styles[accountStatus.tone]}><i />{accountStatus.label}</span>
      </div>

      {error ? <div className={styles.error}>{error}</div> : null}

      <div className={styles.metrics}>
        <article><small>TRANSAKSI DITAMPILKAN</small><strong>{metrics.count.toLocaleString("id-ID")}</strong><span>80 histori terbaru</span></article>
        <article><small>WIN RATE</small><strong>{metrics.winRate.toFixed(1)}%</strong><span>{metrics.wins} win · {metrics.losses} loss</span></article>
        <article><small>NET P/L</small><strong className={metrics.net >= 0 ? styles.positive : styles.negative}>{formatMoney(metrics.net, selectedAccount?.currency)}</strong><span>Akumulasi histori yang ditampilkan</span></article>
        <article><small>JOURNAL TERISI</small><strong>{metrics.tagged} <em>/ {metrics.count}</em></strong><span>Tag, rating, atau catatan</span></article>
      </div>

      <div className={styles.sectionHead}>
        <div><h2>Trade history</h2><p>Tambahkan tag setup, rating eksekusi, dan catatan untuk setiap transaksi.</p></div>
        <span className={styles.coverage}>{metrics.count ? Math.round(metrics.tagged / metrics.count * 100) : 0}% terdokumentasi</span>
      </div>

      <div className={styles.filters}>
        <label className={styles.search}><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari simbol, ticket, atau catatan…" /></label>
        <select value={resultFilter} onChange={(event) => setResultFilter(event.target.value as "all" | "win" | "loss")} aria-label="Filter hasil trade">
          <option value="all">Semua hasil</option><option value="win">Profit</option><option value="loss">Loss</option>
        </select>
        <select value={tagFilter} onChange={(event) => setTagFilter(event.target.value)} aria-label="Filter tag setup">
          <option value="all">Semua setup</option>{TAGS.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
        </select>
      </div>

      <div className={styles.listHeader}><span>TRANSAKSI</span><span>HASIL</span><span>SETUP</span><span>RATING</span><span>CATATAN</span></div>
      <div className={styles.tradeList}>
        {dataLoading && !history.length ? (
          <div className={styles.empty}><span className={styles.loader} /><strong>Memuat histori transaksi</strong><small>Mengambil catatan terbaru dari sumber MT5 admin.</small></div>
        ) : !visibleTrades.length ? (
          <div className={styles.empty}><strong>{history.length ? "Tidak ada transaksi yang cocok" : "Belum ada histori transaksi"}</strong><small>{history.length ? "Ubah kata kunci atau filter untuk melihat transaksi lain." : "Histori akan tampil setelah akun MT5 mengirim data transaksi tertutup."}</small></div>
        ) : visibleTrades.map((trade) => {
          const ticket = ticketOf(trade);
          const entry = entries[ticket] || {};
          const pnl = numeric(trade.netProfit);
          const direction = directionOf(trade);
          const time = trade.closeTime ?? trade.openTime;
          return (
            <article className={styles.tradeRow} key={ticket}>
              <div className={styles.tradeIdentity}>
                <div className={styles.tradeTop}><strong>{String(trade.symbol || "—")}</strong><span className={styles.direction + " " + (direction === "BUY" ? styles.buy : direction === "SELL" ? styles.sell : "")}>{direction}</span></div>
                <small>#{ticket} <span>·</span> {formatDate(time)}</small>
                <small>{numeric(trade.volume).toLocaleString("id-ID", { maximumFractionDigits: 2 })} lot</small>
              </div>
              <div className={styles.resultCell}>
                <strong className={pnl >= 0 ? styles.positive : styles.negative}>{formatMoney(pnl, selectedAccount?.currency)}</strong>
                <small>{pnl > 0 ? "PROFIT" : pnl < 0 ? "LOSS" : "BREAK EVEN"}</small>
              </div>
              <div className={styles.fieldCell}>
                <label className={styles.mobileLabel}>SETUP</label>
                <select value={entry.tag || ""} onChange={(event) => void saveEntry(ticket, { tag: event.target.value })}>
                  <option value="">Pilih setup…</option>{TAGS.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                </select>
              </div>
              <div className={styles.ratingCell}>
                <label className={styles.mobileLabel}>RATING</label>
                <select value={entry.rate || ""} onChange={(event) => void saveEntry(ticket, { rate: event.target.value })} aria-label={"Rating transaksi " + ticket}>
                  <option value="">—</option>{[1, 2, 3, 4, 5].map((rate) => <option key={rate} value={String(rate)}>{rate} / 5</option>)}
                </select>
              </div>
              <div className={styles.noteCell}>
                <label className={styles.mobileLabel}>CATATAN</label>
                <input value={entry.note || ""} onChange={(event) => updateNote(ticket, event.target.value)} onBlur={() => void saveEntry(ticket, { note: entries[ticket]?.note || "" })} placeholder="Alasan entry, disiplin, evaluasi…" maxLength={500} />
              </div>
            </article>
          );
        })}
      </div>
      <footer className={styles.footerNote}>
        <span>DATA SOURCE <b>MT5 ADMIN → SERVER API</b></span>
        <span>Catatan disimpan di akun Firestore yang sama; cache lokal dipertahankan sebagai fallback.</span>
      </footer>
    </section>
  );
}
