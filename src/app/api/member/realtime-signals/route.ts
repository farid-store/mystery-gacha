import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 15_000;
const STALE_ALLOW_MS = 90_000;
const STALE_SEC = 45;
const OFFLINE_SEC = 120;

const FJ_PROJECT_ID = "funded-journey";
const FJ_API_KEY = "AIzaSyBgg7ej9CMfb3XbVJynMvZ80mwEzmOv2VA";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FJ_PROJECT_ID}/databases/(default)/documents`;

type OhlcTuple = [number, number, number, number, number, number];

interface SignalItem {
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
  rr: string | null;
  riskPct: number | null;
  profitUsd: number | null;
  floatingPct: number | null;
  volume: number;
  timeSec: number;
  holdingSec: number;
  isOpenPosition: boolean;
}

interface RealtimeSignalsPayload {
  accountId: string;
  accountLabel: string;
  connectionStatus: "LIVE" | "STALE" | "OFFLINE";
  updatedAt: number | null;
  sessionNow: string;
  bars: Record<string, OhlcTuple[]>;
  running: SignalItem[];
  pending: SignalItem[];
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
}

interface TrackedOrdSnapshot {
  ticket: string;
  symbol: string;
  orderType: string;
  entry: number;
  sl: number;
  tp: number;
}

interface AutoAlertEvent {
  key: string;
  title: string;
  body: string;
}

let cachedSignals: { at: number; data: RealtimeSignalsPayload | null } = {
  at: 0,
  data: null,
};
let inflightSignals: Promise<RealtimeSignalsPayload | null> | null = null;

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

async function fetchRealtimeSignalsFromFj(nowMs: number): Promise<RealtimeSignalsPayload | null> {
  const accRes = await fetch(
    `${FIRESTORE_BASE}/accounts?pageSize=10&key=${FJ_API_KEY}`,
    { cache: "no-store" }
  );

  if (!accRes.ok) {
    throw new Error(`Firestore REST error ${accRes.status}`);
  }

  const accJson = (await accRes.json()) as { documents?: Record<string, unknown>[] };
  const rawDocs = (accJson.documents || []).map(parseFsDoc);
  const chosen = pickLiveAccount(rawDocs, nowMs);
  if (!chosen) return null;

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
    const currentPrice = num(p.priceCurrent ?? data.bid, 0);
    const sl = num(p.sl, 0);
    const tp = num(p.tp, 0);
    const volume = num(p.volume, 0);
    const profitUsd = num(p.profit, 0);
    const floatingPct = accountBase > 0 ? (profitUsd / accountBase) * 100 : null;
    const riskPct = calcRiskPercent(p, symbol, entry, sl, volume, accountBase);
    const rr = calcRrRatio(entry, sl, tp);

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
      rr,
      riskPct,
      profitUsd,
      floatingPct,
      volume,
      timeSec: openSec,
      holdingSec,
      isOpenPosition: true,
    };
  });

  const pending: SignalItem[] = rawPending.map((o, idx) => {
    const setupSec = toSec(o.timeSetup ?? o.openTime ?? o.time ?? o.ts ?? 0);
    const holdingSec = setupSec > 0 ? Math.max(0, nowSec - setupSec) : 0;
    const symbol = String(o.symbol || data.priceSymbol || data.symbol || "XAUUSD");
    const rawType = String(o.type ?? o.orderType ?? "");
    const dir: "BUY" | "SELL" = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
    const orderType = formatOrderType(rawType, dir);
    const entry = num(o.price ?? o.priceOpen ?? o.openPrice, 0);
    const sl = num(o.sl, 0);
    const tp = num(o.tp, 0);
    const volume = num(o.volume, 0);
    const riskPct = calcRiskPercent(o, symbol, entry, sl, volume, accountBase);
    const rr = calcRrRatio(entry, sl, tp);

    return {
      id: `ord-${String(o.ticket ?? idx)}`,
      ticket: String(o.ticket ?? idx + 1),
      layerIndex: idx + 1,
      symbol,
      dir,
      orderType,
      tf: "M1",
      entry,
      currentPrice: null,
      sl,
      tp,
      rr,
      riskPct,
      profitUsd: null,
      floatingPct: null,
      volume,
      timeSec: setupSec,
      holdingSec,
      isOpenPosition: false,
    };
  });

  return {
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
  };
}

/**
 * Deteksi otomatis:
 * 1. Sinyal / Posisi baru masuk -> 2 pesan berbeda (detail sinyal + pengingat posisi berjalan)
 * 2. Pending order baru dipasang -> 2 pesan berbeda (detail order + pengingat limit baru)
 * 3. Posisi tertutup -> Kena TP atau Kena SL (1 pesan hasil)
 * 4. Pending order dihapus / dibatalkan (1 pesan status)
 */
async function syncAndDispatchVipAlerts(
  db: FirebaseFirestore.Firestore,
  payload: RealtimeSignalsPayload
) {
  if (payload.connectionStatus !== "LIVE") return;

  const stateRef = db.collection("system").doc("vipSignalTracker");

  const events = await db.runTransaction(async (tx) => {
    const snap = await tx.get(stateRef);
    const prev = (snap.data() || {}) as {
      accountId?: string;
      positions?: Record<string, TrackedPosSnapshot>;
      pending?: Record<string, TrackedOrdSnapshot>;
    };

    const prevPosMap =
      prev.accountId === payload.accountId && prev.positions ? prev.positions : {};
    const prevOrdMap =
      prev.accountId === payload.accountId && prev.pending ? prev.pending : {};

    const nextPosMap: Record<string, TrackedPosSnapshot> = {};
    const nextOrdMap: Record<string, TrackedOrdSnapshot> = {};
    const evList: AutoAlertEvent[] = [];

    // 1. Posisi aktif & sinyal entry langsung yang baru masuk
    for (const r of payload.running) {
      if (!r.ticket) continue;
      nextPosMap[r.ticket] = {
        ticket: r.ticket,
        symbol: r.symbol,
        dir: r.dir,
        entry: r.entry,
        sl: r.sl,
        tp: r.tp,
        lastPrice: r.currentPrice ?? r.entry,
        lastProfit: r.profitUsd ?? 0,
      };

      if (!prevPosMap[r.ticket]) {
        const baseKey = `open:${payload.accountId}:${r.ticket}`;
        evList.push({
          key: `${baseKey}:detail`,
          title: `Sinyal Masuk · ${r.symbol} ${r.dir}`,
          body: `Entry ${r.entry} · SL ${r.sl || "—"} · TP ${r.tp || "—"}${
            r.rr ? ` · R:R ${r.rr}` : ""
          }`,
        });
        evList.push({
          key: `${baseKey}:reminder`,
          title: `Pengingat VIP · Posisi Berjalan`,
          body: `Ada sinyal baru / posisi ${r.symbol} (${r.dir}) sedang berjalan. Cek detailnya di portal.`,
        });
      }
    }

    // 2. Pending order aktif & limit/stop order yang baru dipasang
    for (const o of payload.pending) {
      if (!o.ticket) continue;
      nextOrdMap[o.ticket] = {
        ticket: o.ticket,
        symbol: o.symbol,
        orderType: o.orderType,
        entry: o.entry,
        sl: o.sl,
        tp: o.tp,
      };

      if (!prevOrdMap[o.ticket]) {
        const baseKey = `ord_new:${payload.accountId}:${o.ticket}`;
        evList.push({
          key: `${baseKey}:detail`,
          title: `Pending Order · ${o.symbol} ${o.orderType}`,
          body: `Entry ${o.entry} · SL ${o.sl || "—"} · TP ${o.tp || "—"}${
            o.rr ? ` · R:R ${o.rr}` : ""
          }`,
        });
        evList.push({
          key: `${baseKey}:reminder`,
          title: `Pengingat VIP · Limit Order Baru`,
          body: `Ada ${o.orderType} baru dipasang pada ${o.symbol} @ ${o.entry}. Pantau eksekusinya sekarang.`,
        });
      }
    }

    // 3. Posisi yang menghilang -> Kena TP atau Kena SL
    for (const [ticket, oldPos] of Object.entries(prevPosMap)) {
      if (nextPosMap[ticket]) continue;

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
          title: `Kena TP · ${oldPos.symbol} ${oldPos.dir}`,
          body: `Target tercapai @ ${oldPos.tp || oldPos.lastPrice} (Entry ${oldPos.entry})`,
        });
      } else if (isSl) {
        evList.push({
          key: `sl:${payload.accountId}:${ticket}`,
          title: `Kena SL · ${oldPos.symbol} ${oldPos.dir}`,
          body: `Stop Loss tersentuh @ ${oldPos.sl || oldPos.lastPrice} (Entry ${oldPos.entry})`,
        });
      }
    }

    // 4. Pending order yang menghilang -> Order dihapus / dibatalkan
    for (const [ticket, oldOrd] of Object.entries(prevOrdMap)) {
      if (nextOrdMap[ticket]) continue;
      evList.push({
        key: `ord_del:${payload.accountId}:${ticket}`,
        title: `Order Dihapus · ${oldOrd.symbol} ${oldOrd.orderType}`,
        body: `Pending order @ ${oldOrd.entry} (#${ticket}) telah dihapus/dibatalkan.`,
      });
    }

    tx.set(
      stateRef,
      {
        accountId: payload.accountId,
        positions: nextPosMap,
        pending: nextOrdMap,
        updatedAt: new Date().toISOString(),
      },
      { merge: false }
    );

    return evList;
  });

  if (events.length === 0) return;

  const vipSnap = await db
    .collection("users")
    .where("level", "==", "vip")
    .where("pushEnabled", "==", true)
    .limit(200)
    .get();

  const tokenToUids = new Map<string, Set<string>>();
  vipSnap.forEach((doc) => {
    const d = doc.data() as { fcmTokens?: unknown };
    if (!Array.isArray(d.fcmTokens)) return;
    for (const rawTok of d.fcmTokens) {
      if (typeof rawTok !== "string") continue;
      const t = rawTok.trim();
      if (!t) continue;
      const set = tokenToUids.get(t) ?? new Set<string>();
      set.add(doc.id);
      tokenToUids.set(t, set);
    }
  });

  const tokens = Array.from(tokenToUids.keys());
  if (tokens.length === 0) return;

  const messaging = getMessaging();

  for (const ev of events.slice(0, 6)) {
    const res = await messaging.sendEachForMulticast({
      tokens,
      data: {
        title: ev.title,
        body: ev.body,
        url: "/",
        tag: ev.key,
      },
      webpush: {
        headers: { Urgency: "high" },
        fcmOptions: { link: "/" },
      },
      apns: {
        headers: { "apns-priority": "10" },
        payload: {
          aps: {
            alert: { title: ev.title, body: ev.body },
            sound: "default",
          },
        },
      },
    });

    const staleByUid = new Map<string, string[]>();
    res.responses.forEach((item, idx) => {
      if (item.success) return;
      const code = item.error?.code || "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        const dead = tokens[idx];
        tokenToUids.get(dead)?.forEach((uid) => {
          const arr = staleByUid.get(uid) ?? [];
          arr.push(dead);
          staleByUid.set(uid, arr);
        });
      }
    });

    if (staleByUid.size > 0) {
      await Promise.all(
        Array.from(staleByUid.entries()).map(([uid, deadTokens]) =>
          db
            .collection("users")
            .doc(uid)
            .set({ fcmTokens: FieldValue.arrayRemove(...deadTokens) }, { merge: true })
        )
      );
    }
  }
}

export async function GET(req: Request) {
  try {
    const decoded = await requireUser(req);
    const db = adminDb();

    const userSnap = await db.collection("users").doc(decoded.uid).get();
    const uData = (userSnap.data() ?? {}) as {
      level?: LevelKey;
      isAdmin?: boolean;
      pushEnabled?: boolean;
    };

    const superAdmin = isSuperAdmin(decoded) || uData.isAdmin === true;
    const effectiveLevel: LevelKey = superAdmin ? "vip" : (uData.level ?? "member");

    if (LEVEL_RANK[effectiveLevel] < LEVEL_RANK.verified) {
      return NextResponse.json(
        { error: "Akses sinyal realtime mulai level Verified." },
        { status: 403 }
      );
    }

    const now = Date.now();
    let payload: RealtimeSignalsPayload | null = null;

    if (cachedSignals.data && now - cachedSignals.at < CACHE_TTL_MS) {
      payload = cachedSignals.data;
    } else {
      if (!inflightSignals) {
        inflightSignals = fetchRealtimeSignalsFromFj(now)
          .then(async (fresh) => {
            cachedSignals = { at: Date.now(), data: fresh };
            if (fresh) {
              await syncAndDispatchVipAlerts(db, fresh).catch((err) =>
                console.error("Auto VIP alert dispatch error:", err)
              );
            }
            return fresh;
          })
          .finally(() => {
            inflightSignals = null;
          });
      }

      try {
        payload = await inflightSignals;
      } catch (err) {
        console.error("GET /api/member/realtime-signals FJ REST error:", err);
        if (cachedSignals.data && now - cachedSignals.at < STALE_ALLOW_MS) {
          payload = cachedSignals.data;
        }
      }
    }

    return NextResponse.json({
      accountLabel: payload?.accountLabel ?? "MT5 Live",
      connectionStatus: payload?.connectionStatus ?? "OFFLINE",
      updatedAt: payload?.updatedAt ?? null,
      sessionNow: payload?.sessionNow ?? "",
      pushEnabled: Boolean(uData.pushEnabled),
      bars: payload?.bars ?? {},
      running: payload?.running ?? [],
      pending: payload?.pending ?? [],
    });
  } catch (e) {
    return handleError(e);
  }
}
