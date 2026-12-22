import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

type Row = Record<string, any> & { id: string };
type CleanBar = { time: number; open: number; high: number; low: number; close: number; symbol: string; timeframe: string };
const MTF_FRAMES = ["M5", "M15", "M30", "H1", "H4", "D1"] as const;
const BINANCE_SYMBOLS: Record<string, string> = { XAUUSD: "XAUUSDT", XAUUSDT: "XAUUSDT", QQQUSD: "QQQUSDT", QQQUSDT: "QQQUSDT" };
const BINANCE_INTERVALS: Record<string, string> = { M1: "1m", M5: "5m", M15: "15m", M30: "30m", H1: "1h", H4: "4h", D1: "1d", W1: "1w" };

function millis(value: any): number {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  if (value && typeof value.seconds === "number") return value.seconds * 1000;
  if (value && typeof value._seconds === "number") return value._seconds * 1000;
  if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
  if (typeof value === "string") return Date.parse(value) || 0;
  return 0;
}
function normalized(value: unknown) { return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
function cleanBar(row: Row): CleanBar | null {
  const rawTime = row.time ?? row.ts ?? row.t ?? row.date;
  const time = typeof rawTime === "number" ? (rawTime > 1e12 ? Math.floor(rawTime / 1000) : rawTime) : Math.floor(millis(rawTime) / 1000);
  const open = Number(row.open ?? row.o), high = Number(row.high ?? row.h);
  const low = Number(row.low ?? row.l), close = Number(row.close ?? row.c);
  if (!(time > 0) || ![open, high, low, close].every(Number.isFinite)) return null;
  if (high < Math.max(open, close, low) || low > Math.min(open, close, high)) return null;
  return { time, open, high, low, close, symbol: String(row.symbol ?? ""), timeframe: String(row.timeframe ?? row.tf ?? "").toUpperCase() };
}
function mtfSummary(bars: CleanBar[]) {
  if (bars.length < 20) return { direction: "insufficient", sample: bars.length, last: bars[bars.length - 1]?.close ?? null, changePct: null };
  const recent = bars.slice(-20), last = recent[recent.length - 1].close;
  const mean = recent.reduce((sum, bar) => sum + bar.close, 0) / recent.length;
  const changePct = recent[0].close ? ((last - recent[0].close) / recent[0].close) * 100 : 0;
  return { direction: last > mean ? "bullish" : last < mean ? "bearish" : "neutral", sample: bars.length, last, mean, changePct };
}
async function getBinanceBars(symbol: string, timeframe: string): Promise<CleanBar[]> {
  const interval = BINANCE_INTERVALS[timeframe];
  if (!interval) throw new Error("unsupported_binance_timeframe");

  // XAUUSDT and QQQUSDT are Binance TradFi perpetual pairs, not Spot symbols.
  // Query the TradFi perpetual continuous-contract feed first. The standard
  // Futures klines endpoint is retained as a compatibility fallback only.
  const common = { interval, limit: "1500" };
  const candidates = [
    {
      url: "https://fapi.binance.com/fapi/v1/continuousKlines?" +
        new URLSearchParams({ pair: symbol, contractType: "TRADIFI_PERPETUAL", ...common }).toString(),
      label: "Binance TradFi perpetual",
    },
    {
      url: "https://fapi.binance.com/fapi/v1/klines?" +
        new URLSearchParams({ symbol, ...common }).toString(),
      label: "Binance USDⓈ-M Futures",
    },
  ];
  let lastError = "binance_ohlc_unavailable";
  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate.url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(9000),
        cache: "no-store",
      });
      const payload = await response.json() as unknown;
      if (!response.ok) {
        const detail = payload && typeof payload === "object" && "msg" in payload
          ? String((payload as { msg?: unknown }).msg || "")
          : "";
        const code = payload && typeof payload === "object" && "code" in payload
          ? String((payload as { code?: unknown }).code ?? "")
          : "";
        lastError = code === "-1121" ? "binance_tradfi_symbol_unavailable" :
          detail || (response.status === 400 ? "binance_symbol_or_interval_unavailable" : "binance_ohlc_unavailable");
        console.warn("[Market Analysis] Binance OHLC host failed:", candidate.label, response.status, code, detail);
        continue;
      }
      if (!Array.isArray(payload) || payload.length === 0) {
        lastError = "binance_ohlc_empty";
        continue;
      }
      const bars = payload.map((row: any) => ({
        time: Math.floor(Number(row?.[0]) / 1000),
        open: Number(row?.[1]),
        high: Number(row?.[2]),
        low: Number(row?.[3]),
        close: Number(row?.[4]),
        symbol,
        timeframe,
      })).filter((bar: CleanBar) =>
        bar.time > 0 &&
        [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite) &&
        bar.high >= Math.max(bar.open, bar.close, bar.low) &&
        bar.low <= Math.min(bar.open, bar.close, bar.high)
      ).sort((a: CleanBar, b: CleanBar) => a.time - b.time);
      if (bars.length) {
        console.info("[Market Analysis] Binance OHLC source:", candidate.label, { symbol, timeframe, count: bars.length });
        return bars;
      }
      lastError = "invalid_binance_ohlc_payload";
    } catch (error) {
      lastError = "binance_ohlc_unavailable";
      console.warn("[Market Analysis] Binance OHLC request failed:", candidate.label, error);
    }
  }
  throw new Error(lastError);
}
async function getBinancePayload(symbol: string, timeframe: string) {
  const frames = Array.from(new Set([timeframe, ...MTF_FRAMES]));
  // A failure on an auxiliary timeframe must not take down the selected chart.
  // Only the timeframe explicitly requested by the user is mandatory.
  const settled = await Promise.allSettled(frames.map(tf => getBinanceBars(symbol, tf)));
  const byFrame: Record<string, CleanBar[]> = {};
  let requestedError: unknown = null;
  settled.forEach((result, index) => {
    const tf = frames[index];
    if (result.status === "fulfilled") byFrame[tf] = result.value;
    else {
      byFrame[tf] = [];
      if (tf === timeframe) requestedError = result.reason;
      console.warn("[Market Analysis] Binance auxiliary timeframe unavailable:", { symbol, timeframe: tf, error: result.reason });
    }
  });
  if (requestedError) throw requestedError;
  const selectedBars = byFrame[timeframe] ?? [];
  if (!selectedBars.length) throw new Error("binance_ohlc_unavailable");
  return {
    bars: selectedBars,
    mtf: Object.fromEntries(MTF_FRAMES.map(tf => [tf, mtfSummary(byFrame[tf] ?? [])])),
    status: "live",
    account: null,
    receivedAt: Date.now(),
    available: true,
    requested: { symbol, timeframe },
    source: "binance-public-market-data",
    sourceLabel: "Binance TradFi perpetual · Futures",
  };
}

export async function GET(request: Request) {
  const access = await verifyMt5ApiAccess("market-analysis");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const url = new URL(request.url);
  const symbol = normalized(url.searchParams.get("symbol") || "XAUUSD");
  const timeframe = String(url.searchParams.get("timeframe") || "M15").toUpperCase();
  const source = String(url.searchParams.get("source") || "mt5").toLowerCase();
  if (!/^[A-Z0-9]{3,20}$/.test(symbol) || !/^(M1|M5|M15|M30|H1|H4|D1|W1)$/.test(timeframe) || !["mt5", "binance"].includes(source)) {
    return NextResponse.json({ error: "invalid_market_query" }, { status: 400 });
  }
  if (source === "binance") {
    const contractSymbol = BINANCE_SYMBOLS[symbol];
    if (!contractSymbol) return NextResponse.json({ error: "binance_supports_only_xauusdt_and_qqqusdt" }, { status: 400 });
    try {
      const payload = await getBinancePayload(contractSymbol, timeframe);
      return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "binance_ohlc_unavailable";
      console.error("[Market Analysis] Binance OHLC read failed:", error);
      const status = message === "binance_tradfi_contract_not_trading" ? 503 : 502;
      return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
    }
  }
  try {
    const db = mt5SourceDb();
    const accountsSnap = await db.collection("accounts").get();
    const accounts: Row[] = accountsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    const now = Date.now();
    const selected = accounts.sort((a, b) => {
      const ar = millis(a.receivedAt), br = millis(b.receivedAt);
      const aa = ar ? Math.max(0, now - ar) : Infinity, ba = br ? Math.max(0, now - br) : Infinity;
      const al = aa <= 20000, bl = ba <= 20000;
      if (al !== bl) return al ? -1 : 1;
      const arecent = aa > 20000 && aa <= 60000, brecent = ba > 20000 && ba <= 60000;
      if (arecent !== brecent) return arecent ? -1 : 1;
      if (ar !== br) return br - ar;
      const au = millis(a.updatedAt), bu = millis(b.updatedAt);
      return bu !== au ? bu - au : a.id.localeCompare(b.id);
    })[0];
    if (!selected) return NextResponse.json({ bars: [], status: "no_account", account: null, source: "admin-mt5-marketBars", sourceLabel: "Admin MT5" });
    const barsRef = db.collection("accounts").doc(selected.id).collection("marketBars");
    const symbolMatches = (bar: CleanBar) => {
      const s = normalized(bar.symbol);
      return !!s && (s === symbol || (Math.min(s.length, symbol.length) >= 6 && (s.startsWith(symbol) || symbol.startsWith(s))));
    };
    const snapshot = await barsRef.where("timeframe", "==", timeframe).get();
    const all = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Row[];
    const bars = all.map(cleanBar).filter((bar): bar is CleanBar => !!bar)
      .filter((bar) => symbolMatches(bar) && bar.timeframe === timeframe)
      .sort((a, b) => a.time - b.time).slice(-300);
    const mtfSnapshots = await Promise.all(MTF_FRAMES.map(tf => barsRef.where("timeframe", "==", tf).get()));
    const mtf = Object.fromEntries(MTF_FRAMES.map((tf, index) => {
      const tfBars = mtfSnapshots[index].docs.map(doc => cleanBar({ id: doc.id, ...doc.data() } as Row))
        .filter((bar): bar is CleanBar => !!bar).filter(bar => symbolMatches(bar) && bar.timeframe === tf)
        .sort((a, b) => a.time - b.time).slice(-50);
      return [tf, mtfSummary(tfBars)];
    }));
    const received = millis(selected.receivedAt), age = received ? Math.max(0, now - received) : Infinity;
    return NextResponse.json({
      bars, mtf, status: age <= 20000 ? "live" : age <= 60000 ? "stale" : "offline",
      account: { id: selected.id, label: String(selected.accountLabel || selected.name || selected.id) },
      receivedAt: received || null, available: bars.length > 0, requested: { symbol, timeframe },
      source: "admin-mt5-marketBars", sourceLabel: "Admin MT5 · marketBars",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[Market Analysis] OHLC read failed:", error);
    return NextResponse.json({ error: "market_bars_unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
