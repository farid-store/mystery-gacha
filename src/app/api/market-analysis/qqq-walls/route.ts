import { NextResponse } from "next/server";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";
import { adminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

type CachedWallResponse = { expiresAt: number; payload: Record<string, unknown> };
type StoredDepthSnapshot = { capturedAt: number; bids: Record<string, number>; asks: Record<string, number> };
type StoredDepthState = { history: StoredDepthSnapshot[]; updatedAt: number };
let responseCache: CachedWallResponse | null = null;

type DepthRow = [string, string];
type TradeRow = { p: string; q: string; m: boolean; T: number };
type CandleRow = [number, string, string, string, string, string, number];

function finite(value: unknown) { const n = Number(value); return Number.isFinite(n) ? n : 0; }
function bucket(price: number, size: number) { return Math.round(price / size) * size; }

export async function GET() {
  const access = await verifyMt5ApiAccess("market-analysis");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  if (responseCache && responseCache.expiresAt > Date.now()) return NextResponse.json(responseCache.payload, { headers: { "Cache-Control": "private, max-age=10" } });
  try {
    const base = "https://fapi.binance.com/fapi/v1/";
    const options = { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000), next: { revalidate: 15 } };
    const [depthResponse, tradesResponse, priceResponse, candlesResponse] = await Promise.all([
      fetch(base + "depth?symbol=QQQUSDT&limit=500", options),
      fetch(base + "aggTrades?symbol=QQQUSDT&limit=1000", options),
      fetch(base + "ticker/price?symbol=QQQUSDT", options),
      fetch(base + "continuousKlines?pair=QQQUSDT&contractType=TRADIFI_PERPETUAL&interval=1m&limit=120", options),
    ]);
    if (![depthResponse, tradesResponse, priceResponse, candlesResponse].every(r => r.ok)) throw new Error("binance_qqq_liquidity_data_unavailable");
    const [depth, trades, priceData, candles] = await Promise.all([depthResponse.json(), tradesResponse.json(), priceResponse.json(), candlesResponse.json()]) as [{ bids?: DepthRow[]; asks?: DepthRow[] }, TradeRow[], { price?: string }, CandleRow[]];
    const spot = finite(priceData?.price);
    if (!(spot > 0) || !Array.isArray(depth.bids) || !Array.isArray(depth.asks) || !Array.isArray(trades) || !Array.isArray(candles)) throw new Error("invalid_binance_qqq_liquidity_payload");
    const bucketSize = 0.25; // Fixed price bucket keeps snapshot keys stable across small spot moves.
    type Aggregate = { bidDepth: number; askDepth: number; buyTrades: number; sellTrades: number; volume: number; buyReaction: number; sellReaction: number; bidPersistence: number; askPersistence: number; bidDepthChangePct: number | null; askDepthChangePct: number | null };
    const levels = new Map<number, Aggregate>();
    const get = (p: number) => { const key = bucket(p, bucketSize); if (!levels.has(key)) levels.set(key, { bidDepth: 0, askDepth: 0, buyTrades: 0, sellTrades: 0, volume: 0, buyReaction: 0, sellReaction: 0, bidPersistence: 0, askPersistence: 0, bidDepthChangePct: null, askDepthChangePct: null }); return levels.get(key)!; };
    for (const [p,q] of depth.bids) { const price = finite(p), qty = finite(q); if (price > 0 && qty > 0) get(price).bidDepth += price * qty; }
    for (const [p,q] of depth.asks) { const price = finite(p), qty = finite(q); if (price > 0 && qty > 0) get(price).askDepth += price * qty; }
    for (const trade of trades) { const p = finite(trade.p), notional = p * finite(trade.q); if (!(p > 0 && notional > 0)) continue; const level = get(p); level.volume += notional; if (trade.m) level.sellTrades += notional; else level.buyTrades += notional; }

    const capturedAt = Date.now();
    const currentDepth: StoredDepthSnapshot = { capturedAt, bids: {}, asks: {} };
    for (const [p,q] of depth.bids) { const price = finite(p), qty = finite(q); if (price > 0 && qty > 0) { const key = String(Math.round(bucket(price,bucketSize) / bucketSize)); currentDepth.bids[key] = (currentDepth.bids[key] || 0) + price * qty; } }
    for (const [p,q] of depth.asks) { const price = finite(p), qty = finite(q); if (price > 0 && qty > 0) { const key = String(Math.round(bucket(price,bucketSize) / bucketSize)); currentDepth.asks[key] = (currentDepth.asks[key] || 0) + price * qty; } }

    // Keep five aggregated snapshots in the app database; this survives serverless cold starts.
    // Writes are throttled to one snapshot per 30 seconds across all authorized members.
    const stateRef = adminDb().collection("marketAnalysisState").doc("qqq-usdt-depth");
    const persisted = await adminDb().runTransaction(async (tx) => {
      const stateSnap = await tx.get(stateRef);
      const state = stateSnap.exists ? stateSnap.data() as Partial<StoredDepthState> : null;
      const history = Array.isArray(state?.history)
        ? state!.history!.filter(item => item && finite(item.capturedAt) > 0 && capturedAt - finite(item.capturedAt) <= 180_000)
        : [];
      const previous = history.length ? history[history.length - 1] : null;
      const age = previous ? capturedAt - finite(previous.capturedAt) : 0;
      const compare = !!previous && age >= 10_000 && age <= 180_000;
      const shouldWrite = !previous || age >= 30_000 || age > 180_000;
      if (shouldWrite) tx.set(stateRef, { history: [...history, currentDepth].slice(-5), updatedAt: capturedAt });
      return { compare, priorSnapshots: compare ? history.slice(-4) : [], snapshotCount: history.length + (shouldWrite ? 1 : 0) };
    });
    const hasPriorSnapshot = persisted.compare;
    const persistenceFor = (side: "bids" | "asks", key: string, currentNotional: number) => {
      if (!persisted.priorSnapshots.length || currentNotional <= 0) return 0;
      const priorValues = persisted.priorSnapshots.map(snapshot => finite(snapshot[side]?.[key])).filter(value => value > 0);
      if (!priorValues.length) return 0;
      const stability = priorValues.reduce((sum, prior) => sum + Math.min(prior, currentNotional) / Math.max(prior, currentNotional), 0) / priorValues.length;
      return Math.min(1, ((priorValues.length + 1) / (persisted.priorSnapshots.length + 1)) * stability);
    };
    for (const [key, notional] of Object.entries(currentDepth.bids)) {
      const levelPrice = Number(key) * bucketSize;
      const prior = persisted.priorSnapshots.length ? finite(persisted.priorSnapshots[persisted.priorSnapshots.length - 1].bids?.[key]) : 0;
      const level = get(levelPrice);
      level.bidPersistence = persistenceFor("bids", key, notional);
      level.bidDepthChangePct = prior > 0 ? Math.round(((notional - prior) / prior) * 100) : null;
    }
    for (const [key, notional] of Object.entries(currentDepth.asks)) {
      const levelPrice = Number(key) * bucketSize;
      const prior = persisted.priorSnapshots.length ? finite(persisted.priorSnapshots[persisted.priorSnapshots.length - 1].asks?.[key]) : 0;
      const level = get(levelPrice);
      level.askPersistence = persistenceFor("asks", key, notional);
      level.askDepthChangePct = prior > 0 ? Math.round(((notional - prior) / prior) * 100) : null;
    }

    for (const candle of candles) {
      const high = finite(candle[2]), low = finite(candle[3]), close = finite(candle[4]);
      if (!(high > 0 && low > 0 && close > 0)) continue;
      for (const [levelPrice, value] of levels) {
        if (Math.abs(high - levelPrice) <= bucketSize * 1.5 && close < levelPrice) value.sellReaction += 1;
        if (Math.abs(low - levelPrice) <= bucketSize * 1.5 && close > levelPrice) value.buyReaction += 1;
      }
    }
    const max = (selector: (v: Aggregate) => number) => Math.max(1, ...Array.from(levels.values(), selector));
    const maxBid = max(v => v.bidDepth), maxAsk = max(v => v.askDepth), maxBuy = max(v => v.buyTrades), maxSell = max(v => v.sellTrades);
    const maxVolume = max(v => v.volume), maxBuyReact = max(v => v.buyReaction), maxSellReact = max(v => v.sellReaction);
    const maxBidPersistence = max(v => v.bidPersistence), maxAskPersistence = max(v => v.askPersistence);
    const score = (v: Aggregate, side: "buy" | "sell") => {
      const depth = side === "buy" ? v.bidDepth / maxBid : v.askDepth / maxAsk;
      // Aggressor-side flow: sell-initiated trades hitting bids support a buy-wall hypothesis;
      // buy-initiated trades lifting asks support a sell-wall hypothesis.
      const flow = side === "buy" ? v.sellTrades / maxSell : v.buyTrades / maxBuy;
      const reaction = side === "buy" ? v.buyReaction / maxBuyReact : v.sellReaction / maxSellReact;
      const persistence = side === "buy" ? v.bidPersistence / maxBidPersistence : v.askPersistence / maxAskPersistence;
      return Math.round((depth * (hasPriorSnapshot ? 25 : 35) + flow * 30 + (v.volume / maxVolume) * 20 + reaction * (hasPriorSnapshot ? 10 : 15) + (hasPriorSnapshot ? persistence * 10 : 0)) * 100) / 100;
    };
    const candidates = Array.from(levels.entries()).map(([price,v]) => ({ price, v }));
    const build = (side: "buy" | "sell") => candidates
      .filter(({price,v}) => side === "buy" ? price < spot && (v.bidDepth > 0 || v.sellTrades > 0) : price > spot && (v.askDepth > 0 || v.buyTrades > 0))
      .map(({price,v}) => { const depthChangePct = side === "buy" ? v.bidDepthChangePct : v.askDepthChangePct; const persistence = side === "buy" ? v.bidPersistence : v.askPersistence; const rowScore = score(v,side); return { price, score: rowScore, depthNotional: side === "buy" ? v.bidDepth : v.askDepth, tradeNotional: side === "buy" ? v.sellTrades : v.buyTrades, reactionCount: side === "buy" ? v.buyReaction : v.sellReaction, persistence, depthChangePct, status: depthChangePct !== null && depthChangePct <= -35 ? "Weakening" : rowScore >= 55 && (!hasPriorSnapshot || persistence >= 0.35) ? "Strong" : "New / Unconfirmed" }; })
      .filter(row => row.score >= 18).sort((a,b) => b.score - a.score).slice(0,5)
      .sort((a,b) => side === "buy" ? b.price - a.price : a.price - b.price);
    // Flag only substantial same-bucket liquidity reductions; this is withdrawal evidence, not proof of spoofing.
    const latestPrior = persisted.priorSnapshots.length ? persisted.priorSnapshots[persisted.priorSnapshots.length - 1] : null;
    const liquidityEvents: Array<{ side: "buy" | "sell"; price: number; previousNotional: number; currentNotional: number; changePct: number; status: "Withdrawn" }> = [];
    if (latestPrior) {
      for (const side of ["bids", "asks"] as const) {
        const priorEntries = Object.entries(latestPrior[side] || {});
        const priorMax = Math.max(0, ...priorEntries.map(([,value]) => finite(value)));
        for (const [key, previousNotionalRaw] of priorEntries) {
          const previousNotional = finite(previousNotionalRaw);
          if (previousNotional < priorMax * 0.35 || previousNotional <= 0) continue;
          const currentNotional = finite(currentDepth[side]?.[key]);
          const changePct = Math.round(((currentNotional - previousNotional) / previousNotional) * 100);
          if (currentNotional <= previousNotional * 0.25) {
            liquidityEvents.push({ side: side === "bids" ? "buy" : "sell", price: Number(key) * bucketSize, previousNotional: Math.round(previousNotional), currentNotional: Math.round(currentNotional), changePct, status: "Withdrawn" });
          }
        }
      }
    }
    liquidityEvents.sort((a,b) => a.changePct - b.changePct);
    const absorptionCandidates = candidates.map(({price,v}) => {
      const bidAbsorption = price < spot && v.sellTrades > 0 && v.bidDepth > 0 && v.buyReaction > 0 && v.bidPersistence >= 0.35;
      const askAbsorption = price > spot && v.buyTrades > 0 && v.askDepth > 0 && v.sellReaction > 0 && v.askPersistence >= 0.35;
      if (bidAbsorption) return { side: "bid" as const, price, aggressiveNotional: Math.round(v.sellTrades), restingDepth: Math.round(v.bidDepth), reactionCount: v.buyReaction, persistence: v.bidPersistence, label: "Potential Bid Absorption" };
      if (askAbsorption) return { side: "ask" as const, price, aggressiveNotional: Math.round(v.buyTrades), restingDepth: Math.round(v.askDepth), reactionCount: v.sellReaction, persistence: v.askPersistence, label: "Potential Ask Absorption" };
      return null;
    }).filter((item): item is NonNullable<typeof item> => item !== null).sort((a,b) => b.aggressiveNotional - a.aggressiveNotional).slice(0,6);
    const latestTradeAt = trades.reduce((latest, trade) => Math.max(latest, finite(trade.T)), 0);
    const payload = { symbol: "QQQUSDT", spot, bucketSize, asOf: Date.now(), latestTradeAt, tradeAgeSeconds: latestTradeAt ? Math.max(0, Math.round((Date.now() - latestTradeAt) / 1000)) : null, tradeCount: trades.length, depthLevels: depth.bids.length + depth.asks.length, snapshotCount: persisted.snapshotCount, buyWalls: build("buy"), sellWalls: build("sell"), liquidityEvents: liquidityEvents.slice(0,8), absorptionCandidates, model: "synthetic-liquidity-v1.2", methodology: hasPriorSnapshot ? { orderBookDepth: 25, aggressiveTradeFlow: 30, tradedVolumeProfile: 20, candleReaction: 10, depthPersistence: 15 } : { orderBookDepth: 35, aggressiveTradeFlow: 30, tradedVolumeProfile: 20, candleReaction: 15 }, caveat: "Not options OI/GEX. Up to five aggregated depth snapshots persist in application Firestore; order cancellations/spoofing and server timing can still distort the estimate." };
    responseCache = { expiresAt: Date.now() + 15_000, payload };
    return NextResponse.json(payload, { headers: { "Cache-Control": "private, max-age=10" } });
  } catch (error) {
    console.error("[Market Analysis] QQQ wall calculation failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "qqq_wall_calculation_failed" }, { status: 502, headers: { "Cache-Control": "private, no-store" } });
  }
}
