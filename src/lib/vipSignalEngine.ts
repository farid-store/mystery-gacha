import { FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";
import { effectiveLevel } from "@/lib/server/members";

const STALE_SEC = 45;
const OFFLINE_SEC = 120;

const FJ_PROJECT_ID = "funded-journey";
const FJ_API_KEY = "AIzaSyBgg7ej9CMfb3XbVJynMvZ80mwEzmOv2VA";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FJ_PROJECT_ID}/databases/(default)/documents`;

export type OhlcTuple = [number, number, number, number, number, number];

export interface SignalItem {
  id: string;
  ticket: string;
  layerIndex: number;
  symbol: string;
  dir: "BUY" | "SELL";
  orderType: string;
  tf: string;
  entry: number;
  currentPrice: number | null;
  sl: number;
  tp: number;
  slDistance: number | null;
  tpDistance: number | null;
  distanceUnit: "pts" | "pips";
  rr: string | null;
  riskPct: number | null;
  profitUsd: number | null;
  floatingPct: number | null;
  volume: number;
  timeSec: number;
  holdingSec: number;
  isOpenPosition: boolean;
  missingSlTp: boolean;
}

export interface AlertFeedEntry {
  id: string;
  type: string;
  title: string;
  body: string;
  symbol: string;
  at: string;
}

export interface DailyTradeDetail {
  ticket: string;
  dir: "BUY" | "SELL";
  orderType: string;
  entry: number;
  close: number;
  sl: number;
  tp: number;
  initialSl: number;
  initialTp: number;
  volume: number;
  openTimeSec: number;
  closeTimeSec: number;
  durationSec: number;
  profit: number;
  swap: number;
  commission: number;
  netProfit: number;
  initialRiskMoney: number;
  rMultiple: number | null;
  rNet: number | null;
  exitReason: string;
}

export interface DailyActivityEntry {
  id: string;
  source: "Posisi" | "Order" | "History";
  title: string;
  body: string;
  symbol: string;
  at: string;
  trade?: DailyTradeDetail;
}

export interface RealtimeSignalsPayload {
  accountId: string;
  accountLabel: string;
  connectionStatus: "LIVE" | "STALE" | "OFFLINE";
  updatedAt: number | null;
  sessionNow: string;
  bars: Record<string, OhlcTuple[]>;
  running: SignalItem[];
  pending: SignalItem[];
  dailyHistory: DailyActivityEntry[];
}

interface TrackedPosSnapshot {
  ticket: string;
  symbol: string;
  dir: "BUY" | "SELL";
  entry: number;
  sl: number;
  tp: number;
  lastPrice: number;
  lastProfit: number;
  beNotified?: boolean;
  halfTpNotified?: boolean;
}

interface TrackedOrdSnapshot {
  ticket: string;
  symbol: string;
  dir: "BUY" | "SELL";
  orderType: string;
  entry: number;
  sl: number;
  tp: number;
  nearNotified?: boolean;
}

interface ClosedHistoryRecord {
  ticket: string;
  symbol: string;
  dir: "BUY" | "SELL";
  openPrice: number;
  closePrice: number;
  sl: number;
  tp: number;
  netProfit: number;
  closeReason: string;
  closeTimeSec: number;
}

interface AutoAlertEvent {
  key: string;
  type: string;
  symbol: string;
  title: string;
  body: string;
}

const SUPPORTED_TFS = ["M1", "M3", "M5", "M15", "M30", "H1", "H4"] as const;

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

function toSec(val: unknown): number {
  if (!val) return 0;
  const n = Number(val);
  if (Number.isFinite(n) && n > 0) {
    return n >= 1e12 ? Math.floor(n / 1000) : Math.floor(n);
  }
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed / 1000) : 0;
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

export function getSymbolScale(symbol: string): {
  divisor: number;
  unit: "pts" | "pips";
  nearThreshold: number;
  beTolerance: number;
} {
  const s = symbol.toUpperCase();
  if (/US100|NAS100|USTEC|NDX|US30|DJ30|US500|SPX|GER40|DAX|UK100|JP225|NI225|HK50|BTC|ETH/.test(s)) {
    return { divisor: 1, unit: "pts", nearThreshold: 18, beTolerance: 5 };
  }
  if (/XAU|GOLD|XAG|SILVER/.test(s)) {
    return { divisor: 0.1, unit: "pips", nearThreshold: 2.5, beTolerance: 0.8 };
  }
  if (/JPY/.test(s)) {
    return { divisor: 0.01, unit: "pips", nearThreshold: 0.15, beTolerance: 0.04 };
  }
  return { divisor: 0.0001, unit: "pips", nearThreshold: 0.0015, beTolerance: 0.0004 };
}

function calcDistance(entry: number, target: number, divisor: number): number | null {
  if (entry <= 0 || target <= 0 || divisor <= 0) return null;
  const diff = Math.abs(entry - target) / divisor;
  return Number.isFinite(diff) && diff > 0 ? Number(diff.toFixed(1)) : null;
}

function extractPendingOrders(acc: Record<string, unknown>): Record<string, unknown>[] {
  const candidates: unknown[] = [
    acc.pendingOrders,
    acc.orders,
    acc.pending_orders,
    acc.limitOrders,
  ];
  for (const cand of candidates) {
    if (Array.isArray(cand)) {
      return cand.filter(
        (x): x is Record<string, unknown> => Boolean(x) && typeof x === "object"
      );
    }
  }
  return [];
}

function normalizeBarsMap(raw: unknown): Record<string, OhlcTuple[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: Record<string, OhlcTuple[]> = {};

  for (const key of Object.keys(src)) {
    const upper = key.trim().toUpperCase();
    if (!SUPPORTED_TFS.includes(upper as (typeof SUPPORTED_TFS)[number])) continue;
    const arr = src[key];
    if (!Array.isArray(arr)) continue;

    const cleaned = arr
      .slice(-45)
      .map((row): OhlcTuple | null => {
        if (Array.isArray(row) && row.length >= 5) {
          const sec = toSec(row[0]);
          const o = num(row[1], NaN);
          const h = num(row[2], NaN);
          const l = num(row[3], NaN);
          const c = num(row[4], NaN);
          const v = num(row[5], 0);
          if (sec <= 0 || ![o, h, l, c].every(Number.isFinite)) return null;
          return [sec, o, h, l, c, v];
        }
        if (row && typeof row === "object") {
          const obj = row as Record<string, unknown>;
          const sec = toSec(obj.t ?? obj.time ?? obj.ts ?? 0);
          const o = num(obj.o ?? obj.open, NaN);
          const h = num(obj.h ?? obj.high, NaN);
          const l = num(obj.l ?? obj.low, NaN);
          const c = num(obj.c ?? obj.close, NaN);
          const v = num(obj.v ?? obj.volume ?? obj.tick_volume, 0);
          if (sec <= 0 || ![o, h, l, c].every(Number.isFinite)) return null;
          return [sec, o, h, l, c, v];
        }
        return null;
      })
      .filter((x): x is OhlcTuple => x !== null)
      .sort((a, b) => a[0] - b[0]);

    if (cleaned.length > 0) {
      out[upper] = cleaned;
    }
  }

  return out;
}

function calcRrRatio(entry: number, sl: number, tp: number): string | null {
  if (entry <= 0 || sl <= 0 || tp <= 0) return null;
  const riskDist = Math.abs(entry - sl);
  const rewardDist = Math.abs(tp - entry);
  if (riskDist <= 0 || rewardDist <= 0) return null;
  return `1 : ${(rewardDist / riskDist).toFixed(2)}`;
}

function estimateContractSize(symbol: string): number {
  const s = symbol.toUpperCase();
  if (s.includes("XAU") || s.includes("GOLD")) return 100;
  if (s.includes("XAG") || s.includes("SILVER")) return 5000;
  if (s.includes("US100") || s.includes("NAS") || s.includes("US30") || s.includes("SPX")) return 1;
  if (s.includes("BTC") || s.includes("ETH")) return 1;
  return 100000;
}

function calcRiskPercent(
  item: Record<string, unknown>,
  symbol: string,
  entry: number,
  sl: number,
  volume: number,
  accountBase: number
): number | null {
  const explicitPct = Number(item.riskPct ?? NaN);
  if (Number.isFinite(explicitPct) && explicitPct > 0) return explicitPct;

  const riskMoney = Number(item.riskMoney ?? item.riskAmount ?? NaN);
  if (accountBase > 0 && Number.isFinite(riskMoney) && riskMoney > 0) {
    return (riskMoney / accountBase) * 100;
  }

  if (accountBase <= 0 || entry <= 0 || sl <= 0 || volume <= 0) return null;
  const dist = Math.abs(entry - sl);
  if (dist <= 0) return null;
  const estLoss = dist * volume * estimateContractSize(symbol);
  const pct = (estLoss / accountBase) * 100;
  return Number.isFinite(pct) && pct > 0 ? pct : null;
}

function formatOrderType(rawType: string, dir: "BUY" | "SELL"): string {
  const t = rawType.toUpperCase().replace(/_/g, " ").trim();
  if (t.includes("BUY LIMIT")) return "BUY LIMIT";
  if (t.includes("SELL LIMIT")) return "SELL LIMIT";
  if (t.includes("BUY STOP LIMIT")) return "BUY STOP LIMIT";
  if (t.includes("SELL STOP LIMIT")) return "SELL STOP LIMIT";
  if (t.includes("BUY STOP")) return "BUY STOP";
  if (t.includes("SELL STOP")) return "SELL STOP";
  if (t.includes("LIMIT")) return `${dir} LIMIT`;
  if (t.includes("STOP")) return `${dir} STOP`;
  return t || `${dir} LIMIT`;
}

function pickLiveAccount(
  docs: Array<{ id: string; data: Record<string, unknown> }>,
  nowMs: number
) {
  if (!docs.length) return null;

  const scored = docs.map(({ id, data: raw }) => {
    const data = flattenAccount(raw);
    const updatedMs = toMs(data.updatedAt);
    const ageSec = updatedMs ? Math.max(0, Math.round((nowMs - updatedMs) / 1000)) : null;
    const isLive = ageSec !== null && ageSec <= STALE_SEC;
    const isStale = ageSec !== null && ageSec <= OFFLINE_SEC;
    const eaOn = data.eaEnabled === true ? 1 : 0;

    return { id, data, updatedMs, ageSec, isLive, isStale, eaOn };
  });

  scored.sort((a, b) => {
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    if (a.isLive && b.isLive && a.eaOn !== b.eaOn) return b.eaOn - a.eaOn;
    return b.updatedMs - a.updatedMs;
  });

  return scored[0];
}

function getLatestSymbolPrice(
  bars: Record<string, OhlcTuple[]>,
  fallbackPrice: number
): number {
  for (const tf of SUPPORTED_TFS) {
    const arr = bars[tf];
    if (Array.isArray(arr) && arr.length > 0) {
      const lastClose = arr[arr.length - 1][4];
      if (Number.isFinite(lastClose) && lastClose > 0) return lastClose;
    }
  }
  return fallbackPrice;
}


function getWibDayStartSec(nowMs: number): number {
  const wib = new Date(nowMs + 7 * 60 * 60 * 1000);
  return Math.floor(
    (Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()) -
      7 * 60 * 60 * 1000) / 1000
  );
}

async function fetchTodayTradeActivity(
  accountId: string,
  accountData: Record<string, unknown>,
  nowMs: number
): Promise<DailyActivityEntry[]> {
  const startSec = getWibDayStartSec(nowMs);
  const endSec = startSec + 24 * 60 * 60;
  const entries: DailyActivityEntry[] = [];

  const addEntry = (
    item: Omit<DailyActivityEntry, "at">,
    timestamp: unknown
  ) => {
    const timeSec = toSec(timestamp);
    if (timeSec < startSec || timeSec >= endSec) return;
    entries.push({ ...item, at: new Date(timeSec * 1000).toISOString() });
  };

  const positions = Array.isArray(accountData.positions)
    ? accountData.positions
    : [];
  positions.forEach((raw, index) => {
    if (!raw || typeof raw !== "object") return;
    const p = raw as Record<string, unknown>;
    const symbol = String(p.symbol || accountData.priceSymbol || accountData.symbol || "XAUUSD");
    const rawType = String(p.type || "");
    const dir = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
    const ticket = String(p.ticket ?? index + 1);
    const entry = num(p.priceOpen ?? p.openPrice, 0);
    const sl = num(p.sl, 0);
    const tp = num(p.tp, 0);
    const volume = num(p.volume, 0);
    addEntry(
      {
        id: `position-${ticket}`,
        source: "Posisi",
        title: `Posisi ${dir} ${symbol}`,
        symbol,
        body: `Ticket #${ticket} · Entry ${entry || "—"} · Lot ${volume || "—"} · SL ${sl || "—"} · TP ${tp || "—"}`,
      },
      p.openTime ?? p.timeOpen ?? p.time
    );
  });

  extractPendingOrders(accountData).forEach((o, index) => {
    const symbol = String(o.symbol || accountData.priceSymbol || accountData.symbol || "XAUUSD");
    const rawType = String(o.type ?? o.orderType ?? "");
    const dir = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
    const orderType = formatOrderType(rawType, dir);
    const ticket = String(o.ticket ?? index + 1);
    const entry = num(o.price ?? o.priceOpen ?? o.openPrice, 0);
    const sl = num(o.sl, 0);
    const tp = num(o.tp, 0);
    const volume = num(o.volume, 0);
    addEntry(
      {
        id: `order-${ticket}`,
        source: "Order",
        title: `Order ${orderType} ${symbol}`,
        symbol,
        body: `Ticket #${ticket} · Entry ${entry || "—"} · Lot ${volume || "—"} · SL ${sl || "—"} · TP ${tp || "—"}`,
      },
      o.timeSetup ?? o.openTime ?? o.time ?? o.ts
    );
  });

  try {
    // History harus dibaca dari project funded-journey yang sama dengan Live Portfolio.
    // Gunakan Firestore REST runQuery agar tidak bergantung pada FIREBASE_PROJECT_ID
    // milik Admin SDK website yang dapat menunjuk ke project berbeda.
    const historyRes = await fetch(
      `${FIRESTORE_BASE}/accounts/${encodeURIComponent(accountId)}:runQuery?key=${FJ_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "history" }],
            where: {
              compositeFilter: {
                op: "AND",
                filters: [
                  {
                    fieldFilter: {
                      field: { fieldPath: "closeTime" },
                      op: "GREATER_THAN_OR_EQUAL",
                      value: { integerValue: String(startSec) },
                    },
                  },
                  {
                    fieldFilter: {
                      field: { fieldPath: "closeTime" },
                      op: "LESS_THAN",
                      value: { integerValue: String(endSec) },
                    },
                  },
                ],
              },
            },
            orderBy: [
              {
                field: { fieldPath: "closeTime" },
                direction: "DESCENDING",
              },
            ],
            limit: 4000,
          },
        }),
      }
    );

    if (!historyRes.ok) {
      const detail = await historyRes.text();
      throw new Error(`Firestore funded-journey History ${historyRes.status}: ${detail.slice(0, 300)}`);
    }

    const historyRows = (await historyRes.json()) as Array<{
      document?: Record<string, unknown>;
    }>;

    historyRows.forEach((row) => {
      if (!row.document) return;
      const { id: historyId, data: h } = parseFsDoc(row.document);
      const symbol = String(h.symbol || "XAUUSD");
      const rawType = String(h.type || "");
      const dir = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
      const ticket = String(h.ticket ?? h.positionId ?? historyId);
      const entry = num(h.openPrice ?? h.priceOpen, 0);
      const close = num(h.closePrice ?? h.priceClose, 0);
      const volume = num(h.volume, 0);
      const netProfit = num(h.netProfit ?? h.profit, 0);
      const reason = String(h.exitReason ?? h.reason ?? h.closeReason ?? "");
      const openTimeSec = toSec(h.openTime);
      const closeTimeSec = toSec(h.closeTime);
      addEntry(
        {
          id: `history-${historyId}`,
          source: "History",
          title: `Trade ditutup · ${dir} ${symbol}`,
          symbol,
          body: `Ticket #${ticket} · ${entry || "—"} → ${close || "—"} · Lot ${volume || "—"} · P/L ${netProfit >= 0 ? "+" : "-"}${Math.abs(netProfit).toFixed(2)}${reason ? ` · ${reason}` : ""}`,
          trade: {
            ticket,
            dir,
            orderType: rawType || dir,
            entry,
            close,
            sl: num(h.sl, 0),
            tp: num(h.tp, 0),
            initialSl: num(h.initialSl, 0),
            initialTp: num(h.initialTp, 0),
            volume,
            openTimeSec,
            closeTimeSec,
            durationSec: num(h.durationSec, openTimeSec && closeTimeSec ? Math.max(0, closeTimeSec - openTimeSec) : 0),
            profit: num(h.profit, 0),
            swap: num(h.swap, 0),
            commission: num(h.commission, 0),
            netProfit,
            initialRiskMoney: num(h.initialRiskMoney, 0),
            rMultiple: Number.isFinite(Number(h.rMultiple)) ? num(h.rMultiple) : null,
            rNet: Number.isFinite(Number(h.rNet)) ? num(h.rNet) : null,
            exitReason: reason,
          },
        },
        h.closeTime
      );
    });
  } catch (error) {
    console.error("Gagal membaca riwayat trading hari ini dari funded-journey:", error);
  }

  return entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 4000);
}


export interface TradeReplayBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  symbol: string;
  tf: string;
}

export async function fetchTradeDetailFromFj(ticket: string): Promise<{
  trade: DailyTradeDetail | null;
  bars: TradeReplayBar[];
}> {
  if (!ticket) return { trade: null, bars: [] };
  const accountRes = await fetch(
    `${FIRESTORE_BASE}/accounts?pageSize=10&key=${FJ_API_KEY}`,
    { cache: "no-store" }
  );
  if (!accountRes.ok) throw new Error(`Firestore account lookup ${accountRes.status}`);
  const accountJson = (await accountRes.json()) as { documents?: Record<string, unknown>[] };
  const chosen = pickLiveAccount((accountJson.documents || []).map(parseFsDoc), Date.now());
  if (!chosen) return { trade: null, bars: [] };
  const accountId = chosen.id;
  const docUrl = `${FIRESTORE_BASE}/accounts/${encodeURIComponent(accountId)}/history/${encodeURIComponent(ticket)}?key=${FJ_API_KEY}`;
  const tradeRes = await fetch(docUrl, { cache: "no-store" });
  if (tradeRes.status === 404) return { trade: null, bars: [] };
  if (!tradeRes.ok) throw new Error(`Firestore trade detail ${tradeRes.status}`);

  const { data: h } = parseFsDoc((await tradeRes.json()) as Record<string, unknown>);
  const symbol = String(h.symbol || "XAUUSD");
  const rawType = String(h.type || "");
  const dir: "BUY" | "SELL" = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
  const openTimeSec = toSec(h.openTime);
  const closeTimeSec = toSec(h.closeTime);
  const trade: DailyTradeDetail = {
    ticket: String(h.ticket ?? ticket),
    dir,
    orderType: rawType || dir,
    entry: num(h.openPrice ?? h.priceOpen, 0),
    close: num(h.closePrice ?? h.priceClose, 0),
    sl: num(h.sl, 0),
    tp: num(h.tp, 0),
    initialSl: num(h.initialSl, 0),
    initialTp: num(h.initialTp, 0),
    volume: num(h.volume, 0),
    openTimeSec,
    closeTimeSec,
    durationSec: num(h.durationSec, openTimeSec && closeTimeSec ? Math.max(0, closeTimeSec - openTimeSec) : 0),
    profit: num(h.profit, 0),
    swap: num(h.swap, 0),
    commission: num(h.commission, 0),
    netProfit: num(h.netProfit ?? h.profit, 0),
    initialRiskMoney: num(h.initialRiskMoney, 0),
    rMultiple: Number.isFinite(Number(h.rMultiple)) ? num(h.rMultiple) : null,
    rNet: Number.isFinite(Number(h.rNet)) ? num(h.rNet) : null,
    exitReason: String(h.exitReason ?? h.reason ?? h.closeReason ?? ""),
  };

  if (!openTimeSec || !closeTimeSec) return { trade, bars: [] };
  const padBefore = Math.max(3 * 3600, Math.min(86400 * 2, (closeTimeSec - openTimeSec) * 0.8));
  const padAfter = Math.max(6 * 3600, Math.min(86400 * 2, (closeTimeSec - openTimeSec) * 2 + 6 * 3600));
  const fromSec = Math.max(1, Math.floor(openTimeSec - padBefore));
  const endSec = Math.ceil(closeTimeSec + padAfter);
  const queryUrl = `${FIRESTORE_BASE}/accounts/${encodeURIComponent(accountId)}:runQuery?key=${FJ_API_KEY}`;
  const query = async (limit: number, ranged: boolean) => {
    const filters = ranged ? [
      { fieldFilter: { field: { fieldPath: "time" }, op: "GREATER_THAN_OR_EQUAL", value: { integerValue: String(fromSec) } } },
      { fieldFilter: { field: { fieldPath: "time" }, op: "LESS_THAN_OR_EQUAL", value: { integerValue: String(endSec) } } },
    ] : [];
    const structuredQuery: Record<string, unknown> = {
      from: [{ collectionId: "marketBars" }],
      orderBy: [{ field: { fieldPath: "time" }, direction: ranged ? "ASCENDING" : "DESCENDING" }],
      limit,
    };
    if (filters.length) structuredQuery.where = { compositeFilter: { op: "AND", filters } };
    const response = await fetch(queryUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ structuredQuery }),
    });
    if (!response.ok) throw new Error(`Firestore marketBars ${response.status}`);
    return (await response.json()) as Array<{ document?: Record<string, unknown> }>;
  };

  let rows: Array<{ document?: Record<string, unknown> }> = [];
  try {
    rows = await query(500, true);
    if (!rows.some((row) => row.document)) rows = await query(250, false);
  } catch (error) {
    console.warn("Gagal membaca OHLC trade replay:", error);
    try { rows = await query(250, false); } catch { rows = []; }
  }

  const normSymbol = (value: unknown) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const wanted = normSymbol(symbol);
  const bars = rows.flatMap((row) => {
    if (!row.document) return [];
    const { data: b } = parseFsDoc(row.document);
    const time = toSec(b.time ?? b.ts ?? b.t);
    const open = num(b.open ?? b.o, NaN);
    const high = num(b.high ?? b.h, NaN);
    const low = num(b.low ?? b.l, NaN);
    const close = num(b.close ?? b.c, NaN);
    const barSymbol = String(b.symbol || "");
    const got = normSymbol(barSymbol);
    if (!time || ![open, high, low, close].every(Number.isFinite)) return [];
    if (got && wanted && got !== wanted && !got.startsWith(wanted) && !wanted.startsWith(got)) return [];
    if (time < fromSec || time > endSec) return [];
    return [{
      time, open, high, low, close,
      symbol: barSymbol || symbol,
      tf: String(b.timeframe ?? b.tf ?? "").toUpperCase(),
    }];
  }).sort((a, b) => a.time - b.time);

  return { trade, bars };
}

export async function fetchRealtimeSignalsFromFj(
  nowMs: number,
  preferredAccountId?: string
): Promise<{
  payload: RealtimeSignalsPayload | null;
  rawAccountData: Record<string, unknown> | null;
}> {
  const accountId = String(preferredAccountId || "").trim();
  const accountUrl = accountId
    ? `${FIRESTORE_BASE}/accounts/${encodeURIComponent(accountId)}?key=${FJ_API_KEY}`
    : `${FIRESTORE_BASE}/accounts?pageSize=10&key=${FJ_API_KEY}`;
  const accRes = await fetch(accountUrl, { cache: "no-store" });

  if (accountId && accRes.status === 404) {
    return { payload: null, rawAccountData: null };
  }
  if (!accRes.ok) {
    throw new Error(`Firestore REST error ${accRes.status}`);
  }

  const accJson = (await accRes.json()) as Record<string, unknown> & {
    documents?: Record<string, unknown>[];
  };
  const rawDocs = accountId
    ? [parseFsDoc(accJson)]
    : (accJson.documents || []).map(parseFsDoc);
  const chosen = pickLiveAccount(rawDocs, nowMs);
  if (!chosen) return { payload: null, rawAccountData: null };

  const { id, data, updatedMs, isLive, isStale } = chosen;
  const nowSec = Math.floor(nowMs / 1000);

  const connectionStatus: "LIVE" | "STALE" | "OFFLINE" = isLive
    ? "LIVE"
    : isStale
      ? "STALE"
      : "OFFLINE";

  const allowPositions = isLive || isStale;

  const balance = num(data.balance, 0);
  const equity = num(data.equity, balance);
  const startBal = num(data.startingBalance ?? data.initialBalance, 0);
  const accountBase =
    balance > 0 ? balance : equity > 0 ? equity : startBal > 0 ? startBal : 0;

  const positions = allowPositions && Array.isArray(data.positions) ? data.positions : [];
  const rawPending = allowPositions ? extractPendingOrders(data) : [];
  const bars = normalizeBarsMap(data.bars);
  const latestMarketPrice = getLatestSymbolPrice(
    bars,
    num(data.bid ?? data.price ?? data.lastPrice, 0)
  );

  const running: SignalItem[] = positions.map((rawPos, idx) => {
    const p = (rawPos && typeof rawPos === "object" ? rawPos : {}) as Record<string, unknown>;
    const openSec = toSec(p.openTime ?? p.timeOpen ?? p.time ?? 0);
    const heldFromField = num(p.heldSeconds, NaN);
    const holdingSec =
      openSec > 0
        ? Math.max(0, nowSec - openSec)
        : Number.isFinite(heldFromField) && heldFromField > 0
          ? Math.round(heldFromField)
          : 0;

    const symbol = String(p.symbol || data.priceSymbol || data.symbol || "XAUUSD");
    const rawType = String(p.type || "");
    const dir: "BUY" | "SELL" = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
    const entry = num(p.priceOpen ?? p.openPrice, 0);
    const currentPrice = num(p.priceCurrent ?? latestMarketPrice, 0);
    const sl = num(p.sl, 0);
    const tp = num(p.tp, 0);
    const volume = num(p.volume, 0);
    const profitUsd = num(p.profit, 0);
    const floatingPct = accountBase > 0 ? (profitUsd / accountBase) * 100 : null;
    const riskPct = calcRiskPercent(p, symbol, entry, sl, volume, accountBase);
    const rr = calcRrRatio(entry, sl, tp);
    const scale = getSymbolScale(symbol);

    return {
      id: `pos-${String(p.ticket ?? idx)}`,
      ticket: String(p.ticket ?? idx + 1),
      layerIndex: idx + 1,
      symbol,
      dir,
      orderType: dir,
      tf: "M1",
      entry,
      currentPrice: currentPrice > 0 ? currentPrice : null,
      sl,
      tp,
      slDistance: calcDistance(entry, sl, scale.divisor),
      tpDistance: calcDistance(entry, tp, scale.divisor),
      distanceUnit: scale.unit,
      rr,
      riskPct,
      profitUsd,
      floatingPct,
      volume,
      timeSec: openSec,
      holdingSec,
      isOpenPosition: true,
      missingSlTp: sl <= 0 || tp <= 0,
    };
  });

  const dailyHistory = await fetchTodayTradeActivity(id, data, nowMs);

  const pending: SignalItem[] = rawPending.map((o, idx) => {
    const setupSec = toSec(o.timeSetup ?? o.openTime ?? o.time ?? o.ts ?? 0);
    const holdingSec = setupSec > 0 ? Math.max(0, nowSec - setupSec) : 0;
    const symbol = String(o.symbol || data.priceSymbol || data.symbol || "XAUUSD");
    const rawType = String(o.type ?? o.orderType ?? "");
    const dir: "BUY" | "SELL" = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
    const orderType = formatOrderType(rawType, dir);
    const entry = num(o.price ?? o.priceOpen ?? o.openPrice, 0);
    const currentPrice = num(o.priceCurrent ?? latestMarketPrice, 0);
    const sl = num(o.sl, 0);
    const tp = num(o.tp, 0);
    const volume = num(o.volume, 0);
    const riskPct = calcRiskPercent(o, symbol, entry, sl, volume, accountBase);
    const rr = calcRrRatio(entry, sl, tp);
    const scale = getSymbolScale(symbol);

    return {
      id: `ord-${String(o.ticket ?? idx)}`,
      ticket: String(o.ticket ?? idx + 1),
      layerIndex: idx + 1,
      symbol,
      dir,
      orderType,
      tf: "M1",
      entry,
      currentPrice: currentPrice > 0 ? currentPrice : null,
      sl,
      tp,
      slDistance: calcDistance(entry, sl, scale.divisor),
      tpDistance: calcDistance(entry, tp, scale.divisor),
      distanceUnit: scale.unit,
      rr,
      riskPct,
      profitUsd: null,
      floatingPct: null,
      volume,
      timeSec: setupSec,
      holdingSec,
      isOpenPosition: false,
      missingSlTp: sl <= 0 || tp <= 0,
    };
  });

  return {
    payload: {
      accountId: id,
      accountLabel: String(
        data.accountLabel || (data.login ? `MT5 ${data.login}` : `MT5 ${id}`)
      ),
      connectionStatus,
      updatedAt: updatedMs || null,
      sessionNow: String(data.sessionNow || "").replace(/^Sesi:\s*/i, ""),
      bars,
      running,
      pending,
      dailyHistory,
    },
    rawAccountData: data,
  };
}

async function fetchClosedHistoryMap(
  accountId: string,
  rawAccountData: Record<string, unknown> | null
) {
  const map = new Map<string, ClosedHistoryRecord>();

  const inlineHistory = Array.isArray(rawAccountData?.recentHistory)
    ? rawAccountData.recentHistory
    : Array.isArray(rawAccountData?.closedTrades)
      ? rawAccountData.closedTrades
      : [];

  for (const row of inlineHistory) {
    if (!row || typeof row !== "object") continue;
    const hd = row as Record<string, unknown>;
    const ticket = String(hd.ticket ?? hd.positionId ?? hd.order ?? "").trim();
    if (!ticket) continue;
    const rawType = String(hd.type || "").toLowerCase();
    map.set(ticket, {
      ticket,
      symbol: String(hd.symbol || "XAUUSD"),
      dir: rawType.includes("sell") ? "SELL" : "BUY",
      openPrice: num(hd.openPrice ?? hd.priceOpen, 0),
      closePrice: num(hd.closePrice ?? hd.priceClose, 0),
      sl: num(hd.sl, 0),
      tp: num(hd.tp, 0),
      netProfit: num(hd.netProfit ?? hd.profit, 0),
      closeReason: String(hd.reason ?? hd.closeReason ?? hd.comment ?? "").toUpperCase(),
      closeTimeSec: toSec(hd.closeTime ?? 0),
    });
  }


  try {
    const histRes = await fetch(
      `${FIRESTORE_BASE}/accounts/${encodeURIComponent(accountId)}/history?pageSize=25&key=${FJ_API_KEY}`,
      { cache: "no-store" }
    );
    if (histRes.ok) {
      const histJson = (await histRes.json()) as { documents?: Record<string, unknown>[] };
      for (const rawDoc of histJson.documents || []) {
        const { id, data: hd } = parseFsDoc(rawDoc);
        const ticket = String(hd.ticket ?? hd.positionId ?? id ?? "").trim();
        if (!ticket) continue;
        const rawType = String(hd.type || "").toLowerCase();
        map.set(ticket, {
          ticket,
          symbol: String(hd.symbol || "XAUUSD"),
          dir: rawType.includes("sell") ? "SELL" : "BUY",
          openPrice: num(hd.openPrice ?? hd.priceOpen, 0),
          closePrice: num(hd.closePrice ?? hd.priceClose, 0),
          sl: num(hd.sl, 0),
          tp: num(hd.tp, 0),
          netProfit: num(hd.netProfit ?? hd.profit, 0),
          closeReason: String(hd.reason ?? hd.closeReason ?? hd.comment ?? "").toUpperCase(),
          closeTimeSec: toSec(hd.closeTime ?? 0),
        });
      }
    }
  } catch {
    // Fallback ke estimasi harga terakhir
  }

  return map;
}


const VIP_PUSH_QUEUE = "vipSignalPushQueue";
const VIP_PUSH_MAX_ATTEMPTS = 6;
const VIP_PUSH_RETRY_DELAYS_MS = [30_000, 120_000, 300_000, 900_000, 3_600_000, 3_600_000];

interface VipPushRecipient {
  token: string;
  userIds: string[];
}

function asDateMs(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const date = (value as { toDate: () => Date }).toDate();
    return date instanceof Date ? date.getTime() : 0;
  }
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

async function processVipSignalPushQueue(
  db: ReturnType<typeof adminDb>
): Promise<void> {
  const queueSnap = await db.collection(VIP_PUSH_QUEUE)
    .where("nextAttemptAt", "<=", new Date())
    .limit(100)
    .get();

  const messaging = getMessaging();

  for (const queueDoc of queueSnap.docs) {
    const queueRef = queueDoc.ref;
    const claimed = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(queueRef);
      if (!fresh.exists) return null;
      const data = fresh.data() || {};
      if (data.status !== "pending") return null;
      if (asDateMs(data.nextAttemptAt) > Date.now()) return null;
      if (asDateMs(data.leaseUntil) > Date.now()) return null;

      const attempts = Number(data.attempts || 0) + 1;
      tx.update(queueRef, {
        leaseUntil: new Date(Date.now() + 60_000),
        attempts,
        updatedAt: new Date(),
      });
      return {
        attempts,
        title: String(data.title || "Golden Break Signal"),
        body: String(data.body || ""),
        eventKey: String(data.eventKey || fresh.id),
        recipients: Array.isArray(data.pendingRecipients)
          ? data.pendingRecipients as VipPushRecipient[]
          : [],
      };
    });

    if (!claimed) continue;
    if (claimed.recipients.length === 0) {
      await queueRef.update({
        status: "completed",
        pendingRecipients: [],
        leaseUntil: null,
        completedAt: new Date(),
        updatedAt: new Date(),
      });
      continue;
    }

    const pendingRecipients: VipPushRecipient[] = [];
    const sentTokens: string[] = [];
    const invalidTokens: VipPushRecipient[] = [];
    let lastError = "";

    for (let offset = 0; offset < claimed.recipients.length; offset += 500) {
      const batch = claimed.recipients.slice(offset, offset + 500);
      try {
        const result = await messaging.sendEachForMulticast({
          tokens: batch.map((recipient) => recipient.token),
          data: {
            title: claimed.title,
            body: claimed.body,
            url: "/",
            tag: claimed.eventKey,
          },
          webpush: {
            headers: { Urgency: "high" },
            notification: {
              title: claimed.title,
              body: claimed.body,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: claimed.eventKey,
              data: { url: "/" },
            },
          },
          apns: {
            headers: { "apns-priority": "10" },
            payload: {
              aps: {
                alert: { title: claimed.title, body: claimed.body },
                sound: "default",
              },
            },
          },
        });

        result.responses.forEach((item, index) => {
          const recipient = batch[index];
          if (item.success) {
            sentTokens.push(recipient.token);
            return;
          }
          const code = item.error?.code || "";
          if (
            code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token"
          ) {
            invalidTokens.push(recipient);
          } else {
            pendingRecipients.push(recipient);
            lastError = code || item.error?.message || "FCM delivery failed";
          }
        });
      } catch (error) {
        pendingRecipients.push(...batch);
        lastError = error instanceof Error ? error.message : String(error);
      }
    }

    if (invalidTokens.length > 0) {
      const staleByUid = new Map<string, Set<string>>();
      for (const recipient of invalidTokens) {
        for (const uid of recipient.userIds) {
          const set = staleByUid.get(uid) || new Set<string>();
          set.add(recipient.token);
          staleByUid.set(uid, set);
        }
      }
      await Promise.all(
        Array.from(staleByUid.entries()).map(([uid, tokens]) =>
          db.collection("users").doc(uid).set(
            { fcmTokens: FieldValue.arrayRemove(...Array.from(tokens)) },
            { merge: true }
          )
        )
      );
    }

    const exhausted = pendingRecipients.length > 0 &&
      claimed.attempts >= VIP_PUSH_MAX_ATTEMPTS;
    const status = pendingRecipients.length === 0
      ? "completed"
      : exhausted
        ? "exhausted"
        : "pending";
    const delayIndex = Math.min(claimed.attempts - 1, VIP_PUSH_RETRY_DELAYS_MS.length - 1);
    const queueUpdate: Record<string, unknown> = {
      status,
      pendingRecipients,
      nextAttemptAt: status === "pending"
        ? new Date(Date.now() + VIP_PUSH_RETRY_DELAYS_MS[delayIndex])
        : null,
      leaseUntil: null,
      lastError: lastError || null,
      completedAt: status === "completed" ? new Date() : null,
      exhaustedAt: status === "exhausted" ? new Date() : null,
      updatedAt: new Date(),
    };
    if (sentTokens.length > 0) {
      queueUpdate.sentTokens = FieldValue.arrayUnion(...sentTokens);
    }
    if (invalidTokens.length > 0) {
      queueUpdate.invalidTokens = FieldValue.arrayUnion(
        ...invalidTokens.map((item) => item.token)
      );
    }
    await queueRef.update(queueUpdate);
  }
}

export async function retryVipSignalPushQueue(): Promise<void> {
  await processVipSignalPushQueue(adminDb());
}

export async function syncAndDispatchVipAlerts(
  payload: RealtimeSignalsPayload,
  rawAccountData: Record<string, unknown> | null = null
): Promise<{ eventsDispatched: number }> {
  const db = adminDb();

  // Retry queue is processed on every realtime sync, even while MT5 is offline.
  await processVipSignalPushQueue(db).catch((error) =>
    console.error("VIP push retry queue processing error:", error)
  );

  if (payload.connectionStatus !== "LIVE") {
    return { eventsDispatched: 0 };
  }

  // Use the same admin allowlist as the UI and manual test endpoint.
  // The old VIP/admin queries missed allowlisted super-admins whose user
  // document did not also contain level="vip" or isAdmin=true.
  const adminEmails = new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );

  const recipientMap = new Map<string, Set<string>>();
  let recipientCursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;

  // Read all push-enabled users in pages; do not stop after the first 200.
  while (true) {
    let recipientQuery = db.collection("users")
      .where("pushEnabled", "==", true)
      .orderBy("__name__")
      .limit(500);
    if (recipientCursor) recipientQuery = recipientQuery.startAfter(recipientCursor);

    const recipientSnap = await recipientQuery.get();
    if (recipientSnap.empty) break;
    recipientCursor = recipientSnap.docs[recipientSnap.docs.length - 1];

    for (const doc of recipientSnap.docs) {
      const data = doc.data() as {
        level?: unknown;
        levelExpiresAt?: unknown;
        isAdmin?: unknown;
        email?: unknown;
        emailLower?: unknown;
        fcmTokens?: unknown;
      };
      const email = String(data.emailLower ?? data.email ?? "").trim().toLowerCase();
      const isAllowlistedAdmin = email.length > 0 && adminEmails.has(email);
      const isVip = effectiveLevel({
        level: data.level,
        levelExpiresAt: data.levelExpiresAt,
      }) === "vip";

      if (!isVip && data.isAdmin !== true && !isAllowlistedAdmin) continue;
      if (!Array.isArray(data.fcmTokens)) continue;

      for (const rawToken of data.fcmTokens) {
        if (typeof rawToken !== "string") continue;
        const token = rawToken.trim();
        if (!token) continue;
        const userIds = recipientMap.get(token) || new Set<string>();
        userIds.add(doc.id);
        recipientMap.set(token, userIds);
      }
    }

    if (recipientSnap.size < 500) break;
  }
  const recipients: VipPushRecipient[] = Array.from(recipientMap.entries()).map(
    ([token, userIds]) => ({ token, userIds: Array.from(userIds) })
  );
  const stateRef = db.collection("system").doc("vipSignalTracker");
  const preSnap = await stateRef.get();
  const preData = (preSnap.data() || {}) as {
    accountId?: string;
    positions?: Record<string, TrackedPosSnapshot>;
  };

  const hadPositions =
    preData.accountId === payload.accountId && preData.positions
      ? Object.keys(preData.positions)
      : [];
  const currentTicketSet = new Set(payload.running.map((r) => r.ticket));
  const hasAnyClosedTicket = hadPositions.some((t) => !currentTicketSet.has(t));

  const closedHistoryMap = hasAnyClosedTicket
    ? await fetchClosedHistoryMap(payload.accountId, rawAccountData)
    : new Map<string, ClosedHistoryRecord>();

  const events = await db.runTransaction(async (tx) => {
    const snap = await tx.get(stateRef);
    const prev = (snap.data() || {}) as {
      accountId?: string;
      positions?: Record<string, TrackedPosSnapshot>;
      pending?: Record<string, TrackedOrdSnapshot>;
      recentAlerts?: AlertFeedEntry[];
    };

    const prevPosMap =
      prev.accountId === payload.accountId && prev.positions ? prev.positions : {};
    const prevOrdMap =
      prev.accountId === payload.accountId && prev.pending ? prev.pending : {};
    const prevFeed = Array.isArray(prev.recentAlerts) ? prev.recentAlerts : [];

    const nextPosMap: Record<string, TrackedPosSnapshot> = {};
    const nextOrdMap: Record<string, TrackedOrdSnapshot> = {};
    const evList: AutoAlertEvent[] = [];

    for (const r of payload.running) {
      if (!r.ticket) continue;
      const oldPos = prevPosMap[r.ticket];
      const curPx = r.currentPrice ?? oldPos?.lastPrice ?? r.entry;
      const scale = getSymbolScale(r.symbol);

      let beNotified = Boolean(oldPos?.beNotified);
      let halfTpNotified = Boolean(oldPos?.halfTpNotified);

      if (!oldPos) {
        const baseKey = `open:${payload.accountId}:${r.ticket}`;
        const noSlTpWarning =
          r.sl <= 0 || r.tp <= 0
            ? " · ⚠️ SL/TP Belum Dipasang, Gunakan Risk Management!"
            : "";

        evList.push({
          key: `${baseKey}:detail`,
          type: "SIGNAL_OPEN",
          symbol: r.symbol,
          title: `Sinyal Masuk · ${r.symbol} ${r.dir}`,
          body: `Entry ${r.entry} · SL ${r.sl || "Belum dipasang"} · TP ${
            r.tp || "Belum dipasang"
          }${r.rr ? ` · R:R ${r.rr}` : ""}${noSlTpWarning}`,
        });

        evList.push({
          key: `${baseKey}:reminder`,
          type: "REMINDER",
          symbol: r.symbol,
          title:
            r.sl <= 0 || r.tp <= 0
              ? `Pengingat VIP · Posisi Berjalan (Tanpa SL/TP)`
              : `Pengingat VIP · Posisi Berjalan`,
          body:
            r.sl <= 0 || r.tp <= 0
              ? `Posisi ${r.symbol} (${r.dir}) berjalan tanpa SL/TP. Harap terapkan Risk Management!`
              : `Ada sinyal baru / posisi ${r.symbol} (${r.dir}) sedang berjalan. Cek detailnya di portal.`,
        });
      } else {
        const slChanged = Math.abs((oldPos.sl || 0) - (r.sl || 0)) > 1e-6;
        const tpChanged = Math.abs((oldPos.tp || 0) - (r.tp || 0)) > 1e-6;

        if (slChanged || tpChanged) {
          const wasMissing = oldPos.sl <= 0 || oldPos.tp <= 0;
          const nowComplete = r.sl > 0 && r.tp > 0;
          const isBeMove =
            r.sl > 0 &&
            Math.abs(r.sl - r.entry) <= scale.beTolerance &&
            (r.profitUsd ?? 0) >= 0;

          if (isBeMove && !beNotified) {
            beNotified = true;
            evList.push({
              key: `be:${payload.accountId}:${r.ticket}`,
              type: "BREAK_EVEN",
              symbol: r.symbol,
              title: `Break-Even (BE) · ${r.symbol} ${r.dir}`,
              body: `Risiko diamankan! SL digeser ke area Break-Even @ ${r.sl} (Entry ${r.entry}).`,
            });
          } else {
            evList.push({
              key: `edit:${payload.accountId}:${r.ticket}:${r.sl}:${r.tp}`,
              type: "SL_TP_EDITED",
              symbol: r.symbol,
              title:
                wasMissing && nowComplete
                  ? `SL & TP Dipasang · ${r.symbol} ${r.dir}`
                  : `SL / TP Posisi Di-Edit · ${r.symbol} ${r.dir}`,
              body: `Update proteksi posisi #${r.ticket}: SL ${r.sl || "—"} · TP ${
                r.tp || "—"
              }${r.rr ? ` · R:R ${r.rr}` : ""}`,
            });
          }
        }

        if (!halfTpNotified && r.tp > 0 && r.entry > 0 && curPx > 0) {
          const totalTargetDist = Math.abs(r.tp - r.entry);
          const currentProgress =
            r.dir === "BUY" ? curPx - r.entry : r.entry - curPx;
          if (totalTargetDist > 0 && currentProgress >= totalTargetDist * 0.5) {
            halfTpNotified = true;
            evList.push({
              key: `half_tp:${payload.accountId}:${r.ticket}`,
              type: "HALF_TP",
              symbol: r.symbol,
              title: `50% Menuju TP · ${r.symbol} ${r.dir}`,
              body: `Harga sudah menempuh ≥50% target TP (${r.tp}). Pertimbangkan amankan profit / geser SL ke BE.`,
            });
          }
        }
      }

      nextPosMap[r.ticket] = {
        ticket: r.ticket,
        symbol: r.symbol,
        dir: r.dir,
        entry: r.entry,
        sl: r.sl,
        tp: r.tp,
        lastPrice: curPx,
        lastProfit: r.profitUsd ?? 0,
        beNotified,
        halfTpNotified,
      };
    }

    for (const o of payload.pending) {
      if (!o.ticket) continue;
      const oldOrd = prevOrdMap[o.ticket];
      const curPx = o.currentPrice ?? 0;
      const scale = getSymbolScale(o.symbol);
      let nearNotified = Boolean(oldOrd?.nearNotified);

      if (!oldOrd) {
        const baseKey = `ord_new:${payload.accountId}:${o.ticket}`;
        evList.push({
          key: `${baseKey}:detail`,
          type: "PENDING_NEW",
          symbol: o.symbol,
          title: `Pending Order · ${o.symbol} ${o.orderType}`,
          body: `Entry ${o.entry} · SL ${o.sl || "—"} · TP ${o.tp || "—"}${
            o.rr ? ` · R:R ${o.rr}` : ""
          }`,
        });
        evList.push({
          key: `${baseKey}:reminder`,
          type: "REMINDER",
          symbol: o.symbol,
          title: `Pengingat VIP · Limit Order Baru`,
          body: `Ada ${o.orderType} baru dipasang pada ${o.symbol} @ ${o.entry}. Pantau eksekusinya sekarang.`,
        });
      } else {
        const entryChanged = Math.abs((oldOrd.entry || 0) - (o.entry || 0)) > 1e-6;
        const slChanged = Math.abs((oldOrd.sl || 0) - (o.sl || 0)) > 1e-6;
        const tpChanged = Math.abs((oldOrd.tp || 0) - (o.tp || 0)) > 1e-6;

        if (entryChanged || slChanged || tpChanged) {
          if (entryChanged) {
            nearNotified = false;
          }
          evList.push({
            key: `ord_edit:${payload.accountId}:${o.ticket}:${o.entry}:${o.sl}:${o.tp}`,
            type: "PENDING_EDITED",
            symbol: o.symbol,
            title: `Pending Order Di-Edit · ${o.symbol} ${o.orderType}`,
            body: `Entry ${o.entry} · SL ${o.sl || "—"} · TP ${o.tp || "—"}${
              o.rr ? ` · R:R ${o.rr}` : ""
            }`,
          });
        }

        if (!nearNotified && curPx > 0 && o.entry > 0) {
          const distToEntry = Math.abs(curPx - o.entry);
          if (distToEntry <= scale.nearThreshold) {
            nearNotified = true;
            evList.push({
              key: `ord_near:${payload.accountId}:${o.ticket}`,
              type: "PENDING_NEAR",
              symbol: o.symbol,
              title: `Harga Mendekati Limit · ${o.symbol}`,
              body: `Harga (${curPx}) mendekati zona entry ${o.orderType} @ ${o.entry}. Siap pantau eksekusi di chart!`,
            });
          }
        }
      }

      nextOrdMap[o.ticket] = {
        ticket: o.ticket,
        symbol: o.symbol,
        dir: o.dir,
        orderType: o.orderType,
        entry: o.entry,
        sl: o.sl,
        tp: o.tp,
        nearNotified,
      };
    }

    for (const [ticket, oldPos] of Object.entries(prevPosMap)) {
      if (nextPosMap[ticket]) continue;

      const histMatch = closedHistoryMap.get(ticket);

      if (histMatch) {
        const reason = histMatch.closeReason;
        const closePx = histMatch.closePrice || oldPos.lastPrice;
        const pnlStr = `${histMatch.netProfit >= 0 ? "+" : "-"}$${Math.abs(
          histMatch.netProfit
        ).toFixed(2)}`;

        const isTp =
          reason.includes("TP") ||
          (oldPos.tp > 0 &&
            closePx > 0 &&
            ((oldPos.dir === "BUY" && closePx >= oldPos.tp) ||
              (oldPos.dir === "SELL" && closePx <= oldPos.tp)));

        const isSl =
          !isTp &&
          (reason.includes("SL") ||
            (oldPos.sl > 0 &&
              closePx > 0 &&
              ((oldPos.dir === "BUY" && closePx <= oldPos.sl) ||
                (oldPos.dir === "SELL" && closePx >= oldPos.sl))));

        if (isTp) {
          evList.push({
            key: `tp:${payload.accountId}:${ticket}`,
            type: "HIT_TP",
            symbol: oldPos.symbol,
            title: `Kena TP · ${oldPos.symbol} ${oldPos.dir}`,
            body: `Target tercapai @ ${closePx || oldPos.tp} (Entry ${oldPos.entry} · ${pnlStr})`,
          });
        } else if (isSl) {
          evList.push({
            key: `sl:${payload.accountId}:${ticket}`,
            type: "HIT_SL",
            symbol: oldPos.symbol,
            title: `Kena SL · ${oldPos.symbol} ${oldPos.dir}`,
            body: `Stop Loss tersentuh @ ${closePx || oldPos.sl} (Entry ${oldPos.entry} · ${pnlStr})`,
          });
        } else {
          evList.push({
            key: `close:${payload.accountId}:${ticket}`,
            type: "MANUAL_CLOSE",
            symbol: oldPos.symbol,
            title: `Posisi Ditutup · ${oldPos.symbol} ${oldPos.dir}`,
            body: `Posisi ditutup @ ${closePx} (Entry ${oldPos.entry} · Hasil ${pnlStr})`,
          });
        }
      } else {
        const hitTpByPrice =
          oldPos.tp > 0 &&
          oldPos.lastPrice > 0 &&
          ((oldPos.dir === "BUY" && oldPos.lastPrice >= oldPos.tp) ||
            (oldPos.dir === "SELL" && oldPos.lastPrice <= oldPos.tp));

        const hitSlByPrice =
          oldPos.sl > 0 &&
          oldPos.lastPrice > 0 &&
          ((oldPos.dir === "BUY" && oldPos.lastPrice <= oldPos.sl) ||
            (oldPos.dir === "SELL" && oldPos.lastPrice >= oldPos.sl));

        const isTp = oldPos.lastProfit > 0 || hitTpByPrice;
        const isSl = !isTp && (oldPos.lastProfit < 0 || hitSlByPrice);

        if (isTp) {
          evList.push({
            key: `tp:${payload.accountId}:${ticket}`,
            type: "HIT_TP",
            symbol: oldPos.symbol,
            title: `Kena TP · ${oldPos.symbol} ${oldPos.dir}`,
            body: `Target tercapai @ ${oldPos.tp || oldPos.lastPrice} (Entry ${oldPos.entry})`,
          });
        } else if (isSl) {
          evList.push({
            key: `sl:${payload.accountId}:${ticket}`,
            type: "HIT_SL",
            symbol: oldPos.symbol,
            title: `Kena SL · ${oldPos.symbol} ${oldPos.dir}`,
            body: `Stop Loss tersentuh @ ${oldPos.sl || oldPos.lastPrice} (Entry ${oldPos.entry})`,
          });
        } else {
          evList.push({
            key: `close:${payload.accountId}:${ticket}`,
            type: "MANUAL_CLOSE",
            symbol: oldPos.symbol,
            title: `Posisi Ditutup · ${oldPos.symbol} ${oldPos.dir}`,
            body: `Posisi #${ticket} (Entry ${oldPos.entry}) telah ditutup.`,
          });
        }
      }
    }

    for (const [ticket, oldOrd] of Object.entries(prevOrdMap)) {
      if (nextOrdMap[ticket]) continue;
      evList.push({
        key: `ord_del:${payload.accountId}:${ticket}`,
        type: "ORDER_DELETED",
        symbol: oldOrd.symbol,
        title: `Order Dihapus · ${oldOrd.symbol} ${oldOrd.orderType}`,
        body: `Pending order @ ${oldOrd.entry} (#${ticket}) telah dihapus/dibatalkan.`,
      });
    }

    const nowIso = new Date().toISOString();
    const newFeedItems: AlertFeedEntry[] = evList.map((ev) => ({
      id: ev.key,
      type: ev.type,
      title: ev.title,
      body: ev.body,
      symbol: ev.symbol,
      at: nowIso,
    }));

    const mergedFeed = [...newFeedItems, ...prevFeed].slice(0, 15);

    // Persist inbox events in the same transaction as the tracker state.
    // Deterministic IDs make retries idempotent and prevent duplicate inbox items.
    for (const ev of evList) {
      tx.set(db.collection("notifications").doc(ev.key), {
        audience: "vip",
        userId: null,
        title: ev.title,
        body: ev.body,
        category: "trading_signals",
        deepLink: "/",
        source: "vip_signal_engine",
        eventType: ev.type,
        createdAt: nowIso,
      });

      tx.set(db.collection(VIP_PUSH_QUEUE).doc(ev.key), {
        eventKey: ev.key,
        eventType: ev.type,
        title: ev.title,
        body: ev.body,
        status: recipients.length > 0 ? "pending" : "completed",
        pendingRecipients: recipients,
        sentTokens: [],
        invalidTokens: [],
        attempts: 0,
        nextAttemptAt: recipients.length > 0 ? new Date() : null,
        leaseUntil: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    tx.set(
      stateRef,
      {
        accountId: payload.accountId,
        positions: nextPosMap,
        pending: nextOrdMap,
        recentAlerts: mergedFeed,
        updatedAt: nowIso,
      },
      { merge: false }
    );

    return evList;
  });

  // Newly-created queue records are eligible immediately; later syncs retry
  // transient failures without re-sending to devices that already succeeded.
  await processVipSignalPushQueue(db).catch((error) =>
    console.error("VIP push queue delivery error:", error)
  );

  return { eventsDispatched: events.length };
}

export async function getRecentAlertFeed(limitCount = 15): Promise<AlertFeedEntry[]> {
  const db = adminDb();
  const snap = await db.collection("system").doc("vipSignalTracker").get();
  const list = Array.isArray(snap.data()?.recentAlerts)
    ? (snap.data()?.recentAlerts as AlertFeedEntry[])
    : [];
  return list.slice(0, limitCount);
}

