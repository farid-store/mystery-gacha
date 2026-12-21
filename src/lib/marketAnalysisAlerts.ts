import { adminDb } from "@/lib/firebase/admin";
import { notifyAllUsers } from "@/lib/server/notifications";
import type { RealtimeSignalsPayload, OhlcTuple } from "@/lib/vipSignalEngine";

const LOOKBACK = 20;
const MIN_SWEEP_POINTS = 0;

type SweepEvent = {
  id: string;
  symbol: string;
  timeframe: string;
  candleTime: number;
  direction: "BULLISH" | "BEARISH";
  level: number;
  close: number;
};

function detectSweeps(payload: RealtimeSignalsPayload, symbol: string): SweepEvent[] {
  const events: SweepEvent[] = [];
  for (const [timeframe, rows] of Object.entries(payload.bars ?? {})) {
    if (!Array.isArray(rows) || rows.length < LOOKBACK + 2) continue;

    // MT5 commonly includes the currently forming candle as the final row.
    // Use the previous row as the last closed candle to avoid intrabar alerts.
    const closed = rows[rows.length - 2] as OhlcTuple;
    const history = rows.slice(-(LOOKBACK + 2), -2) as OhlcTuple[];
    if (!Array.isArray(closed) || closed.length < 5 || history.length < LOOKBACK) continue;

    const candleTime = Number(closed[0]);
    const high = Number(closed[2]);
    const low = Number(closed[3]);
    const close = Number(closed[4]);
    if (![candleTime, high, low, close].every(Number.isFinite) || candleTime <= 0) continue;

    const poolHigh = Math.max(...history.map((bar) => Number(bar[2])).filter(Number.isFinite));
    const poolLow = Math.min(...history.map((bar) => Number(bar[3])).filter(Number.isFinite));
    if (!Number.isFinite(poolHigh) || !Number.isFinite(poolLow)) continue;

    const normalizedSymbol = symbol || "UNKNOWN";
    const bearishSweep = high > poolHigh + MIN_SWEEP_POINTS && close < poolHigh;
    const bullishSweep = low < poolLow - MIN_SWEEP_POINTS && close > poolLow;
    if (!bearishSweep && !bullishSweep) continue;

    const direction = bullishSweep ? "BULLISH" : "BEARISH";
    const level = bullishSweep ? poolLow : poolHigh;
    const key = [payload.accountId, normalizedSymbol, timeframe, candleTime, direction].join("_")
      .replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 180);
    events.push({ id: key, symbol: normalizedSymbol, timeframe, candleTime, direction, level, close });
  }
  return events;
}

/** Event-driven from the existing MT5 snapshot callback; no cron or polling is added. */
export async function dispatchMarketAnalysisAlerts(payload: RealtimeSignalsPayload, symbol: string): Promise<number> {
  const db = adminDb();
  const settings = (await db.collection("notificationSettings").doc("global").get()).data();
  if (settings?.categories?.market_analysis === false) return 0;

  const events = detectSweeps(payload, symbol);
  let dispatched = 0;
  for (const event of events) {
    const ref = db.collection("marketAnalysisAlertEvents").doc(event.id);
    let claimed = false;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) {
        const existing = snap.data();
        if (existing?.status !== "delivery_failed") return;
        tx.update(ref, { status: "dispatching", retryAt: new Date().toISOString() });
        claimed = true;
        return;
      }
      tx.create(ref, {
        ...event,
        accountId: payload.accountId,
        status: "dispatching",
        createdAt: new Date().toISOString(),
      });
      claimed = true;
    });
    if (!claimed) continue;

    const directionLabel = event.direction === "BULLISH" ? "Bullish" : "Bearish";
    const delivered = await notifyAllUsers({
      category: "market_analysis",
      notificationId: `ma_${event.id}`,
      title: `Liquidity Sweep · ${event.symbol}`,
      body: `${directionLabel} sweep pada ${event.timeframe}. Level ${event.level}; candle close ${event.close}. Ini informasi struktur pasar, bukan sinyal entry.`,
      deepLink: "/terminal",
    });
    await ref.set(
      delivered
        ? { status: "dispatched", dispatchedAt: new Date().toISOString() }
        : { status: "delivery_failed", lastAttemptAt: new Date().toISOString() },
      { merge: true }
    );
    if (delivered) dispatched += 1;
  }
  return dispatched;
}
