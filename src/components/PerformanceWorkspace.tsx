"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./PerformanceWorkspace.module.css";

type Row = Record<string, any> & { id: string };
type Account = Row & { accountLabel?: string; name?: string; currency?: string; receivedAt?: unknown; updatedAt?: unknown };
type ReadMode = "eco" | "ultra" | "realtime";
type Range = "7d" | "30d" | "90d" | "1y" | "all";
type View = "overview" | "calendar" | "portfolio" | "edge";
type Meta = { totalPointsScanned?: number; chartPoints?: number; complete?: boolean; firstTs?: unknown; lastTs?: unknown; source?: string; totalHistory?: number; scannedHistory?: number; dailyTradeCount?: number; days?: number; firstDate?: string | null; lastDate?: string | null; anchor?: string };
type JournalMap = Record<string, { tag?: string }>;
type Data = { history: Row[]; curve: Row[]; dailyPnl: Row[]; signals: Row[]; journalEntries: JournalMap; curveMeta?: Meta; balanceMeta?: Meta };
type ChartScale = { minX: number; maxX: number; minY: number; maxY: number };

const EMPTY: Data = { history: [], curve: [], dailyPnl: [], signals: [], journalEntries: {} };

function numeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}
function n(value: unknown): number { return numeric(value) ?? 0; }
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
function dateKey(value: unknown): string {
  const time = millis(value);
  return time ? new Date(time).toISOString().slice(0, 10) : "";
}
function formatDate(value: unknown, withTime = true): string {
  const time = millis(value);
  if (!time) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    ...(withTime ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "short", year: "numeric" }),
  }).format(time) + (withTime ? " WIB" : "");
}
function formatMoney(value: number, currency?: string): string {
  const code = String(currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: /^[A-Z]{3}$/.test(code) ? code : "USD", maximumFractionDigits: 2 }).format(value);
  } catch {
    return "$" + value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
}
function formatPct(value: number): string { return value.toFixed(1) + "%"; }
function direction(row: Row): "BUY" | "SELL" | "—" {
  const value = String(row.type ?? row.side ?? row.action ?? "").toLowerCase();
  if (value.includes("buy") || value === "0") return "BUY";
  if (value.includes("sell") || value === "1") return "SELL";
  return "—";
}
function chooseAccount(accounts: Account[], now: number): Account | null {
  if (!accounts.length) return null;
  return [...accounts].sort((a, b) => {
    const ar = millis(a.receivedAt), br = millis(b.receivedAt);
    const aa = ar > 0 ? Math.max(0, now - ar) : Number.POSITIVE_INFINITY;
    const ba = br > 0 ? Math.max(0, now - br) : Number.POSITIVE_INFINITY;
    const al = aa <= 20000, bl = ba <= 20000;
    if (al !== bl) return al ? -1 : 1;
    const ast = aa > 20000 && aa <= 60000, bst = ba > 20000 && ba <= 60000;
    if (ast !== bst) return ast ? -1 : 1;
    if (ar !== br) return br - ar;
    return millis(b.updatedAt) - millis(a.updatedAt);
  })[0];
}
function freshness(account: Account | null, now: number) {
  if (!account) return { label: "NO ACCOUNT", tone: "offline" as const };
  const received = millis(account.receivedAt);
  if (!received) return { label: "NO SNAPSHOT", tone: "offline" as const };
  const age = Math.max(0, (now - received) / 1000);
  if (age <= 20) return { label: "LIVE", tone: "live" as const };
  if (age <= 60) return { label: "STALE", tone: "stale" as const };
  return { label: "OFFLINE", tone: "offline" as const };
}
function cacheKey(accountId: string) { return "gb_perf_v1_" + accountId; }
function readCache(accountId: string): (Data & { loaded?: boolean }) {
  try {
    const raw = window.localStorage.getItem(cacheKey(accountId));
    if (!raw) return { ...EMPTY, loaded: false };
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 1) return { ...EMPTY, loaded: false };
    return {
      history: Array.isArray(parsed.history) ? parsed.history : [],
      curve: Array.isArray(parsed.curve) ? parsed.curve : [],
      dailyPnl: Array.isArray(parsed.dailyPnl) ? parsed.dailyPnl : [],
      signals: Array.isArray(parsed.signals) ? parsed.signals : [],
      journalEntries: parsed.journalEntries && typeof parsed.journalEntries === "object" ? parsed.journalEntries : {},
      curveMeta: parsed.curveMeta,
      balanceMeta: parsed.balanceMeta,
      loaded: true,
    };
  } catch {
    return { ...EMPTY, loaded: false };
  }
}
function writeCache(accountId: string, data: Data) {
  try { window.localStorage.setItem(cacheKey(accountId), JSON.stringify({ version: 1, ...data })); } catch {}
}
function rowKey(row: Row, kind: "history" | "curve" | "dailyPnl"): string {
  if (row.id) return String(row.id);
  if (kind === "history") return String(row.ticket ?? row.id ?? dateKey(row.closeTime));
  if (kind === "curve") return String(row.ts ?? "");
  return String(row.date ?? row.day ?? "");
}
function mergeRows(oldRows: Row[], incoming: Row[], kind: "history" | "curve" | "dailyPnl", limit: number): Row[] {
  const map = new Map<string, Row>();
  oldRows.forEach((row) => map.set(rowKey(row, kind), row));
  incoming.forEach((row) => map.set(rowKey(row, kind), { ...(map.get(rowKey(row, kind)) || {}), ...row }));
  if (kind === "dailyPnl") {
    return [...map.values()].sort((a, b) => String(a.date || "").localeCompare(String(b.date || ""))).slice(0, limit);
  }
  const field = kind === "history" ? "closeTime" : "ts";
  return [...map.values()].sort((a, b) => {
    const av = millis(a[field]), bv = millis(b[field]);
    return av < bv ? (kind === "history" ? 1 : -1) : av > bv ? (kind === "history" ? -1 : 1) : 0;
  }).slice(0, limit);
}
function chartScale(rows: Row[]): ChartScale | null {
  const points = rows.flatMap((row) => {
    const time = millis(row.ts);
    if (!time) return [];
    return [numeric(row.balance), numeric(row.equity)].filter((value): value is number => value !== null).map((value) => ({ x: time, y: value }));
  });
  if (points.length < 2) return null;
  return {
    minX: Math.min(...points.map((point) => point.x)),
    maxX: Math.max(...points.map((point) => point.x)),
    minY: Math.min(...points.map((point) => point.y)),
    maxY: Math.max(...points.map((point) => point.y)),
  };
}
function buildLine(rows: Row[], field: "balance" | "equity", scale: ChartScale | null): string {
  if (!scale) return "";
  const values = rows.map((row) => ({ x: millis(row.ts), y: numeric(row[field]) })).filter((point) => point.x > 0 && point.y !== null) as { x: number; y: number }[];
  if (values.length < 2) return "";
  const spanX = Math.max(1, scale.maxX - scale.minX), spanY = scale.maxY - scale.minY || 1;
  return values.map((point) => {
    const x = 48 + ((point.x - scale.minX) / spanX) * 930;
    const y = 238 - ((point.y - scale.minY) / spanY) * 195;
    return x.toFixed(1) + "," + y.toFixed(1);
  }).join(" ");
}
function percentile(values: number[], fraction: number): number {
  if (!values.length) return 0;
  const sorted = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * fraction)))];
}
function periodDuration(range: Range): number | null {
  if (range === "7d") return 7 * 86400000;
  if (range === "30d") return 30 * 86400000;
  if (range === "90d") return 90 * 86400000;
  if (range === "1y") return 365 * 86400000;
  return null;
}
function tradeStats(rows: Row[]) {
  const wins = rows.filter((row) => n(row.netProfit) > 0);
  const losses = rows.filter((row) => n(row.netProfit) < 0);
  const net = rows.reduce((sum, row) => sum + n(row.netProfit), 0);
  const grossWin = wins.reduce((sum, row) => sum + n(row.netProfit), 0);
  const grossLoss = Math.abs(losses.reduce((sum, row) => sum + n(row.netProfit), 0));
  const totalDuration = rows.reduce((sum, row) => {
    const open = millis(row.openTime), close = millis(row.closeTime);
    return sum + (open && close >= open ? close - open : 0);
  }, 0);
  return {
    count: rows.length, wins: wins.length, losses: losses.length, flats: rows.length - wins.length - losses.length,
    net, winRate: wins.length + losses.length ? wins.length / (wins.length + losses.length) * 100 : 0,
    pf: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? null : 0,
    expectancy: rows.length ? net / rows.length : 0,
    avgWin: wins.length ? grossWin / wins.length : 0,
    avgLoss: losses.length ? grossLoss / losses.length : 0,
    avgDuration: rows.length ? totalDuration / rows.length : 0,
    best: rows.length ? Math.max(...rows.map((row) => n(row.netProfit))) : 0,
    worst: rows.length ? Math.min(...rows.map((row) => n(row.netProfit))) : 0,
    volume: rows.reduce((sum, row) => sum + n(row.volume), 0),
  };
}
function durationLabel(ms: number): string {
  if (!ms) return "—";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return minutes + " menit";
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return hours + " jam " + (minutes % 60) + " m";
  return Math.floor(hours / 24) + " hari " + (hours % 24) + " jam";
}
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export default function PerformanceWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<ReadMode>("eco");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [data, setData] = useState<Data>(EMPTY);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const [range, setRange] = useState<Range>("all");
  const [view, setView] = useState<View>("overview");
  const [month, setMonth] = useState(() => new Date());
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState<"all" | "win" | "loss">("all");
  const [offsetHours, setOffsetHours] = useState(7);
  const [segment, setSegment] = useState<"ses" | "dow" | "dir" | "tag">("ses");

  useEffect(() => {
    const stored = window.localStorage.getItem("fx_eco");
    if (stored === "realtime" || stored === "ultra" || stored === "eco") setMode(stored);
    const storedOffset = Number(window.localStorage.getItem("ffx_off") ?? 7);
    if (storedOffset === 0 || storedOffset === 7) setOffsetHours(storedOffset);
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
        const response = await fetch("/api/mt5/accounts?tool=performance", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Daftar akun MT5 tidak dapat dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) { setAccounts(Array.isArray(payload.accounts) ? payload.accounts as Account[] : []); setError(""); }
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
  const accountLabel = selectedAccount ? String(selectedAccount.accountLabel || selectedAccount.name || ("MT5 " + selectedAccount.id)) : "Akun MT5 belum tersedia";
  const status = freshness(selectedAccount, now);

  useEffect(() => {
    if (!accountId) {
      setData(EMPTY);
      setDataLoading(!accountsLoading);
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    let cache = readCache(accountId);
    setData({ history: cache.history, curve: cache.curve, dailyPnl: cache.dailyPnl, signals: cache.signals, journalEntries: cache.journalEntries, curveMeta: cache.curveMeta, balanceMeta: cache.balanceMeta });
    setDataLoading(!cache.loaded);
    setError("");
    const baseUrl = "/api/mt5/accounts/" + encodeURIComponent(accountId);
    const refresh = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const incremental = Boolean(cache.loaded && (cache.curve.length || cache.history.length || cache.dailyPnl.length));
        const response = await fetch(baseUrl + "?part=" + (incremental ? "performance-incremental" : "performance"), {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("Data performance MT5 tidak dapat dimuat (" + response.status + ").");
        const payload = await response.json();
        const incomingHistory = Array.isArray(payload.history) ? payload.history as Row[] : [];
        const incomingCurve = Array.isArray(payload.curve) ? payload.curve as Row[] : [];
        const incomingDaily = Array.isArray(payload.dailyPnl) ? payload.dailyPnl as Row[] : [];
        const incomingSignals = Array.isArray(payload.signals) ? payload.signals as Row[] : cache.signals;
        const incomingJournal = payload.journalEntries && typeof payload.journalEntries === "object" ? payload.journalEntries as JournalMap : cache.journalEntries;
        const history = incremental ? mergeRows(cache.history, incomingHistory, "history", Number.MAX_SAFE_INTEGER) : incomingHistory;
        const curve = incremental ? mergeRows(cache.curve, incomingCurve, "curve", 50000) : incomingCurve;
        const dailyPnl = incremental ? mergeRows(cache.dailyPnl, incomingDaily, "dailyPnl", 50000) : incomingDaily;
        const curveMeta = incremental
          ? { ...cache.curveMeta, chartPoints: curve.length, lastTs: incomingCurve.length ? incomingCurve[incomingCurve.length - 1].ts : cache.curveMeta?.lastTs }
          : payload.curveMeta;
        const balanceMeta = incremental ? cache.balanceMeta : payload.balanceMeta;
        cache = { history, curve, dailyPnl, signals: incomingSignals, journalEntries: incomingJournal, curveMeta, balanceMeta, loaded: true };
        writeCache(accountId, cache);
        if (!stopped) { setData({ history, curve, dailyPnl, signals: incomingSignals, journalEntries: incomingJournal, curveMeta, balanceMeta }); setDataLoading(false); setError(""); }
      } catch (cause) {
        if (!stopped) { setError(cause instanceof Error ? cause.message : "Data performance gagal dimuat."); setDataLoading(false); }
      } finally {
        busy = false;
      }
    };
    const interval = mode === "realtime" ? 30000 : mode === "ultra" ? 300000 : 120000;
    const tick = async () => {
      if (document.visibilityState === "visible") await refresh();
      if (!stopped) timer = setTimeout(tick, interval);
    };
    void refresh().then(() => { if (!stopped) timer = setTimeout(tick, interval); });
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [accountId, mode, reloadKey, accountsLoading]);

  const stats = useMemo(() => tradeStats(data.history), [data.history]);
  const filteredHistory = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.history.filter((row) => {
      const pnl = n(row.netProfit);
      if (resultFilter === "win" && pnl <= 0) return false;
      if (resultFilter === "loss" && pnl >= 0) return false;
      if (needle && ![row.symbol, row.ticket, row.type, row.comment].map((value) => String(value ?? "")).join(" ").toLowerCase().includes(needle)) return false;
      return true;
    }).slice(0, 100);
  }, [data.history, query, resultFilter]);

  const chartRows = useMemo(() => {
    const duration = periodDuration(range);
    const start = duration ? now - duration : 0;
    return data.curve.filter((row) => millis(row.ts) >= start && millis(row.ts) > 0);
  }, [data.curve, range, now]);
  const sharedScale = useMemo(() => chartScale(chartRows), [chartRows]);
  const balanceLine = useMemo(() => buildLine(chartRows, "balance", sharedScale), [chartRows, sharedScale]);
  const equityLine = useMemo(() => buildLine(chartRows, "equity", sharedScale), [chartRows, sharedScale]);

  const dayMap = useMemo(() => {
    const map = new Map<string, { pnl: number; trades: number; wins: number; losses: number }>();
    data.dailyPnl.forEach((row) => {
      const key = [row.date, row.day, row.id].find(
        (value): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      );
      if (!key) return;
      map.set(key, { pnl: n(row.pnl ?? row.netProfit), trades: n(row.trades), wins: 0, losses: 0 });
    });
    const officialDays = new Set(map.keys());
    data.history.forEach((row) => {
      const key = dateKey(row.closeTime);
      if (!key) return;
      const current = map.get(key) || { pnl: 0, trades: 0, wins: 0, losses: 0 };
      if (n(row.netProfit) > 0) current.wins += 1;
      else if (n(row.netProfit) < 0) current.losses += 1;
      if (!officialDays.has(key)) {
        current.pnl += n(row.netProfit);
        current.trades += 1;
      }
      map.set(key, current);
    });
    return map;
  }, [data.dailyPnl, data.history]);

  const calendarCells = useMemo(() => {
    const year = month.getFullYear(), monthIndex = month.getMonth();
    const firstWeekday = (new Date(Date.UTC(year, monthIndex, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const cells: (number | null)[] = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [month]);

  const monthlyStats = useMemo(() => {
    const prefix = month.getFullYear() + "-" + String(month.getMonth() + 1).padStart(2, "0");
    const days = [...dayMap.entries()].filter(([key]) => key.startsWith(prefix));
    return {
      pnl: days.reduce((sum, [, value]) => sum + value.pnl, 0),
      trades: days.reduce((sum, [, value]) => sum + value.trades, 0),
      wins: days.reduce((sum, [, value]) => sum + value.wins, 0),
      losses: days.reduce((sum, [, value]) => sum + value.losses, 0),
      best: days.length ? Math.max(...days.map(([, value]) => value.pnl)) : 0,
      worst: days.length ? Math.min(...days.map(([, value]) => value.pnl)) : 0,
      days: days.length,
    };
  }, [dayMap, month]);

  const symbolBreakdown = useMemo(() => {
    const map = new Map<string, Row[]>();
    data.history.forEach((row) => {
      const symbol = String(row.symbol || "Unknown");
      const rows = map.get(symbol) || [];
      rows.push(row);
      map.set(symbol, rows);
    });
    return [...map.entries()].map(([symbol, rows]) => ({ symbol, ...tradeStats(rows) }))
      .sort((a, b) => b.net - a.net);
  }, [data.history]);

  const heatmap = useMemo(() => {
    const cells = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ trades: 0, pnl: 0 })));
    data.history.forEach((trade) => {
      const time = millis(trade.openTime) || millis(trade.closeTime);
      if (!time) return;
      const local = new Date(time + offsetHours * 3600000);
      const cell = cells[local.getUTCDay()][local.getUTCHours()];
      cell.trades += 1;
      cell.pnl += n(trade.netProfit);
    });
    const maximum = Math.max(1, ...cells.flat().map((cell) => Math.abs(cell.pnl)));
    return { cells, maximum };
  }, [data.history, offsetHours]);

  const segmentBreakdown = useMemo(() => {
    const groups = new Map<string, Row[]>();
    data.history.forEach((trade) => {
      const time = millis(trade.openTime) || millis(trade.closeTime);
      const utcHour = time ? new Date(time).getUTCHours() : 0;
      const localDate = time ? new Date(time + offsetHours * 3600000) : null;
      let key = "(waktu tidak tersedia)";
      if (segment === "ses") key = utcHour < 7 ? "Asia (00–07 UTC)" : utcHour < 13 ? "London (07–13)" : utcHour < 21 ? "New York (13–21)" : "Late (21–24)";
      if (segment === "dow") key = localDate ? ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][localDate.getUTCDay()] : key;
      if (segment === "dir") key = direction(trade);
      if (segment === "tag") key = data.journalEntries[String(trade.ticket ?? trade.id)]?.tag || "(tanpa tag)";
      const rows = groups.get(key) || [];
      rows.push(trade);
      groups.set(key, rows);
    });
    return [...groups.entries()].map(([key, rows]) => ({ key, ...tradeStats(rows) })).sort((a, b) => b.net - a.net);
  }, [data.history, data.journalEntries, offsetHours, segment]);

  const signalOutcomes = useMemo(() => data.signals.filter((row) =>
    Boolean(row.res) && numeric(row.mfe) !== null && numeric(row.mae) !== null
  ), [data.signals]);
  const scatterInfo = useMemo(() => {
    const maes = signalOutcomes.map((row) => n(row.mae));
    const mfes = signalOutcomes.map((row) => n(row.mfe));
    const maxMae = Math.max(1.2, percentile(maes, 0.97));
    const maxMfe = Math.max(1.5, percentile(mfes, 0.97));
    const winners = signalOutcomes.filter((row) => String(row.res).toLowerCase() === "tp");
    const losers = signalOutcomes.filter((row) => String(row.res).toLowerCase() === "sl");
    const loserAboveOneR = losers.length ? losers.filter((row) => n(row.mfe) >= 1).length / losers.length * 100 : 0;
    return {
      maxMae, maxMfe, winners, losers, loserAboveOneR,
      winnerMae80: winners.length ? percentile(winners.map((row) => n(row.mae)), 0.8) : null,
      loserMfeMedian: losers.length ? percentile(losers.map((row) => n(row.mfe)), 0.5) : null,
    };
  }, [signalOutcomes]);

  const equityDrawdown = useMemo(() => {
    let peak = Number.NEGATIVE_INFINITY, max = 0, current = 0;
    chartRows.forEach((row) => {
      const value = numeric(row.equity) ?? numeric(row.balance);
      if (value === null) return;
      peak = Math.max(peak, value);
      const dd = peak > 0 ? (peak - value) / peak * 100 : 0;
      max = Math.max(max, dd);
      current = dd;
    });
    return { max, current };
  }, [chartRows]);

  const statusMessage = data.balanceMeta?.complete === false
    ? "Agregat harian masih parsial: " + (data.balanceMeta.scannedHistory ?? 0).toLocaleString("id-ID") + " dari " + (data.balanceMeta.totalHistory ?? 0).toLocaleString("id-ID") + " transaksi berhasil dipetakan."
    : dataLoading ? "Menyinkronkan histori, kurva equity, dan agregat harian…" : "";

  if (authLoading || accountsLoading && !accounts.length) {
    return <div className={styles.loading}><span className={styles.loader} />Menghubungkan ke sumber performance MT5…</div>;
  }

  const monthLabel = MONTHS[month.getMonth()] + " " + month.getFullYear();
  const currency = selectedAccount?.currency;

  return (
    <section className={styles.workspace + " gb-performance-workspace"}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>ACCOUNT INTELLIGENCE <span /> PERFORMANCE ANALYTICS</div>
          <h1>Performance</h1>
          <p>Analisis hasil transaksi, kurva equity, kalender P/L, dan segmentasi berdasarkan histori MT5 aktual.</p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.status + " " + styles[status.tone]}><i />{status.label}</span>
          <button type="button" className={styles.refresh} onClick={() => setReloadKey((value) => value + 1)}>Refresh data</button>
        </div>
      </header>

      <div className={styles.accountBar}>
        <div className={styles.accountIdentity}>
          <span className={styles.accountMark}>GB</span>
          <div><small>SUMBER ADMIN MT5</small><strong>{accountLabel}</strong><span>ID akun: {accountId || "—"}</span></div>
        </div>
        <span className={styles.feedState}><i />{dataLoading ? "Memperbarui data" : "Cache + incremental sync"}</span>
      </div>

      {error ? <div className={styles.error}>{error}</div> : null}
      {statusMessage ? <div className={styles.info}>{statusMessage}</div> : null}

      <nav className={styles.views} aria-label="Performance views">
        {([{ id: "overview", label: "Analytics" }, { id: "calendar", label: "Calendar" }, { id: "portfolio", label: "Portfolio" }, { id: "edge", label: "Edge Lab" }] as const).map((item) => (
          <button key={item.id} type="button" className={view === item.id ? styles.activeView : ""} onClick={() => setView(item.id)}>{item.label}</button>
        ))}
      </nav>

      {view === "overview" ? (
        <>
          <div className={styles.metrics}>
            <article><small>CLOSED TRADES</small><strong>{stats.count.toLocaleString("id-ID")}</strong><span>{stats.wins} win · {stats.losses} loss · {stats.flats} flat</span></article>
            <article><small>WIN RATE</small><strong>{stats.count ? formatPct(stats.winRate) : "—"}</strong><span>TP vs SL dari trade tertutup</span></article>
            <article><small>NET P/L</small><strong className={stats.net >= 0 ? styles.positive : styles.negative}>{formatMoney(stats.net, currency)}</strong><span>Akumulasi netProfit tersimpan</span></article>
            <article><small>PROFIT FACTOR</small><strong>{stats.pf === null ? "∞" : stats.count ? stats.pf.toFixed(2) : "—"}</strong><span>Gross profit ÷ gross loss</span></article>
          </div>
          <div className={styles.secondaryMetrics}>
            <article><small>EXPECTANCY / TRADE</small><strong className={stats.expectancy >= 0 ? styles.positive : styles.negative}>{formatMoney(stats.expectancy, currency)}</strong></article>
            <article><small>AVERAGE WIN</small><strong className={styles.positive}>{formatMoney(stats.avgWin, currency)}</strong></article>
            <article><small>AVERAGE LOSS</small><strong className={styles.negative}>{formatMoney(stats.avgLoss, currency)}</strong></article>
            <article><small>AVERAGE DURATION</small><strong>{durationLabel(stats.avgDuration)}</strong></article>
            <article><small>BEST TRADE</small><strong className={styles.positive}>{formatMoney(stats.best, currency)}</strong></article>
            <article><small>WORST TRADE</small><strong className={styles.negative}>{formatMoney(stats.worst, currency)}</strong></article>
          </div>
          <div className={styles.sectionHead}>
            <div><h2>Closed trade history</h2><p>Riwayat diurutkan terbaru; semua hasil dihitung dari netProfit yang tersimpan.</p></div>
            <span className={styles.count}>{filteredHistory.length} baris tampil</span>
          </div>
          <div className={styles.filters}>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari simbol, ticket, atau comment…" aria-label="Cari transaksi" />
            <select value={resultFilter} onChange={(event) => setResultFilter(event.target.value as "all" | "win" | "loss")} aria-label="Filter hasil">
              <option value="all">Semua hasil</option><option value="win">Profit</option><option value="loss">Loss</option>
            </select>
          </div>
          <div className={styles.tableWrap}>
            <table><thead><tr><th>WAKTU TUTUP WIB</th><th>SYMBOL</th><th>ARAH</th><th>VOLUME</th><th>OPEN</th><th>CLOSE</th><th>NET P/L</th><th>TICKET</th></tr></thead>
              <tbody>{filteredHistory.map((row) => {
                const pnl = n(row.netProfit), side = direction(row);
                return <tr key={row.id}><td className={styles.dateCell}>{formatDate(row.closeTime)}</td><td><b>{String(row.symbol || "—")}</b></td><td><span className={styles.direction + " " + (side === "BUY" ? styles.buy : side === "SELL" ? styles.sell : "")}>{side}</span></td><td className={styles.number}>{n(row.volume).toLocaleString("id-ID", { maximumFractionDigits: 2 })}</td><td className={styles.number}>{numeric(row.openPrice) === null ? "—" : n(row.openPrice).toLocaleString("en-US", { maximumFractionDigits: 5 })}</td><td className={styles.number}>{numeric(row.closePrice) === null ? "—" : n(row.closePrice).toLocaleString("en-US", { maximumFractionDigits: 5 })}</td><td className={styles.number + " " + (pnl >= 0 ? styles.positive : styles.negative)}>{formatMoney(pnl, currency)}</td><td className={styles.number}>{String(row.ticket ?? row.id)}</td></tr>;
              })}{!filteredHistory.length ? <tr><td colSpan={8} className={styles.emptyCell}>{dataLoading ? "Memuat histori transaksi…" : data.history.length ? "Tidak ada transaksi yang cocok." : "Belum ada histori closed trade."}</td></tr> : null}</tbody>
            </table>
          </div>
        </>
      ) : null}

      {view === "calendar" ? (
        <>
          <div className={styles.calendarHead}>
            <div><h2>Performance calendar</h2><p>Agregat P/L harian dari dailyPnl atau hasil rekonstruksi histori tersimpan.</p></div>
            <div className={styles.monthNav}><button type="button" onClick={() => setMonth((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))} aria-label="Bulan sebelumnya">‹</button><strong>{monthLabel}</strong><button type="button" onClick={() => setMonth((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))} aria-label="Bulan berikutnya">›</button></div>
          </div>
          <div className={styles.monthSummary}>
            <article><small>MONTH NET</small><strong className={monthlyStats.pnl >= 0 ? styles.positive : styles.negative}>{formatMoney(monthlyStats.pnl, currency)}</strong></article>
            <article><small>CLOSED TRADES</small><strong>{monthlyStats.trades}</strong></article>
            <article><small>WIN / LOSS</small><strong>{monthlyStats.wins} / {monthlyStats.losses}</strong></article>
            <article><small>RECORDED DAYS</small><strong>{monthlyStats.days}</strong></article>
          </div>
          <div className={styles.calendar}>
            {DAYS.map((day) => <div className={styles.dayLabel} key={day}>{day}</div>)}
            {calendarCells.map((day, index) => {
              if (!day) return <div className={styles.blankDay} key={"blank-" + index} />;
              const key = month.getFullYear() + "-" + String(month.getMonth() + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
              const entry = dayMap.get(key);
              const pnl = entry?.pnl ?? 0;
              return <div className={styles.calendarDay + " " + (entry ? pnl >= 0 ? styles.dayProfit : styles.dayLoss : "")} key={key} title={entry ? key + " · " + formatMoney(pnl, currency) + " · " + entry.trades + " trade" : key}>
                <span>{day}</span>{entry ? <><b className={pnl >= 0 ? styles.positive : styles.negative}>{formatMoney(pnl, currency)}</b><small>{entry.trades} trade · {entry.wins}W/{entry.losses}L</small></> : <small>—</small>}
              </div>;
            })}
          </div>
          {data.balanceMeta ? <p className={styles.metaNote}>Sumber agregat: {data.balanceMeta.source || "dailyPnl"} · {data.balanceMeta.scannedHistory ?? data.balanceMeta.dailyTradeCount ?? 0} / {data.balanceMeta.totalHistory ?? stats.count} transaksi · {data.balanceMeta.complete === false ? "parsial" : "lengkap"}.</p> : null}
        </>
      ) : null}

      {view === "portfolio" ? (
        <>
          <div className={styles.chartHead}>
            <div><h2>Equity curve</h2><p>Hanya menampilkan titik snapshot yang benar-benar tersimpan pada equityCurve MT5.</p></div>
            <div className={styles.rangeNav}>{(["7d", "30d", "90d", "1y", "all"] as Range[]).map((item) => <button type="button" key={item} className={range === item ? styles.activeRange : ""} onClick={() => setRange(item)}>{item === "all" ? "All" : item}</button>)}</div>
          </div>
          <div className={styles.chartCard}>
            {chartRows.length >= 2 && (balanceLine || equityLine) ? (
              <>
                <div className={styles.legend}><span><i className={styles.balanceKey} />Balance</span><span><i className={styles.equityKey} />Equity</span></div>
                <svg viewBox="0 0 1000 270" role="img" aria-label="Kurva balance dan equity berdasarkan snapshot MT5">
                  {[45, 93, 141, 189, 238].map((y) => <line key={y} x1="48" x2="978" y1={y} y2={y} stroke="rgba(215,205,179,.1)" strokeDasharray="3 5" />)}
                  {balanceLine ? <polyline points={balanceLine} fill="none" stroke="#d6b56d" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" /> : null}
                  {equityLine ? <polyline points={equityLine} fill="none" stroke="#70b5a0" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" opacity=".9" /> : null}
                </svg>
                <div className={styles.chartFoot}><span>{formatDate(chartRows[0]?.ts)}</span><span>{formatDate(chartRows[chartRows.length - 1]?.ts)}</span></div>
              </>
            ) : <div className={styles.noChart}><strong>Belum cukup snapshot equity</strong><small>Kurva tampil setelah minimal dua snapshot balance/equity tersimpan di equityCurve akun MT5.</small></div>}
          </div>
          <div className={styles.portfolioMetrics}>
            <article><small>CURRENT BALANCE</small><strong>{numeric(selectedAccount?.balance) === null ? "—" : formatMoney(n(selectedAccount?.balance), currency)}</strong></article>
            <article><small>CURRENT EQUITY</small><strong>{numeric(selectedAccount?.equity) === null ? "—" : formatMoney(n(selectedAccount?.equity), currency)}</strong></article>
            <article><small>CURRENT DRAWDOWN</small><strong className={equityDrawdown.current > 0 ? styles.negative : styles.positive}>{formatPct(equityDrawdown.current)}</strong></article>
            <article><small>MAX DRAWDOWN (VISIBLE RANGE)</small><strong className={equityDrawdown.max > 0 ? styles.negative : styles.positive}>{formatPct(equityDrawdown.max)}</strong></article>
          </div>
          <p className={styles.metaNote}>Snapshot terbaca: {data.curveMeta?.totalPointsScanned ?? data.curve.length} · titik chart: {data.curveMeta?.chartPoints ?? data.curve.length} · cakupan: {data.curveMeta?.complete === false ? "parsial (batas sampling sumber)" : "sesuai data yang diterima"}.</p>
        </>
      ) : null}

      {view === "edge" ? (
        <>
          <div className={styles.edgeHead}>
            <div><h2>Edge Lab</h2><p>Heatmap jam × hari, segmentasi hasil transaksi, dan tracking MAE/MFE sinyal EA.</p></div>
            <label className={styles.offsetControl}>WAKTU HEATMAP
              <select value={offsetHours} onChange={(event) => {
                const value = Number(event.target.value);
                setOffsetHours(value);
                try { window.localStorage.setItem("ffx_off", String(value)); } catch {}
              }}><option value={7}>WIB (UTC+7)</option><option value={0}>UTC</option></select>
            </label>
          </div>
          <div className={styles.edgePanel}>
            <div className={styles.edgePanelHead}><div><h3>Heatmap P/L — Jam × Hari</h3><p>{data.history.length} closed trades · waktu entry mengikuti offset pilihan</p></div><span className={styles.heatLegend}><i />Profit <i />Loss</span></div>
            <div className={styles.heatmap}>
              <span className={styles.heatBlank} />
              {Array.from({ length: 24 }, (_, hour) => <span className={styles.heatHour} key={"hour-" + hour}>{hour}</span>)}
              {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                <div className={styles.heatRow} key={"day-" + day}>
                  <strong>{["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][day]}</strong>
                  {heatmap.cells[day].map((cell, hour) => {
                    const alpha = cell.trades ? 0.15 + 0.85 * Math.abs(cell.pnl) / heatmap.maximum : 0;
                    const rgb = cell.pnl >= 0 ? "102,201,154" : "236,123,128";
                    return <span key={hour} title={cell.trades ? (["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][day] + " " + hour + ":00 · " + cell.trades + " trade · " + formatMoney(cell.pnl, currency)) : "Tidak ada trade"} style={cell.trades ? { background: "rgba(" + rgb + "," + alpha.toFixed(2) + ")" } : undefined} />;
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className={styles.edgeGrid}>
            <div className={styles.edgePanel}>
              <div className={styles.edgePanelHead}><div><h3>Performa per Segmen</h3><p>Win rate, profit factor, expectancy, dan net P/L.</p></div>
                <select className={styles.segmentSelect} value={segment} onChange={(event) => setSegment(event.target.value as "ses" | "dow" | "dir" | "tag")}>
                  <option value="ses">Sesi</option><option value="dow">Hari</option><option value="dir">Arah</option><option value="tag">Setup tag</option>
                </select>
              </div>
              <div className={styles.tableWrap}>
                <table><thead><tr><th>SEGMENT</th><th>TRADES</th><th>WIN%</th><th>PF</th><th>EXPECTANCY</th><th>NET</th></tr></thead>
                  <tbody>{segmentBreakdown.map((item) => <tr key={item.key}><td><b>{item.key}</b></td><td className={styles.number}>{item.count}</td><td className={styles.number}>{formatPct(item.winRate)}</td><td className={styles.number}>{item.pf === null ? "∞" : item.pf.toFixed(2)}</td><td className={styles.number + " " + (item.expectancy >= 0 ? styles.positive : styles.negative)}>{formatMoney(item.expectancy, currency)}</td><td className={styles.number + " " + (item.net >= 0 ? styles.positive : styles.negative)}>{formatMoney(item.net, currency)}</td></tr>)}
                    {!segmentBreakdown.length ? <tr><td colSpan={6} className={styles.emptyCell}>Belum ada data untuk segmentasi ini.</td></tr> : null}
                  </tbody>
                </table>
              </div>
            </div>
            <div className={styles.edgePanel}>
              <div className={styles.edgePanelHead}><div><h3>Symbol Breakdown</h3><p>Perbandingan hasil tiap instrumen.</p></div><span className={styles.count}>{symbolBreakdown.length} simbol</span></div>
              <div className={styles.tableWrap}>
                <table><thead><tr><th>SYMBOL</th><th>TRADES</th><th>WIN%</th><th>NET P/L</th></tr></thead>
                  <tbody>{symbolBreakdown.map((item) => <tr key={item.symbol}><td><b>{item.symbol}</b></td><td className={styles.number}>{item.count}</td><td className={styles.number}>{formatPct(item.winRate)}</td><td className={styles.number + " " + (item.net >= 0 ? styles.positive : styles.negative)}>{formatMoney(item.net, currency)}</td></tr>)}
                    {!symbolBreakdown.length ? <tr><td colSpan={4} className={styles.emptyCell}>Belum ada data transaksi.</td></tr> : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className={styles.edgePanel}>
            <div className={styles.edgePanelHead}><div><h3>Signal MAE / MFE tracking</h3><p>Hasil pelacakan sinyal EA yang menyimpan excursion dalam satuan R; bukan trade yang pasti dieksekusi.</p></div><span className={styles.count}>{signalOutcomes.length} sinyal</span></div>
            {signalOutcomes.length ? (
              <>
                <svg className={styles.scatter} viewBox="0 0 800 290" role="img" aria-label="Scatter plot MAE dan MFE dari log sinyal EA">
                  <rect x="48" y="18" width="724" height="222" rx="4" fill="rgba(255,255,255,.012)" stroke="rgba(215,205,179,.17)" />
                  {[0, 0.25, 0.5, 0.75, 1].map((step) => <line key={step} x1="48" x2="772" y1={240 - step * 222} y2={240 - step * 222} stroke="rgba(215,205,179,.1)" strokeDasharray="3 5" />)}
                  <line x1={48 + Math.min(1, scatterInfo.maxMae) / scatterInfo.maxMae * 724} x2={48 + Math.min(1, scatterInfo.maxMae) / scatterInfo.maxMae * 724} y1="18" y2="240" stroke="rgba(236,123,128,.65)" strokeDasharray="5 4" />
                  <text x="50" y="12" fill="#89939a" fontSize="10">MFE (R)</text><text x="690" y="280" fill="#89939a" fontSize="10">MAE (R) →</text>
                  {signalOutcomes.map((row) => {
                    const x = 48 + Math.min(scatterInfo.maxMae, Math.max(0, n(row.mae))) / scatterInfo.maxMae * 724;
                    const y = 240 - Math.min(scatterInfo.maxMfe, Math.max(0, n(row.mfe))) / scatterInfo.maxMfe * 222;
                    const color = String(row.res).toLowerCase() === "tp" ? "rgba(102,201,154,.68)" : String(row.res).toLowerCase() === "sl" ? "rgba(236,123,128,.68)" : "rgba(151,166,178,.55)";
                    return <circle key={row.id} cx={x} cy={y} r="3.1" fill={color}><title>{String(row.res).toUpperCase()} · MAE {n(row.mae).toFixed(2)}R · MFE {n(row.mfe).toFixed(2)}R</title></circle>;
                  })}
                </svg>
                <div className={styles.scatterStats}>
                  <span>Winner MAE P80 <b>{scatterInfo.winnerMae80 === null ? "—" : scatterInfo.winnerMae80.toFixed(2) + "R"}</b></span>
                  <span>Loser median MFE <b>{scatterInfo.loserMfeMedian === null ? "—" : scatterInfo.loserMfeMedian.toFixed(2) + "R"}</b></span>
                  <span>Loser sempat ≥1R <b>{formatPct(scatterInfo.loserAboveOneR)}</b></span>
                </div>
              </>
            ) : <div className={styles.noChart}><strong>Belum ada data MAE/MFE</strong><small>Field mfe dan mae harus dikirim EA ke koleksi signals. Grafik ini hanya untuk pelacakan sinyal, bukan posisi yang benar-benar dieksekusi.</small></div>}
          </div>
        </>
      ) : null}

      <footer className={styles.footerNote}>
        <span>DATA SOURCE <b>ADMIN MT5 → HISTORY / EQUITY CURVE / DAILY PNL</b></span>
        <span>Refresh data mengikuti mode Hemat/Ultra/Realtime dan berhenti saat tab tidak terlihat.</span>
      </footer>
    </section>
  );
}
