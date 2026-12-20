"use client";

import { useEffect, useMemo, useState } from "react";
import { Timestamp } from "firebase/firestore";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./AccountDashboard.module.css";

type Row = Record<string, any> & { id: string };
type ReadMode = "eco" | "ultra" | "realtime";
type DashboardData = {
  history: Row[];
  curve: Row[];
  dailyPnl: Row[];
  curveMeta?: { totalPointsScanned?: number; chartPoints?: number; complete?: boolean; firstTs?: any; lastTs?: any };
  balanceMeta?: { source?: string; totalHistory?: number; scannedHistory?: number; dailyTradeCount?: number; days?: number; complete?: boolean; firstDate?: string | null; lastDate?: string | null; anchor?: string };
  commands: Row[];
};
type CurveRange = "7d" | "30d" | "90d" | "1y" | "all";

const EMPTY_DATA: DashboardData = {
  history: [],
  curve: [],
  dailyPnl: [],
  curveMeta: undefined,
  balanceMeta: undefined,
  commands: [],
};

function numeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function millis(value: any): number {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  if (value && typeof value.seconds === "number") return value.seconds * 1000;
  if (value && typeof value._seconds === "number") return value._seconds * 1000;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value < 100000000000 ? value * 1000 : value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function rowsFromSnapshot(snapshot: any): Row[] {
  return snapshot.docs.map((item: any) => ({ id: item.id, ...item.data() }));
}

function dashboardCacheKey(kind: "history" | "curve" | "dailyPnl", accountId: string) {
  return "gb_ad_v3_" + kind + "_" + accountId;
}

function curveMetaCacheKey(accountId: string) {
  return "gb_ad_v3_curve_meta_" + accountId;
}

function readCurveMetaCache(accountId: string) {
  try {
    const raw = window.localStorage.getItem(curveMetaCacheKey(accountId));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    return parsed?.version === 2 && parsed.meta ? parsed.meta : undefined;
  } catch {
    return undefined;
  }
}

function writeCurveMetaCache(accountId: string, meta: DashboardData["curveMeta"]) {
  try {
    if (meta) window.localStorage.setItem(curveMetaCacheKey(accountId), JSON.stringify({ version: 2, meta }));
  } catch {}
}

function restoreTimestamp(value: any) {
  if (value && typeof value.seconds === "number") {
    return Timestamp.fromMillis(value.seconds * 1000 + (Number(value.nanoseconds ?? 0) / 1000000));
  }
  return value;
}

function readDashboardCache(kind: "history" | "curve" | "dailyPnl", accountId: string, timeField: string): Row[] {
  try {
    const raw = window.localStorage.getItem(dashboardCacheKey(kind, accountId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 1 || !Array.isArray(parsed.rows)) return [];
    return parsed.rows.map((row: Row) => ({ ...row, [timeField]: restoreTimestamp(row[timeField]) }));
  } catch {
    return [];
  }
}

function writeDashboardCache(kind: "history" | "curve" | "dailyPnl", accountId: string, rows: Row[]) {
  try {
    window.localStorage.setItem(dashboardCacheKey(kind, accountId), JSON.stringify({ version: 1, rows }));
  } catch {}
}

function readMode(): ReadMode {
  try {
    const value = window.localStorage.getItem("fx_eco");
    if (value === "ultra" || value === "realtime" || value === "eco") return value;
  } catch {}
  return "eco";
}

function pollingIntervals(mode: ReadMode) {
  if (mode === "ultra") return { account: 90000, accounts: 300000, slow: 300000 };
  return { account: 30000, accounts: 120000, slow: 120000 };
}

function chooseAccount(accounts: Row[], _mode: ReadMode): Row | null {
  if (!accounts.length) return null;
  const now = Date.now();
  return [...accounts].sort((a, b) => {
    // Use the same heartbeat timestamp and thresholds as the visible status.
    const aReceived = millis(a.receivedAt);
    const bReceived = millis(b.receivedAt);
    const aAge = aReceived > 0 ? Math.max(0, now - aReceived) : Number.POSITIVE_INFINITY;
    const bAge = bReceived > 0 ? Math.max(0, now - bReceived) : Number.POSITIVE_INFINITY;

    // Tier 1: LIVE (snapshot received within the last 20 seconds).
    const aLive = aAge <= 20_000;
    const bLive = bAge <= 20_000;
    if (aLive !== bLive) return aLive ? -1 : 1;

    // Tier 2: recently disconnected (21–60 seconds).
    const aRecentlyOffline = aAge > 20_000 && aAge <= 60_000;
    const bRecentlyOffline = bAge > 20_000 && bAge <= 60_000;
    if (aRecentlyOffline !== bRecentlyOffline) return aRecentlyOffline ? -1 : 1;

    // Within the same tier, prefer the account whose last heartbeat is newest.
    if (aReceived !== bReceived) return bReceived - aReceived;

    const aUpdated = millis(a.updatedAt);
    const bUpdated = millis(b.updatedAt);
    if (aUpdated !== bUpdated) return bUpdated - aUpdated;
    return a.id.localeCompare(b.id);
  })[0];
}

function displayName(account: Row | null) {
  if (!account) return "Akun belum tersedia";
  return String(account.accountLabel || account.name || ("MT5 " + account.id));
}

function formatMoney(value: number | null, currency = "") {
  if (value === null) return "—";
  if (!/^[A-Z]{3}$/.test(currency)) {
    return value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  }
  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  }
}

function formatNumber(value: number | null, digits = 2) {
  if (value === null) return "—";
  return value.toLocaleString("id-ID", { maximumFractionDigits: digits });
}

function formatDate(value: any) {
  const time = millis(value);
  if (!time) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(time) + " WIB";
}

function accountFreshness(account: Row | null, now: number) {
  if (!account) return { label: "NO ACCOUNT", tone: "offline" as const, age: null as number | null };
  const receivedAt = millis(account.receivedAt);
  if (!receivedAt) return { label: "NO SNAPSHOT", tone: "offline" as const, age: null as number | null };
  const age = Math.max(0, Math.floor((now - receivedAt) / 1000));
  if (age <= 20) return { label: "LIVE", tone: "live" as const, age };
  if (age <= 60) return { label: "STALE", tone: "stale" as const, age };
  return { label: "OFFLINE", tone: "offline" as const, age };
}

function accountValue(account: Row | null, key: string): number | null {
  if (!account) return null;
  const nested = account.account && typeof account.account === "object" ? account.account : {};
  return numeric(account[key] ?? nested[key]);
}

function balanceValue(account: Row | null, lastCurve: Row | undefined): number | null {
  const balance = accountValue(account, "balance");
  if (balance !== null) return balance;
  const equity = accountValue(account, "equity");
  const floating = accountValue(account, "floatingProfit");
  if (equity !== null && floating !== null) return equity - floating;
  return numeric(lastCurve?.balance);
}

function calculateStats(history: Row[], fallback: Record<string, any> | undefined) {
  if (!history.length) return fallback ?? null;
  const closed = history.filter((row) => numeric(row.netProfit) !== null);
  const wins = closed.filter((row) => Number(row.netProfit) > 0);
  const losses = closed.filter((row) => Number(row.netProfit) < 0);
  const grossWin = wins.reduce((sum, row) => sum + Number(row.netProfit), 0);
  const grossLoss = Math.abs(losses.reduce((sum, row) => sum + Number(row.netProfit), 0));
  const net = closed.reduce((sum, row) => sum + Number(row.netProfit), 0);
  const durations = closed.map((row) => numeric(row.durationSec)).filter((v): v is number => v !== null);
  return {
    trades: closed.length,
    wins: wins.length,
    losses: losses.length,
    winRate: closed.length ? (wins.length / closed.length) * 100 : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Number.POSITIVE_INFINITY : null,
    netProfit: net,
    grossWin,
    grossLoss,
    averageWin: wins.length ? grossWin / wins.length : null,
    averageLoss: losses.length ? grossLoss / losses.length : null,
    averageDuration: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null,
    volume: closed.reduce((sum, row) => sum + (numeric(row.volume) ?? 0), 0),
    _source: "history",
  };
}

function listValue(value: unknown): Row[] {
  if (Array.isArray(value)) return value.map((item, index) => ({
    id: String(item?.ticket ?? item?.id ?? index),
    ...(item && typeof item === "object" ? item : { value: item }),
  }));
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, any>).map(([id, item]) => ({
      id,
      ...(item && typeof item === "object" ? item : { value: item }),
    }));
  }
  return [];
}

function mergeRows(existing: Row[], incoming: Row[], field: string, direction: "asc" | "desc", cap: number) {
  const map = new Map<string, Row>();
  existing.forEach((row) => map.set(row.id, row));
  incoming.forEach((row) => map.set(row.id, { ...(map.get(row.id) ?? {}), ...row }));
  return [...map.values()]
    .sort((a, b) => {
      const delta = millis(a[field]) - millis(b[field]);
      return direction === "asc" ? delta : -delta;
    })
    .slice(direction === "asc" ? -cap : 0, direction === "asc" ? undefined : cap);
}

function chartPoints(points: Row[], field: "balance" | "equity", min: number, max: number, startTs: number, endTs: number) {
  const values = points.map((point) => ({ value: numeric(point[field]), time: millis(point.ts) }));
  if (values.filter((point) => point.value !== null && point.time > 0).length < 2) return "";
  const range = max - min || 1;
  const timeRange = Math.max(1, endTs - startTs);
  return values.map(({ value, time }) => {
    if (value === null || !time) return null;
    const x = ((time - startTs) / timeRange) * 1000;
    const y = 135 - ((value - min) / range) * 110;
    return x.toFixed(1) + "," + y.toFixed(1);
  }).filter(Boolean).join(" ");
}

function buildBalanceCurve(history: Row[], currentBalance: number | null, startingBalance: number | null): Row[] {
  const trades = history
    .filter((row) => millis(row.closeTime) > 0 && numeric(row.netProfit) !== null)
    .sort((a, b) => millis(a.closeTime) - millis(b.closeTime) || a.id.localeCompare(b.id));
  if (!trades.length) return [];

  const totalNetProfit = trades.reduce((sum, trade) => sum + (numeric(trade.netProfit) ?? 0), 0);
  // Prefer the MT5 initial balance. If it is unavailable, infer the opening
  // balance from the current balance and the complete recorded trade P/L.
  const validStartingBalance = startingBalance !== null && startingBalance > 0 ? startingBalance : null;
  const anchor = validStartingBalance ?? (currentBalance !== null ? currentBalance - totalNetProfit : null);
  if (anchor === null) return [];

  let running = anchor;
  const points: Row[] = [{
    id: "balance-start",
    ts: millis(trades[0].closeTime) - 1,
    balance: anchor,
    kind: "transaction-start",
  }];

  for (const trade of trades) {
    const pnl = numeric(trade.netProfit) ?? 0;
    running += pnl;
    points.push({
      id: "balance-trade-" + trade.id,
      ts: millis(trade.closeTime),
      balance: running,
      pnl,
      ticket: trade.ticket ?? trade.id,
      symbol: trade.symbol ?? "",
      kind: "closed-trade",
    });
  }
  return points;
}

function rangeDuration(range: CurveRange) {
  if (range === "7d") return 7 * 86400000;
  if (range === "30d") return 30 * 86400000;
  if (range === "90d") return 90 * 86400000;
  if (range === "1y") return 365 * 86400000;
  return null;
}

function formatAccountAge(createdAt: any, now: number) {
  const started = millis(createdAt);
  if (!started) return "—";
  const days = Math.max(0, Math.floor((now - started) / 86400000));
  if (days < 1) return "Hari pertama";
  if (days < 30) return days + " hari";
  const months = Math.floor(days / 30);
  const years = Math.floor(months / 12);
  return years > 0 ? years + " thn " + (months % 12) + " bln" : months + " bulan";
}


export default function AccountDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<ReadMode>("eco");
  const [accounts, setAccounts] = useState<Row[]>([]);
  const [account, setAccount] = useState<Row | null>(null);
  const [accountId, setAccountId] = useState("");
  const [data, setData] = useState<DashboardData>(EMPTY_DATA);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [curveRange, setCurveRange] = useState<CurveRange>("all");

  useEffect(() => {
    setMode(readMode());
    const clock = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(clock);
  }, []);

  const selectedAccount = useMemo(() => chooseAccount(accounts, mode), [accounts, mode, now]);
  useEffect(() => {
    if (!selectedAccount) {
      setAccountId("");
      return;
    }
    setAccountId(selectedAccount.id);
    try {
      window.localStorage.setItem("faridfx_last_account", selectedAccount.id);
    } catch {}
  }, [selectedAccount]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setAccounts([]);
      setAccountsLoading(false);
      return;
    }

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    setAccountsLoading(true);
    setError("");

    const refreshAccounts = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5/accounts", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("MT5 account API returned " + response.status);
        const payload = await response.json();
        if (!stopped) {
          setAccounts(Array.isArray(payload.accounts) ? payload.accounts : []);
          setError("");
        }
      } catch (cause) {
        console.error("[Account Dashboard] Server-to-server account request failed:", cause);
        if (!stopped) setError("Tidak dapat membaca daftar akun MT5 dari server sumber.");
      } finally {
        busy = false;
        if (!stopped) setAccountsLoading(false);
      }
    };

    const interval = mode === "realtime" ? 5000 : pollingIntervals(mode).accounts;
    const tick = async () => {
      if (document.visibilityState === "visible") await refreshAccounts();
      if (!stopped) timer = setTimeout(tick, interval);
    };
    void refreshAccounts();
    timer = setTimeout(tick, interval);

    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshAccounts();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user, authLoading, mode]);

  useEffect(() => {
    if (!user || authLoading || !accountId) {
      setAccount(null);
      setData(EMPTY_DATA);
      setDataLoading(!authLoading && Boolean(user));
      return;
    }

    let stopped = false;
    let accountTimer: ReturnType<typeof setTimeout> | undefined;
    let slowTimer: ReturnType<typeof setTimeout> | undefined;
    let accountBusy = false;
    let slowBusy = false;
    let cache: DashboardData = {
      history: readDashboardCache("history", accountId, "closeTime"),
      curve: readDashboardCache("curve", accountId, "ts"),
      dailyPnl: readDashboardCache("dailyPnl", accountId, "date"),
      curveMeta: readCurveMetaCache(accountId),
      balanceMeta: undefined,
      commands: [],
    };
    const accountUrl = "/api/mt5/accounts/" + encodeURIComponent(accountId);
    const intervals = mode === "realtime"
      ? { account: 5000, slow: 15000 }
      : pollingIntervals(mode);

    setDataLoading(true);
    setError("");
    setAccount(null);
    setData(cache.history.length || cache.curve.length || cache.dailyPnl.length
      ? { history: cache.history, curve: cache.curve, dailyPnl: cache.dailyPnl, curveMeta: cache.curveMeta, balanceMeta: cache.balanceMeta, commands: [] }
      : EMPTY_DATA);

    const refreshAccount = async () => {
      if (accountBusy || stopped) return;
      accountBusy = true;
      try {
        const response = await fetch(accountUrl + "?part=snapshot", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("MT5 snapshot API returned " + response.status);
        const payload = await response.json();
        if (!stopped) setAccount(payload.account ?? null);
      } catch (cause) {
        console.error("[Account Dashboard] Server-to-server snapshot request failed:", cause);
        if (!stopped) setError("Snapshot akun tidak dapat dimuat dari server sumber.");
      } finally {
        accountBusy = false;
      }
    };

    const refreshSlow = async () => {
      if (slowBusy || stopped) return;
      slowBusy = true;
      try {
        const useIncremental = Boolean(cache.curve.length && cache.curveMeta);
        const response = await fetch(accountUrl + (useIncremental ? "?part=incremental" : ""), {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("MT5 history API returned " + response.status);
        const payload = await response.json();
        const incomingHistory = Array.isArray(payload.history) ? payload.history : [];
        const history = useIncremental
          ? mergeRows(cache.history, incomingHistory, "closeTime", "desc", Math.max(50000, cache.history.length + incomingHistory.length))
          : incomingHistory;
        const incomingCurve = Array.isArray(payload.curve) ? payload.curve : [];
        const curve = useIncremental
          ? mergeRows(cache.curve, incomingCurve, "ts", "asc", 50000)
          : incomingCurve;
        const incomingDailyPnl = Array.isArray(payload.dailyPnl) ? payload.dailyPnl : [];
        const dailyPnl = useIncremental
          ? mergeRows(cache.dailyPnl, incomingDailyPnl, "date", "asc", 50000)
          : incomingDailyPnl;
        const commands = Array.isArray(payload.commands) ? payload.commands : [];
        const curveMeta = useIncremental
          ? {
              ...cache.curveMeta,
              chartPoints: curve.length,
              lastTs: incomingCurve.length ? incomingCurve[incomingCurve.length - 1].ts : cache.curveMeta?.lastTs,
            }
          : (payload.curveMeta && typeof payload.curveMeta === "object" ? payload.curveMeta : undefined);
        const balanceMeta = useIncremental
          ? cache.balanceMeta
          : (payload.balanceMeta && typeof payload.balanceMeta === "object" ? payload.balanceMeta : undefined);
        cache = { history, curve, dailyPnl, curveMeta, balanceMeta, commands };
        writeDashboardCache("history", accountId, history);
        writeDashboardCache("curve", accountId, curve);
        writeDashboardCache("dailyPnl", accountId, dailyPnl);
        writeCurveMetaCache(accountId, curveMeta);
        if (!stopped) {
          setData(cache);
          setDataLoading(false);
        }
      } catch (cause) {
        console.error("[Account Dashboard] Server-to-server history request failed:", cause);
        if (!stopped) {
          setError("Sebagian data akun gagal dimuat dari server sumber.");
          setDataLoading(false);
        }
      } finally {
        slowBusy = false;
      }
    };

    const pollAccount = async () => {
      if (document.visibilityState === "visible") await refreshAccount();
      if (!stopped) accountTimer = setTimeout(pollAccount, intervals.account);
    };
    const pollSlow = async () => {
      if (document.visibilityState === "visible") await refreshSlow();
      if (!stopped) slowTimer = setTimeout(pollSlow, intervals.slow);
    };

    void refreshAccount();
    void refreshSlow();
    accountTimer = setTimeout(pollAccount, intervals.account);
    slowTimer = setTimeout(pollSlow, intervals.slow);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshAccount();
        void refreshSlow();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      if (accountTimer) clearTimeout(accountTimer);
      if (slowTimer) clearTimeout(slowTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user, authLoading, accountId, mode]);

  const freshness = accountFreshness(account, now);
  const currency = String(account?.currency || "");
  const balance = balanceValue(account, data.curve[data.curve.length - 1]);
  const equity = accountValue(account, "equity");
  const floating = accountValue(account, "floatingProfit");
  const margin = accountValue(account, "margin");
  const marginFree = accountValue(account, "marginFree");
  const marginLevel = accountValue(account, "marginLevel");
  const positions = listValue(account?.positions);
  const pendingOrders = listValue(account?.pendingOrders);
  const stats = calculateStats(data.history, account?.stats);
  const rangeMs = rangeDuration(curveRange);
  const reconstructedBalanceCurve = buildBalanceCurve(data.history, balance, numeric(account?.startingBalance));
  const rangedCurve = rangeMs === null
    ? data.curve
    : data.curve.filter((point) => millis(point.ts) >= now - rangeMs);
  const rangedBalanceCurve = rangeMs === null
    ? reconstructedBalanceCurve
    : reconstructedBalanceCurve.filter((point) => millis(point.ts) >= now - rangeMs);
  const chartValues = [
    ...rangedCurve.flatMap((point) => [numeric(point.balance), numeric(point.equity)]),
    ...rangedBalanceCurve.map((point) => numeric(point.balance)),
  ].filter((value): value is number => value !== null);
  const chartMin = chartValues.length ? Math.min(...chartValues) : 0;
  const chartMax = chartValues.length ? Math.max(...chartValues) : 1;
  const chartTimes = [...rangedCurve, ...rangedBalanceCurve].map((point) => millis(point.ts)).filter((value) => value > 0);
  const chartStart = chartTimes.length ? Math.min(...chartTimes) : now - (rangeMs ?? 86400000);
  const chartEnd = Math.max(now, chartTimes.length ? Math.max(...chartTimes) : now);
  const balanceCurve = chartPoints(rangedBalanceCurve, "balance", chartMin, chartMax, chartStart, chartEnd);
  const equityCurve = chartPoints(rangedCurve, "equity", chartMin, chartMax, chartStart, chartEnd);
  const hasCurve = Boolean(balanceCurve || equityCurve);
  const initialBalance = numeric(account?.startingBalance);
  const balanceChange = initialBalance !== null && balance !== null ? balance - initialBalance : null;
  const balanceChangePct = initialBalance !== null && initialBalance > 0 && balanceChange !== null
    ? (balanceChange / initialBalance) * 100
    : null;
  const accountAge = formatAccountAge(account?.createdAt, now);
  const recentTrades = data.history.slice(0, 6);
  const recentCommands = data.commands.slice(0, 4);
  const selected = accounts.find((item) => item.id === accountId) ?? selectedAccount;
  const fingerprint = account
    ? [account.login ?? account.id, account.server ?? "", account.company ?? "", account.currency ?? "", account.leverage ?? "", account.eaVersion ?? ""].join(" | ")
    : "Menunggu snapshot akun";

  if (authLoading || accountsLoading) {
    return (
      <div className={styles.loadingPage}>
        <span className={styles.loadingMark} />
        <span>Menyiapkan Account Dashboard...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className={styles.loadingPage}>
        <h1>Login diperlukan</h1>
        <p>Silakan masuk kembali untuk membuka Account Dashboard.</p>
      </div>
    );
  }

  return (
    <div className={styles.dashboard}>
      <div className={styles.heading}>
        <div>
          <div className={styles.eyebrow}>GOLDEN BREAK CAPITAL / ACCOUNT INTELLIGENCE</div>
          <h1>Account Dashboard</h1>
          <p>Ringkasan akun MT5, kondisi modal, performa, dan kesehatan koneksi dalam satu ruang kerja.</p>
        </div>
        <div className={styles.headingMeta}>
          <span className={styles.modeTag}>{mode.toUpperCase()} DATA MODE</span>
          <span className={styles.lastSync}>Last sync: {formatDate(account?.receivedAt)}</span>
        </div>
      </div>

      {error ? <div className={styles.errorBanner}>{error}</div> : null}

      {!accountId && !accountsLoading ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>◎</div>
          <h2>Belum ada akun MT5 terhubung</h2>
          <p>Dashboard akan menampilkan akun secara otomatis setelah data diterima melalui integrasi MT5.</p>
        </div>
      ) : (
        <>
          <section className={styles.accountBar}>
            <div className={styles.accountIdentity}>
              <span className={styles.accountGlyph}>GB</span>
              <div>
                <span className={styles.label}>ACTIVE ACCOUNT</span>
                <strong>{displayName(selected ?? account)}</strong>
                <span className={styles.accountMeta}>
                  {String(account?.login ?? accountId)} · {String(account?.company ?? "Broker belum tersedia")} · {String(account?.server ?? "Server belum tersedia")}
                </span>
              </div>
            </div>
            <div className={styles.connection}>
              <span className={styles.statusDot + " " + styles[freshness.tone]} />
              <div>
                <strong>{freshness.label}</strong>
                <span>{freshness.age === null ? "Belum menerima snapshot" : "Snapshot " + freshness.age + " detik lalu"}</span>
              </div>
            </div>
            <div className={styles.accountFacts}>
              <span>{String(account?.currency || "—")}</span>
              <span>1:{String(account?.leverage ?? "—")}</span>
              <span>EA {String(account?.eaVersion ?? "—")}</span>
            </div>
          </section>

          <section className={styles.kpis}>
            <article className={styles.kpiCard}>
              <span className={styles.label}>BALANCE</span>
              <strong>{formatMoney(balance, currency)}</strong>
              <span className={styles.kpiFoot}>Account balance</span>
            </article>
            <article className={styles.kpiCard}>
              <span className={styles.label}>EQUITY</span>
              <strong>{formatMoney(equity, currency)}</strong>
              <span className={styles.kpiFoot}>Balance + floating result</span>
            </article>
            <article className={styles.kpiCard}>
              <span className={styles.label}>FLOATING P/L</span>
              <strong className={floating !== null && floating < 0 ? styles.negative : styles.positive}>{formatMoney(floating, currency)}</strong>
              <span className={styles.kpiFoot}>{positions.length} open positions</span>
            </article>
            <article className={styles.kpiCard}>
              <span className={styles.label}>FREE MARGIN</span>
              <strong>{formatMoney(marginFree, currency)}</strong>
              <span className={styles.kpiFoot}>Margin used: {formatMoney(margin, currency)}</span>
            </article>
          </section>

          <section className={styles.mainGrid}>
            <article className={styles.panel + " " + styles.performancePanel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.label}>ACCOUNT PERFORMANCE</span>
                  <h2>Lifetime balance & equity</h2>
                </div>
                <span className={styles.panelMeta}>{(rangedBalanceCurve.length + rangedCurve.length).toLocaleString("id-ID")} titik · {curveRange === "all" ? "Lifetime" : curveRange.toUpperCase()}</span>
              </div>
              <div className={styles.lifetimeMetrics}>
                <div><span>INITIAL BALANCE</span><strong>{formatMoney(initialBalance, currency)}</strong></div>
                <div><span>CURRENT BALANCE</span><strong>{formatMoney(balance, currency)}</strong></div>
                <div><span>BALANCE CHANGE</span><strong className={balanceChange !== null && balanceChange < 0 ? styles.negative : styles.positive}>{formatMoney(balanceChange, currency)}{balanceChangePct === null ? "" : " (" + formatNumber(balanceChangePct, 2) + "%)"}</strong></div>
                <div><span>ACCOUNT AGE</span><strong>{accountAge}</strong></div>
              </div>
              <div className={styles.chartToolbar}>
                <div className={styles.chartLegend}><span className={styles.legendBalance} /> Balance <span className={styles.legendEquity} /> Equity</div>
                <div className={styles.rangeButtons}>
                  {(["7d", "30d", "90d", "1y", "all"] as CurveRange[]).map((range) => (
                    <button key={range} type="button" className={curveRange === range ? styles.rangeActive : ""} onClick={() => setCurveRange(range)}>
                      {range === "all" ? "ALL" : range.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              {hasCurve ? (
                <div className={styles.chartWrap}>
                  <svg viewBox="0 0 1000 150" role="img" aria-label="Grafik perjalanan balance dan equity sejak akun dibuat">
                    <defs>
                      <linearGradient id="gbEquityLine" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#d8b76e" stopOpacity=".20" />
                        <stop offset="100%" stopColor="#d8b76e" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {equityCurve ? <polygon points={"0,150 " + equityCurve + " 1000,150"} fill="url(#gbEquityLine)" /> : null}
                    {balanceCurve ? <polyline points={balanceCurve} fill="none" stroke="#91a5bf" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /> : null}
                    {equityCurve ? <polyline points={equityCurve} fill="none" stroke="#d8b76e" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /> : null}
                  </svg>
                </div>
              ) : (
                <div className={styles.chartEmpty}>Belum cukup titik equity curve pada rentang waktu ini.</div>
              )}
              {data.curveMeta?.complete === false ? (
                <span className={styles.sourceNote}>Snapshot equity sangat panjang: pemindaian dibatasi 50.000 titik, sehingga sebagian snapshot lama tidak ditampilkan.</span>
              ) : null}
              {data.balanceMeta?.complete === false ? (
                <span className={styles.sourceNote}>Histori closed trade yang tersedia {Number(data.balanceMeta?.scannedHistory ?? 0).toLocaleString("id-ID")} dari {Number(data.balanceMeta?.totalHistory ?? 0).toLocaleString("id-ID")} record. Kurva balance belum mencakup seluruh histori.</span>
              ) : null}
              <div className={styles.performanceStats}>
                <div><span>NET PROFIT</span><strong>{formatMoney(numeric(stats?.netProfit), currency)}</strong></div>
                <div><span>WIN RATE</span><strong>{stats?.winRate === null || stats?.winRate === undefined ? "—" : formatNumber(numeric(stats.winRate), 1) + "%"}</strong></div>
                <div><span>PROFIT FACTOR</span><strong>{stats?.profitFactor === null || stats?.profitFactor === undefined ? "—" : stats.profitFactor === Number.POSITIVE_INFINITY ? "∞" : formatNumber(numeric(stats.profitFactor), 2)}</strong></div>
                <div><span>CLOSED TRADES</span><strong>{formatNumber(numeric(stats?.trades ?? stats?.totalTrades), 0)}</strong></div>
              </div>
              <span className={styles.sourceNote}>Balance curve dihitung ulang dari setiap closed trade, berurutan dari transaksi pertama sampai transaksi terakhir. Setiap net profit menaikkan kurva dan setiap net loss menurunkannya.</span>
              <span className={styles.sourceNote}>Equity curve memakai snapshot MT5 aktual untuk menampilkan perubahan floating P/L; keduanya memakai sumbu waktu yang sama.</span>
              {stats?._source === "history" ? (
                <span className={styles.sourceNote}>Statistik dan balance curve menggunakan histori transaksi yang dimuat dari ledger akun.</span>
              ) : (
                <span className={styles.sourceNote}>History kosong; statistik memakai snapshot account.stats jika tersedia.</span>
              )}
            </article>

            <article className={styles.panel + " " + styles.healthPanel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.label}>ACCOUNT HEALTH</span>
                  <h2>Risk & connection</h2>
                </div>
                <span className={styles.healthPill + " " + styles[freshness.tone]}>{freshness.label}</span>
              </div>
              <div className={styles.healthRows}>
                <div><span>Margin level</span><strong>{marginLevel === null ? "—" : formatNumber(marginLevel, 2) + "%"}</strong></div>
                <div><span>Daily loss limit</span><strong>{account?.dailyLossLimitPct == null ? "—" : formatNumber(numeric(account.dailyLossLimitPct), 2) + "%"}</strong></div>
                <div><span>Overall loss limit</span><strong>{account?.overallLossLimitPct == null ? "—" : formatNumber(numeric(account.overallLossLimitPct), 2) + "%"}</strong></div>
                <div><span>Risk per position</span><strong>{account?.riskPerPositionPct == null ? "—" : formatNumber(numeric(account.riskPerPositionPct), 2) + "%"}</strong></div>
                <div><span>Data source</span><strong>{String(account?.dataSource ?? "—")}</strong></div>
                <div><span>Webhook received</span><strong>{formatDate(account?.webhookReceivedAt)}</strong></div>
              </div>
              <div className={styles.fingerprint}>
                <span>SNAPSHOT IDENTITY</span>
                <p>{fingerprint}</p>
              </div>
            </article>
          </section>

          <section className={styles.lowerGrid}>
            <article className={styles.panel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.label}>LIVE EXPOSURE</span>
                  <h2>Open positions <span className={styles.count}>{positions.length}</span></h2>
                </div>
                <span className={styles.panelMeta}>{pendingOrders.length} pending orders</span>
              </div>
              <div className={styles.exposureStats}>
                <div><strong>{positions.length.toLocaleString("id-ID")}</strong><span>OPEN POSITIONS</span></div>
                <div><strong>{pendingOrders.length.toLocaleString("id-ID")}</strong><span>PENDING ORDERS</span></div>
              </div>
              <p className={styles.sourceNote}>Jumlah dibaca langsung dari positions dan pendingOrders pada snapshot akun. Rincian per posisi menunggu verifikasi skema nested EA agar field yang ditampilkan tidak ditebak.</p>
            </article>

            <article className={styles.panel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.label}>RECENT ACTIVITY</span>
                  <h2>Closed trades</h2>
                </div>
                <span className={styles.panelMeta}>{data.history.length.toLocaleString("id-ID")} loaded</span>
              </div>
              {recentTrades.length ? (
                <div className={styles.tradeList}>
                  {recentTrades.map((trade) => {
                    const pnl = numeric(trade.netProfit);
                    return (
                      <div className={styles.tradeRow} key={trade.id}>
                        <div>
                          <strong>{String(trade.symbol ?? "Trade")}</strong>
                          <span>{String(trade.type ?? "—")} · {formatDate(trade.closeTime)}</span>
                        </div>
                        <strong className={pnl !== null && pnl < 0 ? styles.negative : styles.positive}>{formatMoney(pnl, currency)}</strong>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.tableEmpty}>Belum ada closed trade pada data yang berhasil dimuat.</div>
              )}
              {recentCommands.length ? (
                <div className={styles.commandBlock}>
                  <span className={styles.label}>LATEST EA COMMAND</span>
                  {recentCommands.slice(0, 2).map((command) => (
                    <div className={styles.commandRow} key={command.id}>
                      <span>{String(command.action ?? "Command")}</span>
                      <strong>{String(command.status ?? "—").toUpperCase()}</strong>
                    </div>
                  ))}
                </div>
              ) : null}
            </article>
          </section>

          <footer className={styles.dataFooter}>
            <span>Source: Firestore account snapshot and account subcollections</span>
            <span>Updated {formatDate(account?.updatedAt)} · {dataLoading ? "Loading data…" : "Data state ready"}</span>
          </footer>
        </>
      )}
    </div>
  );
}
