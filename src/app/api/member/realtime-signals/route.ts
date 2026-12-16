import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";

type OhlcTuple = [number, number, number, number, number, number];

const SUPPORTED_TFS = ["M1", "M3", "M5", "M15", "M30", "H1", "H4"] as const;

function toSec(t: unknown): number {
  const n = Number(t ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n >= 1e12 ? Math.floor(n / 1000) : Math.floor(n);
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
          const o = Number(row[1]);
          const h = Number(row[2]);
          const l = Number(row[3]);
          const c = Number(row[4]);
          const v = Number(row[5] ?? 0);
          if (sec <= 0 || ![o, h, l, c].every(Number.isFinite)) return null;
          return [sec, o, h, l, c, Number.isFinite(v) ? v : 0];
        }
        if (row && typeof row === "object") {
          const obj = row as Record<string, unknown>;
          const sec = toSec(obj.t ?? obj.time ?? obj.ts ?? 0);
          const o = Number(obj.o ?? obj.open ?? NaN);
          const h = Number(obj.h ?? obj.high ?? NaN);
          const l = Number(obj.l ?? obj.low ?? NaN);
          const c = Number(obj.c ?? obj.close ?? NaN);
          const v = Number(obj.v ?? obj.volume ?? obj.tick_volume ?? 0);
          if (sec <= 0 || ![o, h, l, c].every(Number.isFinite)) return null;
          return [sec, o, h, l, c, Number.isFinite(v) ? v : 0];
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

    const accSnap = await db
      .collection("accounts")
      .orderBy("updatedAt", "desc")
      .limit(5)
      .get();

    if (accSnap.empty) {
      return NextResponse.json({
        accountLabel: "MT5 Live",
        updatedAt: null,
        sessionNow: "",
        pushEnabled: Boolean(uData.pushEnabled),
        bars: {},
        running: [],
        pending: [],
      });
    }

    const docsData = accSnap.docs.map((d) => ({
      id: d.id,
      data: d.data() as Record<string, unknown>,
    }));

    // Utamakan dokumen akun yang sedang punya posisi terbuka atau pending order
    const chosen =
      docsData.find(({ data }) => {
        const hasPos = Array.isArray(data.positions) && data.positions.length > 0;
        const hasOrd = extractPendingOrders(data).length > 0;
        return hasPos || hasOrd;
      }) ?? docsData[0];

    const acc = chosen.data;
    const nowSec = Math.floor(Date.now() / 1000);

    const balance = Number(acc.balance ?? 0);
    const equity = Number(acc.equity ?? 0);
    const startBal = Number(acc.startingBalance ?? acc.initialBalance ?? 0);
    const accountBase =
      balance > 0 ? balance : equity > 0 ? equity : startBal > 0 ? startBal : 0;

    const positions = Array.isArray(acc.positions) ? acc.positions : [];
    const rawPending = extractPendingOrders(acc);
    const bars = normalizeBarsMap(acc.bars);

    // 1. Posisi Sedang Berjalan (gabungan baru dieksekusi & sedang berjalan)
    const running = positions.map((p: Record<string, unknown>, idx: number) => {
      const openSec = toSec(p.openTime ?? p.timeOpen ?? p.time ?? 0);
      const heldFromField = Number(p.heldSeconds ?? NaN);
      const holdingSec =
        openSec > 0
          ? Math.max(0, nowSec - openSec)
          : Number.isFinite(heldFromField) && heldFromField > 0
            ? Math.round(heldFromField)
            : 0;

      const symbol = String(p.symbol || acc.priceSymbol || acc.symbol || "XAUUSD");
      const rawType = String(p.type || "");
      const dir: "BUY" | "SELL" = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
      const entry = Number(p.priceOpen ?? p.openPrice ?? 0);
      const currentPrice = Number(p.priceCurrent ?? 0);
      const sl = Number(p.sl ?? 0);
      const tp = Number(p.tp ?? 0);
      const volume = Number(p.volume ?? 0);
      const profitUsd = Number(p.profit ?? 0);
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

    // 2. Pending Order dari a.pendingOrders di akun.ts
    const pending = rawPending.map((o: Record<string, unknown>, idx: number) => {
      const setupSec = toSec(o.timeSetup ?? o.openTime ?? o.time ?? o.ts ?? 0);
      const holdingSec = setupSec > 0 ? Math.max(0, nowSec - setupSec) : 0;
      const symbol = String(o.symbol || acc.priceSymbol || acc.symbol || "XAUUSD");
      const rawType = String(o.type ?? o.orderType ?? "");
      const dir: "BUY" | "SELL" = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
      const orderType = formatOrderType(rawType, dir);
      const entry = Number(o.price ?? o.priceOpen ?? o.openPrice ?? 0);
      const sl = Number(o.sl ?? 0);
      const tp = Number(o.tp ?? 0);
      const volume = Number(o.volume ?? 0);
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

    return NextResponse.json({
      accountLabel: String(
        acc.accountLabel || (acc.login ? `MT5 ${acc.login}` : `MT5 ${chosen.id}`)
      ),
      updatedAt: acc.updatedAt ?? null,
      sessionNow: String(acc.sessionNow || "").replace(/^Sesi:\s*/i, ""),
      pushEnabled: Boolean(uData.pushEnabled),
      bars,
      running,
      pending,
    });
  } catch (e) {
    return handleError(e);
  }
}
