import { NextResponse } from "next/server";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

type DepthRow = [string, string];
type TradeRow = { price: string; qty: string; buyerMaker: boolean; time: number };
type CandleRow = [number, string, string, string, string, string, number];

function finite(value: unknown) { const n = Number(value); return Number.isFinite(n) ? n : 0; }
function bucket(price: number, size: number) { return Math.round(price / size) * size; }

export async function GET() {
  const access = await verifyMt5ApiAccess("market-analysis");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const base = "https://fapi.binance.com/fapi/v1/";
    const options = { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000), next: { revalidate: 15 } };
    const [depthResponse, tradesResponse, priceResponse, candlesResponse] = await Promise.all([
      fetch(base + "depth?symbol=QQQUSDT&limit=1000", options),
      fetch(base + "aggTrades?symbol=QQQUSDT&limit=1000", options),
      fetch(base + "ticker/price?symbol=QQQUSDT", options),
      fetch(base + "continuousKlines?pair=QQQUSDT&contractType=TRADIFI_PERPETUAL&interval=1m&limit=120", options),
    ]);
    if (![depthResponse, tradesResponse, priceResponse, candlesResponse].every(r => r.ok)) throw new Error("binance_qqq_liquidity_data_unavailable");
    const [depth, trades, priceData, candles] = await Promise.all([depthResponse.json(), tradesResponse.json(), priceResponse.json(), candlesResponse.json()]) as [{ bids?: DepthRow[]; asks?: DepthRow[] }, TradeRow[], { price?: string }, CandleRow[]];
    const spot = finite(priceData?.price);
    if (!(spot > 0) || !Array.isArray(depth.bids) || !Array.isArray(depth.asks) || !Array.isArray(trades) || !Array.isArray(candles)) throw new Error("invalid_binance_qqq_liquidity_payload");
    const bucketSize = Math.max(spot * 0.0005, 0.01);
    type Aggregate = { bidDepth: number; askDepth: number; buyTrades: number; sellTrades: number; volume: number; buyReaction: number; sellReaction: number };
    const levels = new Map<number, Aggregate>();
    const get = (p: number) => { const key = bucket(p, bucketSize); if (!levels.has(key)) levels.set(key, { bidDepth: 0, askDepth: 0, buyTrades: 0, sellTrades: 0, volume: 0, buyReaction: 0, sellReaction: 0 }); return levels.get(key)!; };
    for (const [p,q] of depth.bids) { const price = finite(p), qty = finite(q); if (price > 0 && qty > 0) get(price).bidDepth += price * qty; }
    for (const [p,q] of depth.asks) { const price = finite(p), qty = finite(q); if (price > 0 && qty > 0) get(price).askDepth += price * qty; }
    for (const trade of trades) { const p = finite(trade.price), notional = p * finite(trade.qty); if (!(p > 0 && notional > 0)) continue; const level = get(p); level.volume += notional; if (trade.buyerMaker) level.sellTrades += notional; else level.buyTrades += notional; }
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
    const score = (v: Aggregate, side: "buy" | "sell") => {
      const depth = side === "buy" ? v.bidDepth / maxBid : v.askDepth / maxAsk;
      const flow = side === "buy" ? v.buyTrades / maxBuy : v.sellTrades / maxSell;
      const reaction = side === "buy" ? v.buyReaction / maxBuyReact : v.sellReaction / maxSellReact;
      return Math.round((depth * 35 + flow * 30 + (v.volume / maxVolume) * 20 + reaction * 15) * 100) / 100;
    };
    const candidates = Array.from(levels.entries()).map(([price,v]) => ({ price, v }));
    const build = (side: "buy" | "sell") => candidates
      .filter(({price,v}) => side === "buy" ? price < spot && (v.bidDepth > 0 || v.buyTrades > 0) : price > spot && (v.askDepth > 0 || v.sellTrades > 0))
      .map(({price,v}) => ({ price, score: score(v,side), depthNotional: side === "buy" ? v.bidDepth : v.askDepth, tradeNotional: side === "buy" ? v.buyTrades : v.sellTrades, reactionCount: side === "buy" ? v.buyReaction : v.sellReaction }))
      .filter(row => row.score >= 18).sort((a,b) => b.score - a.score).slice(0,5)
      .sort((a,b) => side === "buy" ? b.price - a.price : a.price - b.price);
    return NextResponse.json({ symbol: "QQQUSDT", spot, bucketSize, asOf: Date.now(), tradeCount: trades.length, depthLevels: depth.bids.length + depth.asks.length, buyWalls: build("buy"), sellWalls: build("sell"), model: "synthetic-liquidity-v1", methodology: { orderBookDepth: 35, aggressiveTradeFlow: 30, tradedVolumeProfile: 20, candleReaction: 15 }, caveat: "Not options OI/GEX. Single depth snapshot and recent aggregated trades; spoofing/cancellations can distort displayed liquidity." }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[Market Analysis] QQQ wall calculation failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "qqq_wall_calculation_failed" }, { status: 502, headers: { "Cache-Control": "private, no-store" } });
  }
}
