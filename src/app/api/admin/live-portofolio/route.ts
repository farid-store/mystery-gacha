import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 15_000;
const LIVE_WINDOW_MS = 60_000;

type ConnectionStatus = "LIVE" | "STALE" | "OFFLINE";

interface PortfolioPayload {
  accountId: string;
  label: string;
  symbolFocus: string;
  connectionStatus: ConnectionStatus;
  lastUpdatedMs: number | null;
  ageSec: number | null;
  eaEnabled: boolean;
  openPositionsCount: number;
  balance: number;
  equity: number;
  floatingProfit: number;
  profitPct: number | null;
  profitTargetPct: number | null;
  winRatePct: number | null;
  profitFactor: number | null;
  totalTrades: number;
  dailyLossPct: number;
  dailyLossLimitPct: number;
  overallLossPct: number;
  overallLossLimitPct: number;
}

let cachedPayload: { at: number; data: PortfolioPayload | null } = {
  at: 0,
  data: null,
};

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val < 1e12 ? val * 1000 : val;
  if (typeof (val as { toMillis?: () => number }).toMillis === "function") {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof (val as { _seconds?: number })._seconds === "number") {
    return (val as { _seconds: number })._seconds * 1000;
  }
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function pickBestAccount(
  docs: Array<{ id: string; data: Record<string, unknown> }>,
  nowMs: number
) {
  if (!docs.length) return null;

  const scored = docs.map(({ id, data }) => {
    const updatedMs = Math.max(
      toMs(data.updatedAt),
      toMs(data.lastSnapshot),
      toMs(data.priceTime),
      toMs(data.lastSync),
      toMs(data.timestamp),
      toMs(data.serverTime)
    );
    const ageSec = updatedMs
      ? Math.max(0, Math.round((nowMs - updatedMs) / 1000))
      : null;
    const isLive = updatedMs > 0 && nowMs - updatedMs <= LIVE_WINDOW_MS;
    const eaOn = data.eaEnabled === true || data.eaEnabled === 1 ? 1 : 0;

    return {
      id,
      data,
      updatedMs,
      ageSec,
      isLive,
      eaOn,
    };
  });

  scored.sort((a, b) => {
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    if (a.isLive && b.isLive && a.eaOn !== b.eaOn) return b.eaOn - a.eaOn;
    return b.updatedMs - a.updatedMs;
  });

  return scored[0];
}

export async function GET() {
  const now = Date.now();
  if (cachedPayload.data && now - cachedPayload.at < CACHE_TTL_MS) {
    return NextResponse.json({ item: cachedPayload.data, cached: true });
  }

  try {
    const db = adminDb();
    const snap = await db.collection("accounts").limit(20).get();
    const rawDocs = snap.docs.map((d) => ({
      id: d.id,
      data: (d.data() || {}) as Record<string, unknown>,
    }));

    const chosen = pickBestAccount(rawDocs, now);
    if (!chosen) {
      cachedPayload = { at: now, data: null };
      return NextResponse.json({
        item: null,
        cached: false,
        accountsCount: 0,
      });
    }

    const { id, data, updatedMs, ageSec, isLive } = chosen;
    const nestedAcc =
      data.account && typeof data.account === "object"
        ? (data.account as Record<string, unknown>)
        : {};

    const balance = num(data.balance ?? nestedAcc.balance, 0);
    const equity = num(data.equity ?? nestedAcc.equity, balance);
    const floatingProfit = num(
      data.floatingProfit ?? nestedAcc.floatingProfit,
      equity - balance
    );
    const startingBalance = num(
      data.startingBalance ?? data.initialBalance ?? nestedAcc.startingBalance,
      0
    );

    const rawProfitPct = data.profitPct ?? nestedAcc.profitPct;
    const profitPct =
      rawProfitPct != null && Number.isFinite(Number(rawProfitPct))
        ? Number(rawProfitPct)
        : startingBalance > 0
          ? ((equity - startingBalance) / startingBalance) * 100
          : null;

    const profitTargetPct =
      data.profitTargetPct != null && Number.isFinite(Number(data.profitTargetPct))
        ? Number(data.profitTargetPct)
        : null;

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

    if (!totalTrades || winRatePct === null) {
      const histSnap = await db
        .collection("accounts")
        .doc(id)
        .collection("history")
        .orderBy("closeTime", "desc")
        .limit(200)
        .get();

      if (!histSnap.empty) {
        let wins = 0;
        let losses = 0;
        let grossWin = 0;
        let grossLoss = 0;

        histSnap.docs.forEach((doc) => {
          const p = num(doc.data()?.netProfit, 0);
          if (p > 0) {
            wins += 1;
            grossWin += p;
          } else if (p < 0) {
            losses += 1;
            grossLoss += Math.abs(p);
          }
        });

        totalTrades = histSnap.size;
        winRatePct = (wins / totalTrades) * 100;
        profitFactor =
          grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? grossWin : 0;
      }
    }

    const positions = Array.isArray(data.positions) ? data.positions : [];
    const connectionStatus: ConnectionStatus = isLive
      ? "LIVE"
      : ageSec !== null && ageSec <= 300
        ? "STALE"
        : "OFFLINE";

    const summary: PortfolioPayload = {
      accountId: id,
      label: String(
        data.accountLabel ||
          nestedAcc.accountLabel ||
          data.company ||
          `Akun ${id}`
      ),
      symbolFocus: String(data.priceSymbol || "XAUUSD"),
      connectionStatus,
      lastUpdatedMs: updatedMs || null,
      ageSec,
      eaEnabled: data.eaEnabled === true || data.eaEnabled === 1,
      openPositionsCount: positions.length,
      balance,
      equity,
      floatingProfit,
      profitPct,
      profitTargetPct,
      winRatePct,
      profitFactor,
      totalTrades,
      dailyLossPct: num(data.dailyLossPct, 0),
      dailyLossLimitPct: num(data.dailyLossLimitPct, 0),
      overallLossPct: num(data.overallLossPct, 0),
      overallLossLimitPct: num(data.overallLossLimitPct, 0),
    };

    cachedPayload = { at: now, data: summary };
    return NextResponse.json({
      item: summary,
      cached: false,
      accountsCount: rawDocs.length,
    });
  } catch (err) {
    console.error("GET /api/admin/live-portofilio error:", err);
    return NextResponse.json(
      {
        item: null,
        error: "Gagal memuat ringkasan portofolio live",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
