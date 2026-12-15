import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 60_000;
const STALE_ALLOW_MS = 300_000;
const STALE_SEC = 45;
const OFFLINE_SEC = 120;

const FJ_PROJECT_ID = "funded-journey";
const FJ_API_KEY = "AIzaSyBgg7ej9CMfb3XbVJynMvZ80mwEzmOv2VA";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FJ_PROJECT_ID}/databases/(default)/documents`;

type ConnectionStatus = "LIVE" | "STALE" | "OFFLINE";

interface RecentTradeItem {
  symbol: string;
  side: "BUY" | "SELL";
  volume: number;
  closeTimeSec: number;
  durationSec: number;
  moveValue: number | null;
  moveUnit: "pts" | "pips";
  netProfitUsd: number;
  returnPct: number | null;
  isWin: boolean;
}

interface TopPairItem {
  symbol: string;
  trades: number;
  volume: number;
  winRatePct: number;
  netProfitUsd: number;
}

interface MtfTrendItem {
  tf: string;
  dir: number;
  valid: boolean;
}

interface PortfolioPayload {
  accountId: string;
  label: string;
  broker: string;
  leverage: string;
  currency: string;
  primaryPair: string;
  connectionStatus: ConnectionStatus;
  lastUpdatedMs: number | null;
  ageSec: number | null;
  eaEnabled: boolean;
  eaVersion: string;
  sessionNow: string;
  guardStatus: "SAFE" | "GUARD_ACTIVE" | "LOCKOUT" | "NEWS_BLACKOUT";
  openPositionsCount: number;
  balance: number;
  equity: number;
  startingBalance: number;
  netProfitUsd: number;
  floatingProfitUsd: number;
  floatingPct: number | null;
  profitPct: number | null;
  profitTargetPct: number | null;
  targetProgressPct: number | null;
  winRatePct: number | null;
  profitFactor: number | null;
  winsCount: number;
  lossesCount: number;
  totalTrades: number;
  totalVolume: number;
  avgDurationSec: number;
  tradingDays: number;
  dailyLossPct: number;
  dailyLossLimitPct: number;
  overallLossPct: number;
  overallLossLimitPct: number;
  topPairs: TopPairItem[];
  mtfSummary: MtfTrendItem[];
  recentTrades: RecentTradeItem[];
}

let cachedPayload: { at: number; data: PortfolioPayload | null } = {
  at: 0,
  data: null,
};
let inflightPromise: Promise<PortfolioPayload | null> | null = null;

function fromFsValue(val: unknown): unknown {
  if (!val || typeof val !== "object") return null;
  const v = val as Record<string, unknown>;
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return Boolean(v.booleanValue);
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("stringValue" in v) return String(v.stringValue);
  if ("timestampValue" in v) return Date.parse(String(v.timestampValue));
  if ("mapValue" in v) {
    const fields = ((v.mapValue as Record<string, unknown>)?.fields || {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = fromFsValue(fv);
    }
    return out;
  }
  if ("arrayValue" in v) {
    const values = ((v.arrayValue as Record<string, unknown>)?.values || []) as unknown[];
    return values.map(fromFsValue);
  }
  return null;
}

function parseFsDoc(doc: Record<string, unknown>): { id: string; data: Record<string, unknown> } {
  const name = String(doc.name || "");
  const id = name.split("/").pop() || "";
  const fields = (doc.fields || {}) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  for (const [k, fv] of Object.entries(fields)) {
    data[k] = fromFsValue(fv);
  }
  return { id, data };
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val < 1e12 ? val * 1000 : val;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function num(v: unknown, fallback = 0): number {
  if (v === null || v === undefined) return fallback;
  if (typeof v === "number") return Number.isFinite(v) ? v : fallback;
  const cleaned = Number(String(v).replace(/[^0-9.eE+-]/g, ""));
  return Number.isFinite(cleaned) ? cleaned : fallback;
}

function flattenAccount(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  if (raw.account && typeof raw.account === "object") {
    const nested = raw.account as Record<string, unknown>;
    Object.keys(nested).forEach((k) => {
      if (out[k] == null) out[k] = nested[k];
    });
  }
  return out;
}

function getSymbolScale(symbol: string): { divisor: number; unit: "pts" | "pips" } {
  const s = symbol.toUpperCase();
  if (/US100|NAS100|USTEC|NDX|US30|DJ30|US500|SPX|GER40|DAX|UK100|JP225|NI225|HK50|BTC|ETH/.test(s)) {
    return { divisor: 1, unit: "pts" };
  }
  if (/XAU|GOLD|XAG|SILVER/.test(s)) {
    return { divisor: 0.1, unit: "pips" };
  }
  if (/JPY/.test(s)) {
    return { divisor: 0.01, unit: "pips" };
  }
  return { divisor: 0.0001, unit: "pips" };
}

function pickBestAccount(
  docs: Array<{ id: string; data: Record<string, unknown> }>,
  nowMs: number
) {
  if (!docs.length) return null;

  const scored = docs.map(({ id, data: raw }) => {
    const data = flattenAccount(raw);
    const updatedMs = toMs(data.updatedAt);
    const ageSec = updatedMs ? Math.max(0, Math.round((nowMs - updatedMs) / 1000)) : null;
    const isLive = ageSec !== null && ageSec <= STALE_SEC;
    const eaOn = data.eaEnabled === true ? 1 : 0;

    return { id, data, updatedMs, ageSec, isLive, eaOn };
  });

  scored.sort((a, b) => {
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    if (a.isLive && b.isLive && a.eaOn !== b.eaOn) return b.eaOn - a.eaOn;
    return b.updatedMs - a.updatedMs;
  });

  return scored[0];
}

async function fetchPortfolioPayload(now: number): Promise<PortfolioPayload | null> {
  const accRes = await fetch(`${FIRESTORE_BASE}/accounts?pageSize=10&key=${FJ_API_KEY}`, {
    cache: "no-store",
  });

  if (!accRes.ok) {
    throw new Error(`Firestore REST error ${accRes.status}`);
  }

  const accJson = (await accRes.json()) as { documents?: Record<string, unknown>[] };
  const rawDocs = (accJson.documents || []).map(parseFsDoc);

  const chosen = pickBestAccount(rawDocs, now);
  if (!chosen) return null;

  const { id, data, updatedMs, ageSec } = chosen;

  const balance = num(data.balance, 0);
  const equity = num(data.equity, balance);
  const floatingProfitUsd = num(data.floatingProfit, equity - balance);
  const startingBalance = num(data.startingBalance ?? data.initialBalance, 0);
  const baseModal = startingBalance > 0 ? startingBalance : balance;

  const profitPct =
    data.profitPct != null && Number.isFinite(Number(data.profitPct))
      ? Number(data.profitPct)
      : startingBalance > 0
        ? ((equity - startingBalance) / startingBalance) * 100
        : null;

  const profitTargetPct =
    data.profitTargetPct != null && Number.isFinite(Number(data.profitTargetPct))
      ? Number(data.profitTargetPct)
      : null;

  const targetProgressPct =
    profitPct !== null && profitTargetPct !== null && profitTargetPct > 0
      ? Math.max(0, Math.min(100, (profitPct / profitTargetPct) * 100))
      : null;

  const floatingPct = baseModal > 0 ? (floatingProfitUsd / baseModal) * 100 : null;

  const statsObj =
    data.stats && typeof data.stats === "object"
      ? (data.stats as Record<string, unknown>)
      : {};

  let totalTrades = num(statsObj.totalTrades, 0);
  let winRatePct: number | null =
    statsObj.winRate != null && Number.isFinite(Number(statsObj.winRate))
      ? Number(statsObj.winRate)
      : null;
  let profitFactor: number | null =
    statsObj.profitFactor != null && Number.isFinite(Number(statsObj.profitFactor))
      ? Number(statsObj.profitFactor)
      : null;
  let totalVolume = num(statsObj.totalVolume, 0);
  let netProfitUsd =
    startingBalance > 0
      ? Number((equity - startingBalance).toFixed(2))
      : num(statsObj.netProfit, 0);

  let winsCount = 0;
  let lossesCount = 0;
  let avgDurationSec = 0;
  let tradingDays = num(data.tradingDays, 0);
  let topPairs: TopPairItem[] = [];
  let recentTrades: RecentTradeItem[] = [];

  // Ambil maksimal 150 history terbaru saja agar baca dokumen tetap hemat
  const histRes = await fetch(
    `${FIRESTORE_BASE}/accounts/${encodeURIComponent(id)}/history?pageSize=150&key=${FJ_API_KEY}`,
    { cache: "no-store" }
  );

  if (histRes.ok) {
    const histJson = (await histRes.json()) as { documents?: Record<string, unknown>[] };
    const histDocs = (histJson.documents || [])
      .map(parseFsDoc)
      .sort((a, b) => num(b.data.closeTime, 0) - num(a.data.closeTime, 0));

    if (histDocs.length > 0) {
      let grossWin = 0;
      let grossLoss = 0;
      let netSum = 0;
      let volSum = 0;
      let durSum = 0;
      const daySet = new Set<string>();
      const pairAgg = new Map<
        string,
        { symbol: string; trades: number; volume: number; wins: number; netProfitUsd: number }
      >();

      histDocs.forEach(({ data: hd }) => {
        const p = num(hd.netProfit, 0);
        const v = num(hd.volume, 0);
        const ct = num(hd.closeTime, 0);
        const ot = num(hd.openTime, 0);
        const dur = num(hd.durationSec, ct > ot ? ct - ot : 0);
        const sym = String(hd.symbol || "").trim() || "UNKNOWN";

        netSum += p;
        volSum += v;
        durSum += dur;
        if (ct > 0) {
          daySet.add(new Date(ct * 1000).toISOString().slice(0, 10));
        }

        if (p > 0) {
          winsCount += 1;
          grossWin += p;
        } else if (p < 0) {
          lossesCount += 1;
          grossLoss += Math.abs(p);
        }

        const cur = pairAgg.get(sym) || {
          symbol: sym,
          trades: 0,
          volume: 0,
          wins: 0,
          netProfitUsd: 0,
        };
        cur.trades += 1;
        cur.volume += v;
        if (p > 0) cur.wins += 1;
        cur.netProfitUsd += p;
        pairAgg.set(sym, cur);
      });

      if (!totalTrades) totalTrades = histDocs.length;
      if (winRatePct === null) winRatePct = (winsCount / histDocs.length) * 100;
      if (profitFactor === null) {
        profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? grossWin : 0;
      }
      if (!totalVolume) totalVolume = volSum;
      avgDurationSec = Math.round(durSum / histDocs.length);
      if (startingBalance <= 0 && !Number.isFinite(Number(statsObj.netProfit))) {
        netProfitUsd = Number(netSum.toFixed(2));
      }
      if (daySet.size > 0 && !tradingDays) tradingDays = daySet.size;

      topPairs = [...pairAgg.values()]
        .sort((a, b) => b.trades - a.trades || b.netProfitUsd - a.netProfitUsd)
        .slice(0, 5)
        .map((item) => ({
          symbol: item.symbol,
          trades: item.trades,
          volume: Number(item.volume.toFixed(2)),
          winRatePct: Number(((item.wins / item.trades) * 100).toFixed(1)),
          netProfitUsd: Number(item.netProfitUsd.toFixed(2)),
        }));

      recentTrades = histDocs.slice(0, 5).map(({ data: hd }) => {
        const sideRaw = String(hd.type || "").toLowerCase();
        const side: "BUY" | "SELL" = sideRaw.includes("sell") ? "SELL" : "BUY";
        const openPx = num(hd.openPrice, 0);
        const closePx = num(hd.closePrice, 0);
        const net = num(hd.netProfit, 0);
        const ct = num(hd.closeTime, 0);
        const ot = num(hd.openTime, 0);
        const sym = String(hd.symbol || "UNKNOWN").trim();
        const { divisor, unit } = getSymbolScale(sym);

        const rawDiff =
          openPx > 0 && closePx > 0
            ? (side === "BUY" ? closePx - openPx : openPx - closePx) / divisor
            : null;

        return {
          symbol: sym,
          side,
          volume: num(hd.volume, 0),
          closeTimeSec: ct,
          durationSec: num(hd.durationSec, ct > ot ? ct - ot : 0),
          moveValue:
            rawDiff !== null && Number.isFinite(rawDiff)
              ? Number(rawDiff.toFixed(1))
              : null,
          moveUnit: unit,
          netProfitUsd: Number(net.toFixed(2)),
          returnPct: baseModal > 0 ? Number(((net / baseModal) * 100).toFixed(2)) : null,
          isWin: net >= 0,
        };
      });
    }
  }

  const primaryPair = topPairs[0]?.symbol || String(data.priceSymbol || "US100");

  const rawMtf = Array.isArray(data.mtf) ? data.mtf : [];
  const mtfSummary: MtfTrendItem[] = rawMtf
    .map((item) => {
      const m = (item || {}) as Record<string, unknown>;
      return {
        tf: String(m.tf || ""),
        dir: num(m.dir, 0),
        valid: m.valid !== false,
      };
    })
    .filter((m) => m.tf);

  const positions = Array.isArray(data.positions) ? data.positions : [];
  const connectionStatus: ConnectionStatus =
    ageSec !== null && ageSec <= STALE_SEC
      ? "LIVE"
      : ageSec !== null && ageSec <= OFFLINE_SEC
        ? "STALE"
        : "OFFLINE";

  const guardStatus =
    data.lockout === true
      ? "LOCKOUT"
      : data.newsBlackout === true
        ? "NEWS_BLACKOUT"
        : data.lossGuardTriggered === true
          ? "GUARD_ACTIVE"
          : "SAFE";

  return {
    accountId: id,
    label: String(data.accountLabel || `MT5 ${id}`),
    broker: String(data.company || data.server || "MT5"),
    leverage: data.leverage ? `1:${data.leverage}` : "—",
    currency: String(data.currency || "USD"),
    primaryPair,
    connectionStatus,
    lastUpdatedMs: updatedMs || null,
    ageSec,
    eaEnabled: data.eaEnabled === true,
    eaVersion: data.eaVersion ? `v${data.eaVersion}` : "",
    sessionNow: String(data.sessionNow || "").replace(/^Sesi:\s*/i, ""),
    guardStatus,
    openPositionsCount: positions.length,
    balance: Number(balance.toFixed(2)),
    equity: Number(equity.toFixed(2)),
    startingBalance: Number(startingBalance.toFixed(2)),
    netProfitUsd,
    floatingProfitUsd: Number(floatingProfitUsd.toFixed(2)),
    floatingPct: floatingPct !== null ? Number(floatingPct.toFixed(2)) : null,
    profitPct,
    profitTargetPct,
    targetProgressPct,
    winRatePct,
    profitFactor,
    winsCount,
    lossesCount,
    totalTrades,
    totalVolume: Number(totalVolume.toFixed(2)),
    avgDurationSec,
    tradingDays,
    dailyLossPct: num(data.dailyLossPct, 0),
    dailyLossLimitPct: num(data.dailyLossLimitPct, 0),
    overallLossPct: num(data.overallLossPct, 0),
    overallLossLimitPct: num(data.overallLossLimitPct, 0),
    topPairs,
    mtfSummary,
    recentTrades,
  };
}

export async function GET() {
  const now = Date.now();

  // Cache segar (60 detik): tanpa read Firestore sama sekali
  if (cachedPayload.data && now - cachedPayload.at < CACHE_TTL_MS) {
    return NextResponse.json({ item: cachedPayload.data, cached: true });
  }

  // Deduplikasi request paralel agar tidak menembak Firestore berkali-kali bersamaan
  if (!inflightPromise) {
    inflightPromise = fetchPortfolioPayload(now)
      .then((fresh) => {
        cachedPayload = { at: Date.now(), data: fresh };
        return fresh;
      })
      .finally(() => {
        inflightPromise = null;
      });
  }

  try {
    const item = await inflightPromise;
    return NextResponse.json({ item, cached: false });
  } catch (err) {
    console.error("GET /api/admin/live-portofolio error:", err);
    // Fallback ke cache lama bila ada (maks 5 menit) agar tetap tampil dan hemat read
    if (cachedPayload.data && now - cachedPayload.at < STALE_ALLOW_MS) {
      return NextResponse.json({ item: cachedPayload.data, cached: true, staleFallback: true });
    }
    return NextResponse.json(
      { item: null, error: "Gagal memuat ringkasan portofolio live" },
      { status: 500 }
    );
  }
}
