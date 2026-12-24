"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./RiskComplianceWorkspace.module.css";

type Row = Record<string, any> & { id: string };
type Account = Row & { accountLabel?: string; name?: string; currency?: string; receivedAt?: unknown; updatedAt?: unknown; positions?: Row[]; exposure?: Row[] };
type EventRow = Row & { title?: string; impact?: string; time?: unknown };
type Tab = "risk" | "compliance" | "challenge";
type RuleSettings = { hold: number; fast: number; lot: number; jump: number; news: number; risk: number };
type MarginSettings = { base: "balance" | "equity" | "start"; limitPct: number; bufferPct: number; contract: number; leverage: string; price: string; maxLot: string; mode: "auto" | "manual"; manualBalance: string; manualLots: string };
type ChallengeSettings = { days: number; consistency: number };

const DEFAULT_RULES: RuleSettings = { hold: 60, fast: 20, lot: 3, jump: 1.5, news: 3, risk: 3 };
const DEFAULT_MARGIN: MarginSettings = { base: "balance", limitPct: 80, bufferPct: 10, contract: 100, leverage: "", price: "", maxLot: "", mode: "auto", manualBalance: "", manualLots: "" };
const DEFAULT_CHALLENGE: ChallengeSettings = { days: 4, consistency: 30 };
const num = (value: unknown, fallback = 0) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return fallback;
};
function ms(value: unknown): number {
  if (value && typeof value === "object") {
    const v = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof v.toMillis === "function") return v.toMillis();
    if (typeof v.seconds === "number") return v.seconds * 1000;
    if (typeof v._seconds === "number") return v._seconds * 1000;
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value > 0 && value < 1e11 ? value * 1000 : value;
  if (typeof value === "string") { const parsed = Date.parse(value); return Number.isFinite(parsed) ? parsed : 0; }
  return 0;
}
function day(value: unknown): string { const time = ms(value); return time ? new Date(time + 7 * 3600000).toISOString().slice(0, 10) : ""; }
function fmtMoney(value: number, currency?: string): string {
  try { return new Intl.NumberFormat("id-ID", { style: "currency", currency: /^[A-Z]{3}$/.test(String(currency || "USD")) ? String(currency || "USD") : "USD", maximumFractionDigits: 2 }).format(value); }
  catch { return "$" + value.toLocaleString("en-US", { maximumFractionDigits: 2 }); }
}
function fmtDate(value: unknown): string {
  const time = ms(value);
  return time ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(time) + " WIB" : "—";
}
function dir(value: unknown): "BUY" | "SELL" { const v = String(value ?? "").toLowerCase(); return v.includes("sell") || v === "1" ? "SELL" : "BUY"; }
function bestAccount(accounts: Account[], now: number): Account | null {
  return [...accounts].sort((a, b) => {
    const at = ms(a.receivedAt), bt = ms(b.receivedAt);
    const aa = at ? Math.max(0, now - at) : Number.POSITIVE_INFINITY;
    const ba = bt ? Math.max(0, now - bt) : Number.POSITIVE_INFINITY;
    const al = aa <= 20000, bl = ba <= 20000;
    if (al !== bl) return al ? -1 : 1;
    const as = aa > 20000 && aa <= 60000, bs = ba > 20000 && ba <= 60000;
    if (as !== bs) return as ? -1 : 1;
    return bt - at || ms(b.updatedAt) - ms(a.updatedAt);
  })[0] || null;
}
function readLocal<T>(key: string, fallback: T): T {
  try { const parsed = JSON.parse(window.localStorage.getItem(key) || "null"); return parsed ? { ...fallback, ...parsed } : fallback; }
  catch { return fallback; }
}
function pct(value: number): string { return value.toFixed(2) + "%"; }
function riskCalc(account: Account, history: Row[], now: number) {
  const start = num(account.startingBalance, num(account.initialBalance, num(account.balance)));
  const serverDay = typeof account.serverDay === "string" ? account.serverDay : day(now);
  const todayNet = history.filter((trade) => day(trade.closeTime) === serverDay).reduce((sum, trade) => sum + num(trade.netProfit), 0) + num(account.floatingProfit);
  const dayBase = num(account.dayStartBalance, num(account.balance));
  const dailyLimitPct = num(account.dailyLossLimitPct, 5);
  const totalLimitPct = num(account.overallLossLimitPct, 10);
  const dailyLimit = dayBase * dailyLimitPct / 100;
  const totalLimit = start * totalLimitPct / 100;
  const eaDaily = account.dailyLossPct != null && account.dailyRoomMoney != null;
  const eaTotal = account.overallLossPct != null && account.overallRoomMoney != null;
  const dailyLossPct = eaDaily ? num(account.dailyLossPct) : dailyLimit > 0 ? Math.max(0, -todayNet) / dailyLimit * dailyLimitPct : 0;
  const totalPnl = num(account.equity, num(account.balance)) - start;
  const overallLossPct = eaTotal ? num(account.overallLossPct) : totalLimit > 0 ? Math.max(0, -totalPnl) / totalLimit * totalLimitPct : 0;
  return {
    start, todayNet, dailyLimitPct, totalLimitPct, dailyLimit, totalLimit,
    dailyLossPct, overallLossPct,
    dailyRoom: eaDaily ? num(account.dailyRoomMoney) : dailyLimit + Math.min(todayNet, 0),
    overallRoom: eaTotal ? num(account.overallRoomMoney) : totalLimit + Math.min(totalPnl, 0),
    dailyUsed: dailyLimitPct > 0 ? dailyLossPct / dailyLimitPct * 100 : 0,
    overallUsed: totalLimitPct > 0 ? overallLossPct / totalLimitPct * 100 : 0,
    dailySource: eaDaily ? "EA MT5" : "Histori + floating P/L",
    totalSource: eaTotal ? "EA MT5" : "Equity vs modal awal",
  };
}
function marginCalc(account: Account, cfg: MarginSettings) {
  const positions = cfg.mode === "manual" ? [] : Array.isArray(account.positions) ? account.positions : [];
  const balance = cfg.mode === "manual" ? num(cfg.manualBalance) : num(account.balance);
  const equity = cfg.mode === "manual" ? balance : num(account.equity);
  const start = cfg.mode === "manual" ? balance : num(account.startingBalance, balance);
  const base = cfg.base === "equity" ? equity : cfg.base === "start" ? start : balance;
  const limit = base * Math.max(0, cfg.limitPct) / 100;
  const safeLimit = limit * (1 - Math.min(90, Math.max(0, cfg.bufferPct)) / 100);
  const lots = cfg.mode === "manual" ? num(cfg.manualLots) : positions.reduce((sum, p) => sum + num(p.volume), 0);
  const used = cfg.mode === "manual" ? 0 : num(account.margin);
  const leverage = num(cfg.leverage, num(account.leverage));
  const bid = num(account.bid), ask = num(account.ask);
  const positionPrices = positions.map((p) => num(p.priceCurrent)).filter((v) => v > 0);
  const price = num(cfg.price) || (bid > 0 && ask > 0 ? (bid + ask) / 2 : positionPrices.length ? positionPrices.reduce((a, b) => a + b, 0) / positionPrices.length : 0);
  const contract = num(cfg.contract, 100) || 100;
  const inferred = leverage > 0 && price > 0 ? contract * price / leverage : 0;
  const calibrated = used > 0 && lots > 0 && new Set(positions.map((p) => String(p.symbol || ""))).size === 1 ? used / lots : 0;
  const perLot = calibrated || inferred;
  const maxLot = num(cfg.maxLot);
  const cap = maxLot > 0 ? Math.max(0, maxLot - lots) : Number.POSITIVE_INFINITY;
  const floorLot = (value: number) => Math.floor(Math.max(0, value) * 100) / 100;
  const addSafe = perLot > 0 ? Math.min(floorLot((safeLimit - used) / perLot), cap) : 0;
  const addMax = perLot > 0 ? Math.min(floorLot((limit - used) / perLot), cap) : 0;
  const status = limit > 0 && used > limit ? "fail" : limit > 0 && (used > safeLimit || addSafe <= 0) ? "warn" : "ok";
  const plan = num(cfg.maxLot) > 0 && cfg.mode === "manual" ? 0 : num((account as Row).plannedLots);
  return { base, limit, safeLimit, lots, used, perLot, addSafe, addMax, status, valid: limit > 0 && perLot > 0, calibrated: Boolean(calibrated), plan, plannedOver: used + plan * perLot > limit || (maxLot > 0 && lots + plan > maxLot), price, leverage, contract };
}
function audit(account: Account, history: Row[], events: EventRow[], cfg: RuleSettings, risk: ReturnType<typeof riskCalc>, now: number) {
  const trades = history.filter((t) => ms(t.openTime) > 0 && ms(t.closeTime) > 0);
  const positions = Array.isArray(account.positions) ? account.positions : [];
  const result: { id: string; name: string; status: "ok" | "warn" | "fail" | "na"; detail: string; evidence: string }[] = [];
  const add = (id: string, name: string, status: "ok" | "warn" | "fail" | "na", detail: string, evidence = "—") => result.push({ id, name, status, detail, evidence });
  const seconds = (trade: Row) => trade.durationSec != null ? num(trade.durationSec) : Math.max(0, (ms(trade.closeTime) - ms(trade.openTime)) / 1000);
  const fast = trades.filter((t) => seconds(t) < cfg.hold);
  const fastRatio = trades.length ? fast.length / trades.length * 100 : 0;
  add("fast", "Durasi trade minimum", !fast.length ? "ok" : fastRatio > cfg.fast ? "fail" : "warn", fast.length + " dari " + trades.length + " trade di bawah " + cfg.hold + " detik (" + fastRatio.toFixed(1) + "%).", fast.slice(-4).map((t) => "#" + String(t.ticket ?? t.id)).join(", ") || "—");
  const lots = trades.map((t) => num(t.volume)).filter((v) => v > 0).sort((a, b) => a - b);
  const medianLot = lots.length ? lots[Math.floor(lots.length / 2)] : 0;
  const abnormal = trades.filter((t) => medianLot > 0 && num(t.volume) > medianLot * cfg.lot);
  add("lots", "Konsistensi ukuran lot", !abnormal.length ? "ok" : abnormal.length > 3 ? "fail" : "warn", abnormal.length + " trade di atas " + cfg.lot + "× median " + medianLot.toFixed(2) + " lot.", abnormal.slice(-4).map((t) => "#" + String(t.ticket ?? t.id)).join(", ") || "—");
  const sorted = [...trades].sort((a, b) => ms(a.closeTime) - ms(b.closeTime));
  let jumpCount = 0, streak = 0, maxStreak = 0;
  sorted.forEach((trade, index) => {
    const previous = sorted[index - 1];
    if (previous && num(previous.netProfit) < 0 && num(trade.volume) >= num(previous.volume) * cfg.jump) { jumpCount += 1; streak += 1; maxStreak = Math.max(maxStreak, streak); }
    else streak = 0;
  });
  add("jump", "Kenaikan lot setelah loss", maxStreak >= 3 ? "fail" : jumpCount >= 2 ? "warn" : "ok", jumpCount + " pola lonjakan lot ≥" + cfg.jump + "× setelah loss (beruntun " + maxStreak + ").");
  const recent = trades.slice(-300), overlaps: string[] = [];
  for (let i = 0; i < recent.length; i += 1) for (let j = i + 1; j < recent.length && ms(recent[j].openTime) < ms(recent[i].closeTime); j += 1) {
    if (recent[i].symbol === recent[j].symbol && dir(recent[i].type) !== dir(recent[j].type)) overlaps.push(String(recent[i].ticket ?? recent[i].id) + " ↔ " + String(recent[j].ticket ?? recent[j].id));
  }
  const hedged = [...new Set(positions.map((p) => String(p.symbol || "")))].filter((symbol) => positions.some((p) => p.symbol === symbol && dir(p.type) === "BUY") && positions.some((p) => p.symbol === symbol && dir(p.type) === "SELL"));
  add("hedge", "Posisi berlawanan simultan", hedged.length ? "fail" : overlaps.length ? "warn" : "ok", hedged.length ? "Hedge aktif pada " + hedged.join(", ") : overlaps.length + " overlap trade berlawanan pada simbol sama.", overlaps.slice(-3).join(", ") || "—");
  const newsTimes = events.filter((event) => String(event.impact || "").toLowerCase() === "high").map((event) => ms(event.time)).filter(Boolean);
  const windowMs = Math.max(0, cfg.news) * 60000;
  const newsTrades = newsTimes.length ? trades.filter((t) => newsTimes.some((time) => Math.abs(ms(t.openTime) - time) <= windowMs || Math.abs(ms(t.closeTime) - time) <= windowMs)) : [];
  add("news", "News high-impact", !newsTimes.length ? "na" : !newsTrades.length ? "ok" : newsTrades.length > 2 ? "fail" : "warn", newsTimes.length ? newsTrades.length + " trade dalam ±" + cfg.news + " menit dari event high-impact." : "Tidak ada event high-impact tersimpan.");
  const todayLoss = Math.max(0, -risk.todayNet);
  add("daily", "Daily loss limit", risk.dailyLimit <= 0 ? "na" : todayLoss >= risk.dailyLimit ? "fail" : todayLoss >= risk.dailyLimit * .7 ? "warn" : "ok", fmtMoney(todayLoss, account.currency) + " dari " + fmtMoney(risk.dailyLimit, account.currency));
  const totalLoss = Math.max(0, risk.start - num(account.equity, num(account.balance)));
  add("overall", "Overall loss limit", risk.totalLimit <= 0 ? "na" : totalLoss >= risk.totalLimit ? "fail" : totalLoss >= risk.totalLimit * .7 ? "warn" : "ok", fmtMoney(totalLoss, account.currency) + " dari " + fmtMoney(risk.totalLimit, account.currency));
  const missingSl = positions.filter((p) => !(num(p.sl) > 0));
  add("sl", "Stop loss pada posisi aktif", !missingSl.length ? "ok" : "fail", missingSl.length + " dari " + positions.length + " posisi tanpa SL.", missingSl.map((p) => "#" + String(p.ticket ?? p.id)).join(", ") || "—");
  const openRisk = positions.reduce((sum, p) => sum + num(p.riskPct), 0);
  add("risk", "Total risiko posisi aktif", openRisk > cfg.risk ? "fail" : openRisk > cfg.risk * .7 ? "warn" : "ok", pct(openRisk) + " dari batas " + pct(cfg.risk));
  const dayPnl = new Map<string, number>();
  trades.forEach((t) => { const key = day(t.closeTime); if (key) dayPnl.set(key, (dayPnl.get(key) || 0) + num(t.netProfit)); });
  const net = trades.reduce((sum, t) => sum + num(t.netProfit), 0), best = Math.max(0, ...dayPnl.values());
  const contribution = net > 0 ? best / net * 100 : 0;
  add("consistency", "Konsistensi hari terbaik", net <= 0 ? "na" : contribution > 30 ? "warn" : "ok", net > 0 ? "Hari terbaik menyumbang " + contribution.toFixed(1) + "% dari net profit." : "Belum ada net profit positif.");
  const active = result.filter((row) => row.status !== "na");
  const fail = active.filter((row) => row.status === "fail").length, warn = active.filter((row) => row.status === "warn").length;
  return { rows: result, score: Math.max(0, 100 - fail * 14 - warn * 5), fail, warn, total: active.length };
}
function percentile(values: number[], fraction: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction)))];
}
function seededMonteCarlo(history: Row[], equity: number, start: number, targetPct: number, totalPct: number, steps: number) {
  const returns = history.map((t) => num(t.netProfit));
  if (returns.length < 20 || !(start > 0)) return null;
  let seed = (history.length * 2654435761 + Math.round(Math.abs(returns.reduce((a, b) => a + b, 0)) * 100)) >>> 0;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const target = start * (1 + targetPct / 100), floor = start * (1 - totalPct / 100);
  let hitTarget = 0, hitFloor = 0;
  const ending: number[] = [];
  for (let run = 0; run < 1000; run += 1) {
    let value = equity, stopped = false;
    for (let step = 0; step < steps; step += 1) {
      value += returns[Math.floor(random() * returns.length)];
      if (!stopped && value >= target) { hitTarget += 1; stopped = true; }
      else if (!stopped && value <= floor) { hitFloor += 1; stopped = true; }
    }
    ending.push(value);
  }
  return { target: hitTarget / 10, floor: hitFloor / 10, unfinished: (1000 - hitTarget - hitFloor) / 10, median: percentile(ending, .5), p5: percentile(ending, .05), p95: percentile(ending, .95) };
}

export default function RiskComplianceWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountLoading, setAccountLoading] = useState(true);
  const [data, setData] = useState<{ account: Account | null; history: Row[]; newsEvents: EventRow[]; meta?: { historyComplete?: boolean; scanned?: number } }>({ account: null, history: [], newsEvents: [] });
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState<Tab>("risk");
  const [rules, setRules] = useState(DEFAULT_RULES);
  const [marginCfg, setMarginCfg] = useState(DEFAULT_MARGIN);
  const [challengeCfg, setChallengeCfg] = useState(DEFAULT_CHALLENGE);
  const [settingsReady, setSettingsReady] = useState(false);
  const [forecastSteps, setForecastSteps] = useState(100);

  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 5000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    if (authLoading) return;
    if (!user) { setAccountLoading(false); setDataLoading(false); setError("Sesi anggota belum aktif."); return; }
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, busy = false;
    setAccountLoading(true);
    const fetchAccounts = async () => {
      if (stopped || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5/accounts?tool=risk-compliance", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Daftar akun MT5 tidak dapat dimuat (" + response.status + ").");
        const json = await response.json();
        if (!stopped) { setAccounts(Array.isArray(json.accounts) ? json.accounts : []); setError(""); }
      } catch (cause) { if (!stopped) setError(cause instanceof Error ? cause.message : "Daftar akun MT5 tidak dapat dimuat."); }
      finally { busy = false; if (!stopped) setAccountLoading(false); }
    };
    const tick = async () => { if (document.visibilityState === "visible") await fetchAccounts(); if (!stopped) timer = setTimeout(tick, 120000); };
    void fetchAccounts().then(() => { if (!stopped) timer = setTimeout(tick, 120000); });
    const onVisibility = () => { if (document.visibilityState === "visible") void fetchAccounts(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stopped = true; if (timer) clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [user, authLoading, reload]);

  const selected = useMemo(() => bestAccount(accounts, now), [accounts, now]);
  const accountId = selected?.id ?? "";
  const label = selected ? String(selected.accountLabel || selected.name || ("MT5 " + selected.id)) : "Akun MT5 belum tersedia";
  const status = !selected ? "offline" : !ms(selected.receivedAt) ? "offline" : now - ms(selected.receivedAt) <= 20000 ? "live" : now - ms(selected.receivedAt) <= 60000 ? "stale" : "offline";

  useEffect(() => {
    if (!accountId) { setData({ account: null, history: [], newsEvents: [] }); setDataLoading(!accountLoading); return; }
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, busy = false;
    setDataLoading(true);
    const fetchRisk = async () => {
      if (stopped || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5/accounts/" + encodeURIComponent(accountId) + "?part=risk", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Data Risk & Compliance tidak dapat dimuat (" + response.status + ").");
        const json = await response.json();
        if (!stopped) { setData({ account: json.account || null, history: Array.isArray(json.history) ? json.history : [], newsEvents: Array.isArray(json.newsEvents) ? json.newsEvents : [], meta: json.meta }); setError(""); }
      } catch (cause) { if (!stopped) setError(cause instanceof Error ? cause.message : "Data Risk & Compliance tidak dapat dimuat."); }
      finally { busy = false; if (!stopped) setDataLoading(false); }
    };
    void fetchRisk();
    const tick = async () => { if (document.visibilityState === "visible") await fetchRisk(); if (!stopped) timer = setTimeout(tick, 120000); };
    timer = setTimeout(tick, 120000);
    const onVisibility = () => { if (document.visibilityState === "visible") void fetchRisk(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stopped = true; if (timer) clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [accountId, accountLoading, reload]);

  useEffect(() => {
    if (!accountId) return;
    setSettingsReady(false);
    setRules(readLocal("ffx_cs_" + accountId, DEFAULT_RULES));
    setChallengeCfg(readLocal("ffx_p_" + accountId, DEFAULT_CHALLENGE));
    setMarginCfg(readLocal("ffx_marginrule", DEFAULT_MARGIN));
    setSettingsReady(true);
  }, [accountId]);
  useEffect(() => { if (settingsReady && accountId) try { window.localStorage.setItem("ffx_cs_" + accountId, JSON.stringify(rules)); } catch {} }, [rules, settingsReady, accountId]);
  useEffect(() => { if (settingsReady && accountId) try { window.localStorage.setItem("ffx_p_" + accountId, JSON.stringify(challengeCfg)); } catch {} }, [challengeCfg, settingsReady, accountId]);
  useEffect(() => { if (settingsReady) try { window.localStorage.setItem("ffx_marginrule", JSON.stringify(marginCfg)); } catch {} }, [marginCfg, settingsReady]);

  const account = data.account || selected;
  const risk = useMemo(() => account ? riskCalc(account, data.history, now) : null, [account, data.history, now]);
  const margin = useMemo(() => account ? marginCalc(account, marginCfg) : null, [account, marginCfg]);
  const compliance = useMemo(() => account && risk ? audit(account, data.history, data.newsEvents, rules, risk, now) : null, [account, data.history, data.newsEvents, rules, risk, now]);
  const challenge = useMemo(() => {
    if (!account || !risk) return null;
    const start = risk.start;
    const targetPct = num(account.profitTargetPct, 10), dailyPct = risk.dailyLimitPct, totalPct = risk.totalLimitPct;
    const equity = num(account.equity, num(account.balance));
    const profit = equity - start;
    const days = new Set(data.history.map((trade) => day(trade.closeTime)).filter(Boolean)).size;
    const byDay = new Map<string, number>();
    data.history.forEach((trade) => { const key = day(trade.closeTime); if (key) byDay.set(key, (byDay.get(key) || 0) + num(trade.netProfit)); });
    const net = data.history.reduce((sum, trade) => sum + num(trade.netProfit), 0);
    const bestDay = Math.max(0, ...byDay.values());
    const consistency = net > 0 ? bestDay / net * 100 : 0;
    const targetAmount = start * targetPct / 100, dailyAmount = start * dailyPct / 100, totalAmount = start * totalPct / 100;
    return {
      start, targetPct, dailyPct, totalPct, equity, profit, days, consistency,
      targetAmount, dailyAmount, totalAmount,
      dailyLoss: Math.max(0, -risk.todayNet), totalLoss: Math.max(0, start - equity),
      targetProgress: targetAmount > 0 ? profit / targetAmount * 100 : 0,
      dailyProgress: dailyAmount > 0 ? Math.max(0, -risk.todayNet) / dailyAmount * 100 : 0,
      totalProgress: totalAmount > 0 ? Math.max(0, start - equity) / totalAmount * 100 : 0,
    };
  }, [account, risk, data.history]);
  const monteCarlo = useMemo(() => challenge && account
    ? seededMonteCarlo(data.history, challenge.equity, challenge.start, challenge.targetPct, challenge.totalPct, forecastSteps)
    : null, [challenge, account, data.history, forecastSteps]);

  const currency = account?.currency;
  const rulesUpdate = (key: keyof RuleSettings, value: number) => setRules((old) => ({ ...old, [key]: Math.max(0, value) }));
  const marginUpdate = <K extends keyof MarginSettings>(key: K, value: MarginSettings[K]) => setMarginCfg((old) => ({ ...old, [key]: value }));

  if (authLoading || accountLoading && !accounts.length) return <div className={styles.loading}><span className={styles.loader} />Menghubungkan Risk & Compliance ke sumber MT5 admin…</div>;

  return (
    <section className={styles.workspace + " gb-risk-compliance-workspace"}>
      <header className={styles.header}>
        <div><div className={styles.eyebrow}>CAPITAL PROTECTION <span /> RISK & COMPLIANCE</div><h1>Risk & Compliance</h1><p>Monitor limit, margin, exposure, challenge, dan perilaku trading dari data MT5 aktual.</p></div>
        <div className={styles.headerActions}><span className={styles.status + " " + styles[status]}><i />{status.toUpperCase()}</span><button type="button" className={styles.refresh} onClick={() => setReload((value) => value + 1)}>Refresh</button></div>
      </header>
      <div className={styles.accountBar}><div className={styles.accountIdentity}><span className={styles.accountMark}>GB</span><div><small>SUMBER ADMIN MT5</small><strong>{label}</strong><span>ID akun: {accountId || "—"}</span></div></div><span className={styles.feedState}><i />{dataLoading ? "Memperbarui snapshot" : "Snapshot + histori"}</span></div>
      {error ? <div className={styles.error}>{error}</div> : null}
      {data.meta?.historyComplete === false ? <div className={styles.info}>Audit histori parsial: {num(data.meta.scanned).toLocaleString("id-ID")} dari {num((data.meta as Row).totalHistory).toLocaleString("id-ID")} transaksi terakhir.</div> : null}
      <nav className={styles.tabs}>{([{ id: "risk", label: "Risk Monitor" }, { id: "compliance", label: "Compliance Auditor" }, { id: "challenge", label: "Challenge Tracker" }] as const).map((item) => <button key={item.id} type="button" className={tab === item.id ? styles.activeTab : ""} onClick={() => setTab(item.id)}>{item.label}</button>)}</nav>

      {tab === "risk" ? <>
        <div className={styles.sectionHead}><div><h2>Loss limit monitor</h2><p>Nilai EA digunakan langsung bila tersedia; fallback ditandai sumber rekonstruksinya.</p></div></div>
        <div className={styles.lossGrid}>
          <article className={styles.panel}><div className={styles.panelHead}><small>MARGIN LEVEL</small><b className={num(account?.marginLevel) < 100 ? styles.bad : num(account?.marginLevel) < 200 ? styles.warn : styles.good}>{account?.marginLevel != null ? pct(num(account.marginLevel)) : "—"}</b></div><div className={styles.meter}><i style={{ width: Math.max(0, Math.min(100, num(account?.marginLevel) / 500 * 100)) + "%" }} /></div><p>{num(account?.margin) > 0 ? "Margin aktif pada snapshot EA." : "Margin atau margin level belum tersedia."}</p></article>
          <article className={styles.panel}><div className={styles.panelHead}><small>DAILY LOSS</small><b className={risk && risk.dailyUsed >= 90 ? styles.bad : risk && risk.dailyUsed >= 70 ? styles.warn : styles.good}>{risk ? pct(risk.dailyLossPct) + " / " + pct(risk.dailyLimitPct) : "—"}</b></div><div className={styles.meter}><i style={{ width: Math.max(0, Math.min(100, risk?.dailyUsed || 0)) + "%", background: (risk?.dailyUsed || 0) >= 90 ? "var(--r-red)" : (risk?.dailyUsed || 0) >= 70 ? "var(--r-amber)" : "var(--r-green)" }} /></div><p>{risk ? pct(risk.dailyUsed) + " limit terpakai · sisa " + fmtMoney(Math.max(0, risk.dailyRoom), currency) + " · " + risk.dailySource : "—"}</p></article>
          <article className={styles.panel}><div className={styles.panelHead}><small>OVERALL LOSS</small><b className={risk && risk.overallUsed >= 90 ? styles.bad : risk && risk.overallUsed >= 70 ? styles.warn : styles.good}>{risk ? pct(risk.overallLossPct) + " / " + pct(risk.totalLimitPct) : "—"}</b></div><div className={styles.meter}><i style={{ width: Math.max(0, Math.min(100, risk?.overallUsed || 0)) + "%", background: (risk?.overallUsed || 0) >= 90 ? "var(--r-red)" : (risk?.overallUsed || 0) >= 70 ? "var(--r-amber)" : "var(--r-green)" }} /></div><p>{risk ? pct(risk.overallUsed) + " limit terpakai · sisa " + fmtMoney(Math.max(0, risk.overallRoom), currency) + " · " + risk.totalSource : "—"}</p></article>
        </div>
        <div className={styles.sectionHead}><div><h2>Margin Rule Guard</h2><p>Kalkulator batas margin dan tambahan lot. Tidak mengirim order atau mengubah posisi.</p></div></div>
        <div className={styles.marginGrid}>
          <div className={styles.panel}><div className={styles.panelHead}><small>MAX ADDITIONAL LOT</small><b className={margin?.status === "fail" ? styles.bad : margin?.status === "warn" ? styles.warn : styles.good}>{margin?.valid ? margin.status.toUpperCase() : "LENGKAPI DATA"}</b></div>
            <div className={styles.lotHero}><div><small>Tambahan aman</small><strong>{margin?.valid ? margin.addSafe.toFixed(2) + " lot" : "—"}</strong></div><div><small>Tambahan sampai limit</small><strong>{margin?.valid ? margin.addMax.toFixed(2) + " lot" : "—"}</strong></div></div>
            <div className={styles.meter}><i style={{ width: Math.max(0, Math.min(100, margin && margin.limit > 0 ? margin.used / margin.limit * 100 : 0)) + "%", background: margin?.status === "fail" ? "var(--r-red)" : margin?.status === "warn" ? "var(--r-amber)" : "var(--r-green)" }} /></div>
            <div className={styles.statGrid}><div><small>Dasar limit</small><b>{fmtMoney(margin?.base || 0, currency)}</b></div><div><small>Limit margin</small><b>{fmtMoney(margin?.limit || 0, currency)}</b></div><div><small>Margin terpakai</small><b>{fmtMoney(margin?.used || 0, currency)}</b></div><div><small>Lot aktif</small><b>{(margin?.lots || 0).toFixed(2)}</b></div><div><small>Margin / lot</small><b>{fmtMoney(margin?.perLot || 0, currency)}</b></div><div><small>Metode</small><b>{margin?.calibrated ? "Kalibrasi EA" : margin?.price ? "Harga × contract / leverage" : "Belum cukup data"}</b></div></div>
          </div>
          <div className={styles.panel}><div className={styles.panelHead}><small>PARAMETER LOKAL</small><span>Disimpan di browser</span></div>
            <div className={styles.formGrid}>
              <label>Mode<select value={marginCfg.mode} onChange={(e) => marginUpdate("mode", e.target.value as MarginSettings["mode"])}><option value="auto">Otomatis dari EA</option><option value="manual">Manual</option></select></label>
              <label>Dasar limit<select value={marginCfg.base} onChange={(e) => marginUpdate("base", e.target.value as MarginSettings["base"])}><option value="balance">Balance</option><option value="equity">Equity</option><option value="start">Modal awal</option></select></label>
              {marginCfg.mode === "manual" ? <><label>Balance manual<input type="number" value={marginCfg.manualBalance} onChange={(e) => marginUpdate("manualBalance", e.target.value)} /></label><label>Lot aktif manual<input type="number" value={marginCfg.manualLots} onChange={(e) => marginUpdate("manualLots", e.target.value)} /></label></> : null}
              <label>Batas margin (%)<input type="number" min="1" value={marginCfg.limitPct} onChange={(e) => marginUpdate("limitPct", num(e.target.value))} /></label>
              <label>Buffer keamanan (%)<input type="number" min="0" max="90" value={marginCfg.bufferPct} onChange={(e) => marginUpdate("bufferPct", num(e.target.value))} /></label>
              <label>Max lot (opsional)<input type="number" min="0" step="0.01" value={marginCfg.maxLot} onChange={(e) => marginUpdate("maxLot", e.target.value)} /></label>
              <label>Contract size<input type="number" min="1" value={marginCfg.contract} onChange={(e) => marginUpdate("contract", num(e.target.value))} /></label>
              <label>Leverage override<input type="number" min="1" value={marginCfg.leverage} onChange={(e) => marginUpdate("leverage", e.target.value)} placeholder={account?.leverage ? String(account.leverage) : "—"} /></label>
              <label>Harga acuan override<input type="number" min="0" value={marginCfg.price} onChange={(e) => marginUpdate("price", e.target.value)} placeholder="Otomatis dari EA" /></label>
            </div><small className={styles.muted}>Parameter hanya mengubah perhitungan lokal. Sesuaikan contract size, leverage, dan harga dengan spesifikasi simbol serta aturan firm.</small>
          </div>
        </div>
        <div className={styles.sectionHead}><div><h2>Risk per Position</h2><p>Risiko per posisi dan status SL mengikuti snapshot EA.</p></div><span className={styles.count}>Target {pct(num(account?.riskPerPositionPct, 1))} / posisi</span></div>
        <div className={styles.tableWrap}><table><thead><tr><th>SYMBOL</th><th>ARAH</th><th>VOLUME</th><th>RISK MONEY</th><th>RISK %</th><th>STATUS</th></tr></thead><tbody>
          {(account?.positions || []).map((position) => { const missing = !(num(position.sl) > 0), high = num(position.riskPct) > num(account?.riskPerPositionPct, 1) * 1.5; return <tr key={String(position.ticket ?? position.id)}><td><b>{String(position.symbol || "—")}</b></td><td>{dir(position.type)}</td><td>{num(position.volume).toFixed(2)}</td><td>{position.riskMoney != null ? fmtMoney(num(position.riskMoney), currency) : "—"}</td><td>{position.riskPct != null ? pct(num(position.riskPct)) : "—"}</td><td><span className={missing ? styles.bad : high ? styles.warn : styles.good}>{missing ? "TANPA SL" : high ? "OVER TARGET" : "OK"}</span></td></tr>; })}
          {!account?.positions?.length ? <tr><td colSpan={6} className={styles.empty}>Tidak ada posisi terbuka.</td></tr> : null}
        </tbody></table></div>
        <div className={styles.sectionHead}><div><h2>Exposure per Pair</h2><p>Agregasi simbol dari snapshot MT5 admin.</p></div></div>
        <div className={styles.tableWrap}><table><thead><tr><th>SYMBOL</th><th>POSITIONS</th><th>NET LOT</th><th>NOTIONAL</th><th>% EQUITY</th><th>FLOATING P/L</th></tr></thead><tbody>
          {(account?.exposure || []).map((row) => <tr key={String(row.symbol)}><td><b>{String(row.symbol || "—")}</b></td><td>{num(row.count)}</td><td>{num(row.volume).toFixed(2)}</td><td>{fmtMoney(num(row.notional), currency)}</td><td>{pct(num(account?.equity) > 0 ? num(row.notional) / num(account?.equity) * 100 : 0)}</td><td className={num(row.profit) >= 0 ? styles.good : styles.bad}>{fmtMoney(num(row.profit), currency)}</td></tr>)}
          {!account?.exposure?.length ? <tr><td colSpan={6} className={styles.empty}>Belum ada exposure yang dikirim EA.</td></tr> : null}
        </tbody></table></div>
      </> : null}

      {tab === "compliance" ? <>
        <div className={styles.scoreGrid}><article className={styles.panel}><small>COMPLIANCE SCORE</small><strong>{compliance?.score ?? "—"}/100</strong><span>{compliance?.fail ?? 0} gagal · {compliance?.warn ?? 0} catatan</span></article><article className={styles.panel}><small>STATUS AUDIT</small><strong className={compliance?.fail ? styles.bad : compliance?.warn ? styles.warn : styles.good}>{compliance?.fail ? "NOT COMPLIANT" : compliance?.warn ? "WITH NOTES" : "COMPLIANT"}</strong><span>{compliance?.total ?? 0} aturan aktif</span></article><article className={styles.panel}><small>TRADES AUDITED</small><strong>{data.history.length.toLocaleString("id-ID")}</strong><span>Closed trade yang diterima API</span></article></div>
        <div className={styles.sectionHead}><div><h2>Audit thresholds</h2><p>Ambang audit disimpan lokal per akun, bukan ditulis ke database MT5.</p></div></div>
        <div className={styles.thresholds}>{([["hold", "Durasi minimum (detik)"], ["fast", "Toleransi trade cepat (%)"], ["lot", "Ukuran lot vs median (×)"], ["jump", "Lonjakan lot setelah loss (×)"], ["news", "Jeda news high-impact (menit)"], ["risk", "Risiko posisi aktif maksimum (%)"]] as const).map(([key, labelText]) => <label key={key}>{labelText}<input type="number" min="0" step="any" value={rules[key]} onChange={(e) => rulesUpdate(key, num(e.target.value))} /></label>)}</div>
        <div className={styles.tableWrap}><table><thead><tr><th>STATUS</th><th>ATURAN</th><th>HASIL</th><th>BUKTI</th></tr></thead><tbody>
          {(compliance?.rows || []).map((row) => <tr key={row.id}><td><span className={styles.checkStatus + " " + styles[row.status]}>{row.status === "ok" ? "LULUS" : row.status === "warn" ? "CATATAN" : row.status === "fail" ? "GAGAL" : "N/A"}</span></td><td><b>{row.name}</b></td><td>{row.detail}</td><td>{row.evidence}</td></tr>)}
          {!compliance?.rows.length ? <tr><td colSpan={4} className={styles.empty}>Belum ada data yang dapat diaudit.</td></tr> : null}
        </tbody></table></div>
        <div className={styles.footerHint}>Audit menggunakan histori, posisi live, dan event high-impact tersimpan. Pemeriksaan ini bersifat analitis; hasilnya tidak memblokir trading secara otomatis.</div>
      </> : null}

      {tab === "challenge" ? <>
        {challenge ? <>
          <div className={styles.challengeHero}><div><small>CHALLENGE TRACKER</small><h2>{challenge.profit >= challenge.targetAmount && challenge.days >= challengeCfg.days && challenge.consistency <= challengeCfg.consistency ? "TARGET RULE TERPENUHI" : "PROGRESS BERJALAN"}</h2><p>Target profit dan loss limit menggunakan field EA jika tersedia; hari minimum dan konsistensi merupakan preferensi lokal.</p></div><span className={challenge.profit >= challenge.targetAmount && challenge.days >= challengeCfg.days && challenge.consistency <= challengeCfg.consistency ? styles.good : styles.warn}>{challenge.profit >= challenge.targetAmount && challenge.days >= challengeCfg.days && challenge.consistency <= challengeCfg.consistency ? "PASSED" : "IN PROGRESS"}</span></div>
          <div className={styles.challengeGrid}>
            <article className={styles.panel}><small>PROFIT TARGET</small><strong className={challenge.profit >= 0 ? styles.good : styles.bad}>{fmtMoney(challenge.profit, currency)}</strong><div className={styles.meter}><i style={{ width: Math.max(0, Math.min(100, challenge.targetProgress)) + "%" }} /></div><span>{pct(challenge.targetPct)} target · {pct(challenge.targetProgress)} progress</span></article>
            <article className={styles.panel}><small>DAILY LOSS</small><strong>{fmtMoney(challenge.dailyLoss, currency)}</strong><div className={styles.meter}><i style={{ width: Math.min(100, challenge.dailyProgress) + "%" }} /></div><span>Limit {fmtMoney(challenge.dailyAmount, currency)}</span></article>
            <article className={styles.panel}><small>OVERALL LOSS</small><strong>{fmtMoney(challenge.totalLoss, currency)}</strong><div className={styles.meter}><i style={{ width: Math.min(100, challenge.totalProgress) + "%" }} /></div><span>Limit {fmtMoney(challenge.totalAmount, currency)}</span></article>
            <article className={styles.panel}><small>TRADING DAYS</small><strong>{challenge.days} / {challengeCfg.days}</strong><div className={styles.meter}><i style={{ width: Math.min(100, challenge.days / Math.max(1, challengeCfg.days) * 100) + "%" }} /></div><span>Hari dengan transaksi close</span></article>
          </div>
          <div className={styles.sectionHead}><div><h2>Challenge preferences</h2><p>Preferensi lokal seperti konfigurasi lama.</p></div></div>
          <div className={styles.challengeSettings}><label>Minimum trading days<input type="number" min="0" value={challengeCfg.days} onChange={(e) => setChallengeCfg((old) => ({ ...old, days: num(e.target.value) }))} /></label><label>Best day contribution max (%)<input type="number" min="0" max="100" value={challengeCfg.consistency} onChange={(e) => setChallengeCfg((old) => ({ ...old, consistency: num(e.target.value) }))} /></label></div>
          <div className={styles.panel + " " + styles.mcPanel}><div className={styles.panelHead}><div><small>MONTE CARLO · HISTORICAL RESAMPLING</small><p>Simulasi mengacak ulang net P/L historis. Ini estimasi skenario, bukan prediksi.</p></div><label>TRADE AHEAD<select value={forecastSteps} onChange={(e) => setForecastSteps(num(e.target.value))}>{[20, 50, 100, 200, 300, 500].map((v) => <option key={v} value={v}>{v}</option>)}</select></label></div>
            {monteCarlo ? <div className={styles.mcGrid}><div><small>CHANCE TARGET</small><b className={styles.good}>{pct(monteCarlo.target)}</b></div><div><small>CHANCE TOTAL LOSS</small><b className={styles.bad}>{pct(monteCarlo.floor)}</b></div><div><small>UNFINISHED</small><b>{pct(monteCarlo.unfinished)}</b></div><div><small>MEDIAN END EQUITY</small><b>{fmtMoney(monteCarlo.median, currency)}</b></div><div><small>P5 / P95 END</small><b>{fmtMoney(monteCarlo.p5, currency)} / {fmtMoney(monteCarlo.p95, currency)}</b></div></div> : <div className={styles.empty}>Monte Carlo membutuhkan minimal 20 closed trade dan modal awal yang valid.</div>}
          </div>
        </> : <div className={styles.empty}>Belum ada data akun yang cukup untuk challenge tracker.</div>}
      </> : null}
      <footer className={styles.footerNote}><span>DATA SOURCE <b>ADMIN MT5 → SNAPSHOT / HISTORY / NEWS EVENTS</b></span><span>Tidak ada command trading yang dikirim dari halaman Risk & Compliance.</span></footer>
    </section>
  );
}
