import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";

type OhlcTuple = [number, number, number, number, number, number];

const SUPPORTED_TFS = ["M1", "M15", "M30", "H1", "H4"] as const;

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
          const t = Number(row[0]);
          const o = Number(row[1]);
          const h = Number(row[2]);
          const l = Number(row[3]);
          const c = Number(row[4]);
          const v = Number(row[5] ?? 0);
          if (![t, o, h, l, c].every(Number.isFinite) || t <= 0) return null;
          const sec = t >= 1e12 ? Math.floor(t / 1000) : Math.floor(t);
          return [sec, o, h, l, c, Number.isFinite(v) ? v : 0];
        }
        if (row && typeof row === "object") {
          const obj = row as Record<string, unknown>;
          const t = Number(obj.t ?? obj.time ?? obj.ts ?? 0);
          const o = Number(obj.o ?? obj.open ?? NaN);
          const h = Number(obj.h ?? obj.high ?? NaN);
          const l = Number(obj.l ?? obj.low ?? NaN);
          const c = Number(obj.c ?? obj.close ?? NaN);
          const v = Number(obj.v ?? obj.volume ?? obj.tick_volume ?? 0);
          if (![t, o, h, l, c].every(Number.isFinite) || t <= 0) return null;
          const sec = t >= 1e12 ? Math.floor(t / 1000) : Math.floor(t);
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

function calcRrRatio(entry: number, sl: number, tp: number): string | null {
  if (entry <= 0 || sl <= 0 || tp <= 0) return null;
  const riskDist = Math.abs(entry - sl);
  const rewardDist = Math.abs(tp - entry);
  if (riskDist <= 0 || rewardDist <= 0) return null;
  const ratio = rewardDist / riskDist;
  return `1 : ${ratio.toFixed(2)}`;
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
  const explicit = Number(item.riskPct ?? item.riskPercent ?? NaN);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;

  if (accountBase <= 0 || entry <= 0 || sl <= 0 || volume <= 0) return null;
  const riskMoney = Number(item.riskUsd ?? item.slMoney ?? NaN);
  if (Number.isFinite(riskMoney) && riskMoney > 0) {
    return (riskMoney / accountBase) * 100;
  }

  const dist = Math.abs(entry - sl);
  if (dist <= 0) return null;
  const contract = estimateContractSize(symbol);
  const estLoss = dist * volume * contract;
  const pct = (estLoss / accountBase) * 100;
  return Number.isFinite(pct) && pct > 0 ? pct : null;
}

function formatOrderTypeLabel(rawType: string, dir: "BUY" | "SELL"): string {
  const t = rawType.toUpperCase().replace(/_/g, " ").trim();
  if (t.includes("BUY LIMIT")) return "BUY LIMIT";
  if (t.includes("SELL LIMIT")) return "SELL LIMIT";
  if (t.includes("BUY STOP LIMIT")) return "BUY STOP LIMIT";
  if (t.includes("SELL STOP LIMIT")) return "SELL STOP LIMIT";
  if (t.includes("BUY STOP")) return "BUY STOP";
  if (t.includes("SELL STOP")) return "SELL STOP";
  if (t.includes("LIMIT")) return `${dir} LIMIT`;
  if (t.includes("STOP")) return `${dir} STOP`;
  return `${dir} LIMIT`;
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
      .limit(1)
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

    const acc = accSnap.docs[0].data() as Record<string, unknown>;
    const nowSec = Math.floor(Date.now() / 1000);

    const balance = Number(acc.balance ?? 0);
    const equity = Number(acc.equity ?? 0);
    const accountBase = balance > 0 ? balance : equity > 0 ? equity : 0;

    const positions = Array.isArray(acc.positions) ? acc.positions : [];
    const rawOrders = Array.isArray(acc.orders)
      ? acc.orders
      : Array.isArray(acc.pendingOrders)
        ? acc.pendingOrders
        : Array.isArray(acc.limitOrders)
          ? acc.limitOrders
          : [];
    const sigList = Array.isArray(acc.sig) ? acc.sig : [];
    const bars = normalizeBarsMap(acc.bars);

    // 1. Posisi Sedang Berjalan (gabungan baru dieksekusi & berjalan)
    const running = positions.map((p: Record<string, unknown>, idx: number) => {
      const openSec = Number(p.openTime ?? p.timeOpen ?? p.time ?? 0);
      const holdingSec = openSec > 0 ? Math.max(0, nowSec - openSec) : 0;
      const symbol = String(p.symbol || acc.symbol || "XAUUSD");
      const dir: "BUY" | "SELL" = String(p.type || "")
        .toLowerCase()
        .includes("buy")
        ? "BUY"
        : "SELL";
      const entry = Number(p.priceOpen ?? 0);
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

    // 2. Pending Order (Limit / Stop order MT5 + radar pending dari EA sig)
    const pendingFromOrders = rawOrders.map((o: Record<string, unknown>, idx: number) => {
      const setupSec = Number(o.timeSetup ?? o.openTime ?? o.time ?? o.ts ?? 0);
      const holdingSec = setupSec > 0 ? Math.max(0, nowSec - setupSec) : 0;
      const symbol = String(o.symbol || acc.symbol || "XAUUSD");
      const rawType = String(o.type ?? o.orderType ?? o.cmd ?? "");
      const dir: "BUY" | "SELL" = rawType.toLowerCase().includes("sell") ? "SELL" : "BUY";
      const orderType = formatOrderTypeLabel(rawType, dir);
      const entry = Number(o.priceOpen ?? o.price ?? 0);
      const sl = Number(o.sl ?? 0);
      const tp = Number(o.tp ?? 0);
      const volume = Number(o.volume ?? o.volumeInitial ?? 0);
      const riskPct = calcRiskPercent(o, symbol, entry, sl, volume, accountBase);
      const rr = calcRrRatio(entry, sl, tp);

      return {
        id: `ord-${String(o.ticket ?? o.id ?? idx)}`,
        ticket: String(o.ticket ?? o.id ?? idx + 1),
        layerIndex: idx + 1,
        symbol,
        dir,
        orderType,
        tf: String(o.tf || "M1").toUpperCase(),
        entry,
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

    const pendingFromSig = sigList
      .filter((s: Record<string, unknown>) => s && (s.dir === "buy" || s.dir === "sell"))
      .slice(0, 4)
      .map((s: Record<string, unknown>, idx: number) => {
        const setupSec = Number(s.ts ?? 0);
        const holdingSec = setupSec > 0 ? Math.max(0, nowSec - setupSec) : 0;
        const symbol = String(s.symbol || acc.symbol || "XAUUSD");
        const dir: "BUY" | "SELL" = String(s.dir).toUpperCase() === "BUY" ? "BUY" : "SELL";
        const entry = Number(s.price ?? 0);
        const sl = Number(s.sl ?? 0);
        const tp = Number(s.tp ?? 0);
        const rr = calcRrRatio(entry, sl, tp);

        return {
          id: `sig-${String(s.id ?? idx)}`,
          ticket: `EA-${idx + 1}`,
          layerIndex: pendingFromOrders.length + idx + 1,
          symbol,
          dir,
          orderType: formatOrderTypeLabel(String(s.orderType || "LIMIT"), dir),
          tf: String(s.tf || "M1").toUpperCase(),
          entry,
          sl,
          tp,
          rr,
          riskPct: null,
          profitUsd: null,
          floatingPct: null,
          volume: 0,
          timeSec: setupSec,
          holdingSec,
          isOpenPosition: false,
        };
      });

    const pending = [...pendingFromOrders, ...pendingFromSig].map((item, i) => ({
      ...item,
      layerIndex: i + 1,
    }));

    return NextResponse.json({
      accountLabel: String(acc.accountLabel || `MT5 ${accSnap.docs[0].id}`),
      updatedAt: acc.receivedAt ?? null,
      sessionNow: String(acc.sessionNow || ""),
      pushEnabled: Boolean(uData.pushEnabled),
      bars,
      running,
      pending,
    });
  } catch (e) {
    return handleError(e);
  }
}
