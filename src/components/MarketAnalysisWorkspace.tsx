"use client";

import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent } from "react";

type Bar = { time: number; open: number; high: number; low: number; close: number; symbol: string; timeframe: string };
type FeedState = "loading" | "live" | "stale" | "offline" | "error";
type MtfRow = { direction: "bullish" | "bearish" | "neutral" | "insufficient"; sample: number; last: number | null; mean?: number; changePct: number | null };
type MarketPayload = { bars?: Bar[]; mtf?: Record<string, MtfRow>; status?: FeedState; receivedAt?: number | null; account?: { label?: string } | null; error?: string; source?: string; sourceLabel?: string };
type WallLevel = { price: number; score: number; depthNotional: number; tradeNotional: number; reactionCount: number; persistence?: number; depthChangePct?: number | null; status?: "Strong" | "Weakening" | "New / Unconfirmed" };
type WallLiquidityEvent = { side: "buy" | "sell"; price: number; previousNotional: number; currentNotional: number; changePct: number; status: "Withdrawn" };
type WallAbsorption = { side: "bid" | "ask"; price: number; aggressiveNotional: number; restingDepth: number; reactionCount: number; persistence: number; label: string };
type WallPayload = { model?: string; methodology?: Record<string, number>; caveat?: string; symbol?: string; spot?: number; bucketSize?: number; asOf?: number; tradeCount?: number; depthLevels?: number; snapshotCount?: number; latestTradeAt?: number; tradeAgeSeconds?: number | null; buyWalls?: WallLevel[]; sellWalls?: WallLevel[]; liquidityEvents?: WallLiquidityEvent[]; absorptionCandidates?: WallAbsorption[]; error?: string };


const TF_LIST = ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"];
const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 });
const timeFmt = (n: number) => new Date(n * 1000).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" });

const BINANCE_INTERVALS: Record<string, string> = { M1: "1m", M5: "5m", M15: "15m", M30: "30m", H1: "1h", H4: "4h", D1: "1d", W1: "1w" };
const BINANCE_HOSTS = {
  fut: "https://fapi.binance.com/fapi/v1/",
  spot: "https://api.binance.com/api/v3/",
  mirror: "https://data-api.binance.vision/api/v3/",
} as const;

async function fetchBinanceJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-store", headers: { Accept: "application/json" } });
    return await response.json() as unknown;
  } finally {
    clearTimeout(timeout);
  }
}

// Same public browser-side kline host order as Quantum DOM: Futures -> Spot.
// The public Spot mirror is used only when the Spot request itself fails.
async function fetchBinanceKlines(symbol: string, timeframe: string): Promise<Bar[]> {
  const interval = BINANCE_INTERVALS[timeframe];
  if (!interval) throw new Error("unsupported_binance_timeframe");
  const request = (base: string, limit: number) =>
    fetchBinanceJson(base + "klines?" + new URLSearchParams({ symbol, interval, limit: String(limit) }).toString());
  let payload: unknown;
  try {
    payload = await request(BINANCE_HOSTS.fut, 1500);
    if (!Array.isArray(payload)) throw new Error("Binance Futures returned a non-array response");
  } catch (futuresError) {
    try {
      payload = await request(BINANCE_HOSTS.spot, 1000);
    } catch {
      payload = await request(BINANCE_HOSTS.mirror, 1000);
    }
    if (!Array.isArray(payload)) {
      const detail = payload && typeof payload === "object" && "msg" in payload
        ? String((payload as { msg?: unknown }).msg || "")
        : "";
      throw new Error(detail || (futuresError instanceof Error ? futuresError.message : "Binance candle feed unavailable"));
    }
  }
  if (!Array.isArray(payload)) throw new Error("Binance returned an invalid kline payload");
  const bars = payload.map((row: unknown) => {
    const k = row as unknown[];
    return {
      time: Math.floor(Number(k[0]) / 1000),
      open: Number(k[1]), high: Number(k[2]), low: Number(k[3]), close: Number(k[4]),
      symbol, timeframe,
    };
  }).filter((bar: Bar) =>
    bar.time > 0 &&
    [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite) &&
    bar.high >= Math.max(bar.open, bar.close, bar.low) &&
    bar.low <= Math.min(bar.open, bar.close, bar.high)
  ).sort((a: Bar, b: Bar) => a.time - b.time);
  if (!bars.length) throw new Error("binance_ohlc_empty");
  return bars;
}


type BinanceDepthPayload = { bids?: [string,string][]; asks?: [string,string][] };
type BinanceTrade = { p: string; q: string; m: boolean; T: number };
async function fetchBrowserQqqWalls(): Promise<WallPayload> {
  const base = BINANCE_HOSTS.fut;
  const [depthRaw, tradesRaw, priceRaw, candlesRaw] = await Promise.all([
    fetchBinanceJson(base + "depth?symbol=QQQUSDT&limit=500"),
    fetchBinanceJson(base + "aggTrades?symbol=QQQUSDT&limit=1000"),
    fetchBinanceJson(base + "ticker/price?symbol=QQQUSDT"),
    fetchBinanceJson(base + "klines?symbol=QQQUSDT&interval=1m&limit=120"),
  ]);
  const depth = depthRaw as BinanceDepthPayload;
  const trades = tradesRaw as BinanceTrade[];
  const price = priceRaw as { price?: string };
  const candles = candlesRaw as unknown[][];
  const spot = Number(price?.price);
  if (!(spot > 0) || !Array.isArray(depth?.bids) || !Array.isArray(depth?.asks) || !Array.isArray(trades) || !Array.isArray(candles)) {
    const message = [depthRaw, tradesRaw, priceRaw, candlesRaw].find(x => x && typeof x === "object" && "msg" in x) as { msg?: string } | undefined;
    throw new Error(message?.msg || "binance_qqq_liquidity_data_unavailable");
  }
  const bucketSize = 0.25;
  type Agg = { bidDepth: number; askDepth: number; buyTrades: number; sellTrades: number; volume: number; buyReaction: number; sellReaction: number };
  const levels = new Map<number,Agg>();
  const get = (priceLevel: number) => {
    const key = Math.round(priceLevel / bucketSize) * bucketSize;
    if (!levels.has(key)) levels.set(key,{bidDepth:0,askDepth:0,buyTrades:0,sellTrades:0,volume:0,buyReaction:0,sellReaction:0});
    return levels.get(key)!;
  };
  for (const [p,q] of depth.bids) { const px=Number(p), qty=Number(q); if(px>0&&qty>0)get(px).bidDepth+=px*qty; }
  for (const [p,q] of depth.asks) { const px=Number(p), qty=Number(q); if(px>0&&qty>0)get(px).askDepth+=px*qty; }
  for (const trade of trades) { const px=Number(trade.p), notional=px*Number(trade.q); if(px>0&&notional>0){const level=get(px);level.volume+=notional;if(trade.m)level.sellTrades+=notional;else level.buyTrades+=notional;} }
  for (const candle of candles) {
    const high=Number(candle[2]), low=Number(candle[3]), close=Number(candle[4]);
    if(!(high>0&&low>0&&close>0))continue;
    for(const [levelPrice,value] of levels){if(Math.abs(high-levelPrice)<=bucketSize*1.5&&close<levelPrice)value.sellReaction++;if(Math.abs(low-levelPrice)<=bucketSize*1.5&&close>levelPrice)value.buyReaction++;}
  }
  const values=Array.from(levels.entries());
  const max=(pick:(v:Agg)=>number)=>Math.max(1,...values.map(([,v])=>pick(v)));
  const maxBid=max(v=>v.bidDepth),maxAsk=max(v=>v.askDepth),maxBuy=max(v=>v.buyTrades),maxSell=max(v=>v.sellTrades),maxVolume=max(v=>v.volume),maxBuyReact=max(v=>v.buyReaction),maxSellReact=max(v=>v.sellReaction);
  const build=(side:"buy"|"sell")=>values.map(([price,v])=>{
    const depth=side==="buy"?v.bidDepth/maxBid:v.askDepth/maxAsk;
    const flow=side==="buy"?v.sellTrades/maxSell:v.buyTrades/maxBuy;
    const volume=v.volume/maxVolume;
    const reaction=side==="buy"?v.buyReaction/maxBuyReact:v.sellReaction/maxSellReact;
    const score=Math.round((depth*40+flow*30+volume*20+reaction*10)*100)/100;
    return {price,score,depthNotional:side==="buy"?v.bidDepth:v.askDepth,tradeNotional:side==="buy"?v.sellTrades:v.buyTrades,reactionCount:side==="buy"?v.buyReaction:v.sellReaction,persistence:0,depthChangePct:null,status:"New / Unconfirmed" as const};
  }).filter(row=>side==="buy"?row.price<spot&&row.depthNotional>0:row.price>spot&&row.depthNotional>0)
    .filter(row=>row.score>=18).sort((a,b)=>b.score-a.score).slice(0,5)
    .sort((a,b)=>side==="buy"?b.price-a.price:a.price-b.price);
  const latestTradeAt=trades.reduce((latest,t)=>Math.max(latest,Number(t.T)||0),0);
  return {symbol:"QQQUSDT",spot,bucketSize,asOf:Date.now(),latestTradeAt,tradeAgeSeconds:latestTradeAt?Math.max(0,Math.round((Date.now()-latestTradeAt)/1000)):null,tradeCount:trades.length,depthLevels:depth.bids.length+depth.asks.length,snapshotCount:1,buyWalls:build("buy"),sellWalls:build("sell"),liquidityEvents:[],absorptionCandidates:[],model:"synthetic-liquidity-browser-v1",methodology:{orderBookDepth:40,aggressiveTradeFlow:30,tradedVolumeProfile:20,candleReaction:10},caveat:"Single live browser snapshot; persistence and withdrawal history are not included."};
}

function summarizeBinanceMtf(bars: Bar[]): MtfRow {
  if (bars.length < 20) return { direction: "insufficient", sample: bars.length, last: bars[bars.length - 1]?.close ?? null, changePct: null };
  const recent = bars.slice(-20), last = recent[recent.length - 1].close;
  const mean = recent.reduce((sum, bar) => sum + bar.close, 0) / recent.length;
  const changePct = recent[0].close ? ((last - recent[0].close) / recent[0].close) * 100 : 0;
  return { direction: last > mean ? "bullish" : last < mean ? "bearish" : "neutral", sample: bars.length, last, mean, changePct };
}

function CandleChart({ bars, sourceLabel, buyWalls = [], sellWalls = [] }: { bars: Bar[]; sourceLabel: string; buyWalls?: WallLevel[]; sellWalls?: WallLevel[] }) {
  const visible = bars.slice(-90);
  const [tool,setTool]=useState<"cursor"|"horizontal"|"trendline"|"rectangle"|"fibonacci">("cursor");
  const [drawings,setDrawings]=useState<Array<{id:number;kind:"horizontal"|"trendline"|"rectangle"|"fibonacci";a:{x:number;y:number};b?:{x:number;y:number}}>>([]);
  const [pending,setPending]=useState<{x:number;y:number}|null>(null);
  if (!visible.length) return <div className="ma-empty"><div className="ma-cross">⌁</div><h3>Belum ada candle untuk instrumen ini</h3><p>Sumber terhubung, tetapi belum ada OHLC valid untuk simbol dan timeframe yang dipilih.</p></div>;
  const width=920,height=390,pad={top:20,right:78,bottom:28,left:12};
  const lo=Math.min(...visible.map(b=>b.low)),hi=Math.max(...visible.map(b=>b.high));
  const span=Math.max(hi-lo,1e-8),y=(v:number)=>pad.top+(hi-v)/span*(height-pad.top-pad.bottom);
  const step=(width-pad.left-pad.right)/visible.length,bodyW=Math.max(2,Math.min(8,step*.62)),last=visible[visible.length-1];
  const point=(event:ReactMouseEvent<SVGSVGElement>)=>{const rect=event.currentTarget.getBoundingClientRect();return{x:Math.max(pad.left,Math.min(width-pad.right,((event.clientX-rect.left)/rect.width)*width)),y:Math.max(pad.top,Math.min(height-pad.bottom,((event.clientY-rect.top)/rect.height)*height))};};
  const priceAt=(py:number)=>hi-(py-pad.top)/(height-pad.top-pad.bottom)*span;
  const onChartClick=(event:ReactMouseEvent<SVGSVGElement>)=>{
    if(tool==="cursor")return;
    const p=point(event);
    if(tool==="horizontal"){setDrawings(old=>[...old,{id:Date.now(),kind:"horizontal",a:p}]);return;}
    if(!pending){setPending(p);return;}
    setDrawings(old=>[...old,{id:Date.now(),kind:tool,a:pending,b:p}]);setPending(null);
  };
  const tools:[typeof tool,string,string][]=[["cursor","Cursor","↖"],["horizontal","Horizontal line","—"],["trendline","Trendline","／"],["rectangle","Rectangle","▱"],["fibonacci","Fibonacci","F"]];
  return <div className="ma-chart-wrap">
    <div className="ma-chart-meta"><span>{visible.length} candles · {timeFmt(visible[0].time)} — {timeFmt(last.time)} WIB</span><strong className={last.close>=last.open?"up":"down"}>{fmt(last.close)}</strong></div>
    <div className="ma-drawing-toolbar" role="toolbar" aria-label="Chart drawing tools">
      {tools.map(([id,label,glyph])=><button type="button" key={id} className={tool===id?"active":""} title={label} aria-label={label} onClick={()=>{setTool(id);setPending(null);}}>{glyph}<span>{label}</span></button>)}
      <button type="button" className="ma-drawing-clear" onClick={()=>{setDrawings([]);setPending(null);}}>Clear drawings</button>
      {pending?<small>Choose second point</small>:null}
    </div>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={"Grafik candlestick OHLC dari "+sourceLabel} onClick={onChartClick} style={{cursor:tool==="cursor"?"crosshair":"crosshair",touchAction:"pan-y"}}>
      {[0,1,2,3,4].map(i=>{const yy=pad.top+i*(height-pad.top-pad.bottom)/4,value=hi-i*span/4;return <g key={i}><line x1={pad.left} x2={width-pad.right+4} y1={yy} y2={yy} stroke="#263448" strokeDasharray="3 5"/><text x={width-pad.right+9} y={yy+4} fill="#8e9bad" fontSize="10">{fmt(value)}</text></g>;})}
      {visible.map((b,i)=>{const x=pad.left+i*step+step/2,up=b.close>=b.open,top=y(Math.max(b.open,b.close)),bottom=y(Math.min(b.open,b.close));return <g key={b.time}><line x1={x} x2={x} y1={y(b.high)} y2={y(b.low)} stroke={up?"#49c99a":"#df747d"} strokeWidth="1.2"/><rect x={x-bodyW/2} y={top} width={bodyW} height={Math.max(1.5,bottom-top)} fill={up?"#49c99a":"#df747d"} rx=".5"/></g>;})}
      {buyWalls.filter(w=>w.price>=lo&&w.price<=hi).slice(0,3).map(w=><g key={"put-wall-"+w.price}><line x1={pad.left} x2={width-pad.right+4} y1={y(w.price)} y2={y(w.price)} stroke="#49c99a" strokeWidth="1.6" strokeDasharray="7 4"/><text x={pad.left+7} y={y(w.price)-5} fill="#49c99a" fontSize="10" fontWeight="700">BUY WALL · {fmt(w.price)}</text></g>)}
      {sellWalls.filter(w=>w.price>=lo&&w.price<=hi).slice(0,3).map(w=><g key={"call-wall-"+w.price}><line x1={pad.left} x2={width-pad.right+4} y1={y(w.price)} y2={y(w.price)} stroke="#df747d" strokeWidth="1.6" strokeDasharray="7 4"/><text x={pad.left+7} y={y(w.price)-5} fill="#df747d" fontSize="10" fontWeight="700">SELL WALL · {fmt(w.price)}</text></g>)}
      {drawings.map(d=>{
        if(d.kind==="horizontal")return <g key={d.id}><line x1={pad.left} x2={width-pad.right} y1={d.a.y} y2={d.a.y} stroke="#e5bd78" strokeWidth="1.5" strokeDasharray="6 4"/><text x={width-pad.right+7} y={d.a.y-5} fill="#e5bd78" fontSize="10">{fmt(priceAt(d.a.y))}</text></g>;
        if(!d.b)return null;
        if(d.kind==="trendline")return <line key={d.id} x1={d.a.x} y1={d.a.y} x2={d.b.x} y2={d.b.y} stroke="#e5bd78" strokeWidth="1.8"/>;
        if(d.kind==="rectangle")return <rect key={d.id} x={Math.min(d.a.x,d.b.x)} y={Math.min(d.a.y,d.b.y)} width={Math.max(1,Math.abs(d.b.x-d.a.x))} height={Math.max(1,Math.abs(d.b.y-d.a.y))} fill="#e5bd78" fillOpacity=".09" stroke="#e5bd78" strokeWidth="1.4"/>;
        const b=d.b;
        if(!b)return null;
        if(d.kind!=="fibonacci")return null;
        const levels=[0,.236,.382,.5,.618,.786,1];
        return <g key={d.id}>{levels.map(level=>{const yy=d.a.y+(b.y-d.a.y)*level;return <g key={level}><line x1={Math.min(d.a.x,b.x)} x2={Math.max(d.a.x,b.x)} y1={yy} y2={yy} stroke="#d8b779" strokeOpacity=".85" strokeDasharray="4 3"/><text x={Math.max(d.a.x,b.x)+4} y={yy-3} fill="#d8b779" fontSize="9">{level.toFixed(3)} · {fmt(priceAt(yy))}</text></g>;})}</g>;
      })}
      {pending?<circle cx={pending.x} cy={pending.y} r="4" fill="#e5bd78" stroke="#101a28" strokeWidth="2"/>:null}
    </svg>
    <div className="ma-chart-legend"><span><i className="bull"/> Bullish</span><span><i className="bear"/> Bearish</span><span>Source: {sourceLabel}</span><span>{drawings.length} drawings</span></div>
  </div>;
}
export default function MarketAnalysisWorkspace() {
  const [state, setState] = useState<FeedState>("loading");
  const [updatedAt, setUpdatedAt] = useState(0);
  const [accountLabel, setAccountLabel] = useState("—");
  const [symbol, setSymbol] = useState("XAUUSD");
  const [source, setSource] = useState<"mt5" | "binance">("mt5");
  const [sourceLabel, setSourceLabel] = useState("Admin MT5 · marketBars");
  const [timeframe, setTimeframe] = useState("M15");
  const [bars, setBars] = useState<Bar[]>([]);
  const [mtf, setMtf] = useState<Record<string, MtfRow>>({});
  const [loadingBars, setLoadingBars] = useState(false);
  const [error, setError] = useState("");
  const [wallData, setWallData] = useState<WallPayload | null>(null);
  const [wallLoading, setWallLoading] = useState(false);
  const [wallError, setWallError] = useState("");
  const [wallRetry, setWallRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const load = async () => {
      setLoadingBars(true);
      try {
        if (source === "binance") {
          const contractSymbol = symbol === "XAUUSD" ? "XAUUSDT" : "QQQUSDT";
          const frames = Array.from(new Set([timeframe, "M5", "M15", "M30", "H1", "H4", "D1"]));
          const results = await Promise.allSettled(frames.map(tf => fetchBinanceKlines(contractSymbol, tf)));
          const selectedIndex = frames.indexOf(timeframe);
          const selected = results[selectedIndex];
          if (selected.status !== "fulfilled") throw selected.reason;
          const nextMtf: Record<string, MtfRow> = {};
          frames.forEach((tf, index) => {
            const result = results[index];
            nextMtf[tf] = result.status === "fulfilled"
              ? summarizeBinanceMtf(result.value)
              : { direction: "insufficient", sample: 0, last: null, changePct: null };
          });
          if (!active) return;
          setBars(selected.value);
          setMtf(nextMtf);
          setState("live");
          setUpdatedAt(Date.now());
          setAccountLabel("Public Binance market feed");
          setSourceLabel("Binance Futures → Spot fallback · browser direct");
        } else {
          const query = new URLSearchParams({ symbol, timeframe, source });
          const response = await fetch("/api/market-analysis/bars?" + query.toString(), { cache: "no-store" });
          const data = await response.json() as MarketPayload;
          if (!response.ok) throw new Error(data.error || "Market feed unavailable");
          if (!active) return;
          setBars(Array.isArray(data.bars) ? data.bars : []);
          setMtf(data.mtf && typeof data.mtf === "object" ? data.mtf : {});
          setState(data.status || "offline");
          setUpdatedAt(data.receivedAt || 0);
          setAccountLabel(data.account?.label || "Admin MT5");
          setSourceLabel(data.sourceLabel || "Admin MT5 · marketBars");
        }
        setError("");
      } catch (e) {
        if (active) { setState("error"); setError(e instanceof Error ? e.message : "Source unavailable"); }
      } finally { if (active) setLoadingBars(false); }
    };
    setState("loading");
    setBars([]);
    setMtf({});
    setError("");
    setSourceLabel(source === "binance" ? "Binance USDⓈ-M TradFi Perpetual" : "Admin MT5 · marketBars");
    void load();
    timer = setInterval(load, 60_000);
    return () => { active = false; if (timer) clearInterval(timer); };
  }, [symbol, timeframe, source]);


  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const loadWalls = async () => {
      if (source !== "binance" || symbol !== "QQQUSD") {
        setWallData(null); setWallError(""); setWallLoading(false); return;
      }
      setWallLoading(true);
      try {
        const data = await fetchBrowserQqqWalls();
        if (active) { setWallData(data); setWallError(""); }
      } catch (e) {
        if (active) { setWallData(null); setWallError(e instanceof Error ? e.message : "Liquidity wall feed unavailable"); }
      } finally { if (active) setWallLoading(false); }
    };
    void loadWalls();
    timer = setInterval(loadWalls, 60_000);
    return () => { active = false; if (timer) clearInterval(timer); };
  }, [source, symbol, wallRetry]);

  const analysis = useMemo(() => {
    if (bars.length < 10) return null;
    const recent = bars.slice(-60), highs = recent.map(b=>b.high), lows = recent.map(b=>b.low);
    const high = Math.max(...highs), low = Math.min(...lows), last = recent[recent.length-1].close;
    const mean = recent.slice(-20).reduce((s,b)=>s+b.close,0) / Math.min(20,recent.length);
    const direction = last > mean ? "Bullish" : last < mean ? "Bearish" : "Neutral";
    const range = high-low;
    const pivots: { index: number; price: number; kind: "high" | "low" }[] = [];
    for (let i = 2; i < recent.length - 2; i++) {
      const b = recent[i];
      const isHigh = recent.slice(i - 2, i).every(x => b.high > x.high) && recent.slice(i + 1, i + 3).every(x => b.high >= x.high);
      const isLow = recent.slice(i - 2, i).every(x => b.low < x.low) && recent.slice(i + 1, i + 3).every(x => b.low <= x.low);
      if (isHigh) pivots.push({ index: i, price: b.high, kind: "high" });
      if (isLow) pivots.push({ index: i, price: b.low, kind: "low" });
    }
    const pivotHighs = pivots.filter(p => p.kind === "high");
    const pivotLows = pivots.filter(p => p.kind === "low");
    const lastPivotHigh = pivotHighs[pivotHighs.length - 1];
    const lastPivotLow = pivotLows[pivotLows.length - 1];
    const priorPivotHigh = pivotHighs[pivotHighs.length - 2];
    const priorPivotLow = pivotLows[pivotLows.length - 2];
    const tolerance = Math.max(range * 0.0015, Math.abs(last) * 0.00001);
    const equalHighs = pivotHighs.filter(p => pivotHighs.some(q => q.index !== p.index && Math.abs(q.price - p.price) <= tolerance));
    const equalLows = pivotLows.filter(p => pivotLows.some(q => q.index !== p.index && Math.abs(q.price - p.price) <= tolerance));
    const higherHighs = !!(priorPivotHigh && lastPivotHigh && lastPivotHigh.price > priorPivotHigh.price + tolerance);
    const lowerHighs = !!(priorPivotHigh && lastPivotHigh && lastPivotHigh.price < priorPivotHigh.price - tolerance);
    const higherLows = !!(priorPivotLow && lastPivotLow && lastPivotLow.price > priorPivotLow.price + tolerance);
    const lowerLows = !!(priorPivotLow && lastPivotLow && lastPivotLow.price < priorPivotLow.price - tolerance);
    const structureTrend = higherHighs && higherLows ? "Bullish structure" :
      lowerHighs && lowerLows ? "Bearish structure" : "Unclassified structure";
    const brokeHigh = !!lastPivotHigh && last > lastPivotHigh.price;
    const brokeLow = !!lastPivotLow && last < lastPivotLow.price;
    const breakState = brokeHigh
      ? (structureTrend === "Bearish structure" ? "Bullish CHoCH" : structureTrend === "Bullish structure" ? "Bullish BOS" : "Bullish break · unclassified")
      : brokeLow
        ? (structureTrend === "Bullish structure" ? "Bearish CHoCH" : structureTrend === "Bearish structure" ? "Bearish BOS" : "Bearish break · unclassified")
        : "No confirmed structure break";
    const lastBar = recent[recent.length - 1];
    const highPool = equalHighs.length ? equalHighs.reduce((sum,p)=>sum+p.price,0) / equalHighs.length : null;
    const lowPool = equalLows.length ? equalLows.reduce((sum,p)=>sum+p.price,0) / equalLows.length : null;
    const sweptHigh = highPool !== null && lastBar.high > highPool + tolerance && lastBar.close < highPool;
    const sweptLow = lowPool !== null && lastBar.low < lowPool - tolerance && lastBar.close > lowPool;
    const midpoint = (high + low) / 2;
    const premiumDiscount = last > midpoint ? "Premium" : last < midpoint ? "Discount" : "Equilibrium";
    const localHigh = Math.max(...recent.slice(-12).map(b=>b.high)), localLow = Math.min(...recent.slice(-12).map(b=>b.low));
    const fib = [0.236,0.382,0.5,0.618,0.786].map(level=>({level,price:high-range*level}));
    return { high, low, last, mean, direction, localHigh, localLow, fib, lastPivotHigh, lastPivotLow, priorPivotHigh, priorPivotLow, breakState, structureTrend, equalHighs, equalLows, tolerance, sweptHigh, sweptLow, highPool, lowPool, midpoint, premiumDiscount };
  }, [bars]);

  const displaySymbol = source === "binance" ? (symbol === "XAUUSD" ? "XAUUSDT" : "QQQUSDT") : symbol;
  const feedLabel = source === "binance" ? ({ loading: "CONNECTING", live: "BINANCE FUTURES LIVE", stale: "DATA DELAYED", offline: "BINANCE OFFLINE", error: "SOURCE UNAVAILABLE" } as Record<FeedState,string>)[state] : ({ loading: "CONNECTING", live: "ADMIN MT5 LIVE", stale: "DATA DELAYED", offline: "MT5 OFFLINE", error: "SOURCE UNAVAILABLE" } as Record<FeedState,string>)[state];

  return (
    <main className="ma-shell">
      <header className="ma-head"><div><div className="ma-eyebrow">GOLDEN BREAK CAPITAL / INTELLIGENCE</div><h1>Market Analysis</h1><p>Market structure and price context from Admin MT5 or Binance USDⓈ-M perpetual OHLC.</p></div><div className={"ma-status "+state}><i/>{feedLabel}</div></header>
      <section className="ma-toolbar">
        <label>DATA SOURCE<select value={source} onChange={e=>{setSource(e.target.value as "mt5"|"binance");setSymbol("XAUUSD");}}><option value="mt5">Admin MT5</option><option value="binance">Binance Futures</option></select></label>
        <label>INSTRUMENT<select value={symbol} onChange={e=>setSymbol(e.target.value)}>{(source==="binance"?["XAUUSD","QQQUSD"]:["XAUUSD","EURUSD","GBPUSD","USDJPY","US100","BTCUSD"]).map(x=><option key={x} value={x}>{source==="binance"?(x==="XAUUSD"?"XAUUSDT":"QQQUSDT"):x}</option>)}</select></label>
        <label>TIMEFRAME<select value={timeframe} onChange={e=>setTimeframe(e.target.value)}>{TF_LIST.map(x=><option key={x}>{x}</option>)}</select></label>
        <div className="ma-source"><span>ACTIVE FEED</span><strong>{sourceLabel}</strong></div>
        <div className="ma-source"><span>{source==="binance"?"MARKET FEED":"SELECTED ACCOUNT"}</span><strong>{accountLabel}</strong></div>
        <div className="ma-source"><span>OHLC RECORDS</span><strong>{bars.length} bars {loadingBars?"· syncing":""}</strong></div>
      </section>
      <section className="ma-grid">
        <article className="ma-panel ma-chart"><div className="ma-panel-head"><div><span className="ma-kicker">01 / PRICE ACTION</span><h2>{displaySymbol} · {timeframe}</h2></div><span className="ma-tag">{source==="binance"?"BINANCE FUTURES OHLC":"ADMIN MT5 OHLC"}</span></div><CandleChart bars={bars} sourceLabel={sourceLabel} buyWalls={source === "binance" && symbol === "QQQUSD" ? wallData?.buyWalls : []} sellWalls={source === "binance" && symbol === "QQQUSD" ? wallData?.sellWalls : []}/>{error?<p className="ma-error">{error}</p>:null}</article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">02 / TREND CONTEXT</span><h2>{timeframe} Bias</h2></div></div>{analysis?<div className="ma-metrics"><div><span>Directional bias</span><b className={analysis.direction==="Bullish"?"up":analysis.direction==="Bearish"?"down":""}>{analysis.direction}</b></div><div><span>Last close</span><b>{fmt(analysis.last)}</b></div><div><span>20-bar mean</span><b>{fmt(analysis.mean)}</b></div><div><span>Sample</span><b>{Math.min(60,bars.length)} bars</b></div></div>:<div className="ma-empty compact"><h3>Insufficient candle history</h3><p>Minimal 10 candle untuk membaca bias awal.</p></div>}</article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">03 / MULTI-TIMEFRAME</span><h2>Trend Alignment</h2></div><span className="ma-tag">{source==="binance"?"BINANCE FUTURES":"ADMIN MT5"}</span></div><div className="ma-mtf-list">{["M5","M15","M30","H1","H4","D1"].map(tf=>{const row=mtf[tf];const label=row?.direction==="bullish"?"Bullish":row?.direction==="bearish"?"Bearish":row?.direction==="neutral"?"Neutral":"Insufficient data";return <div className="ma-mtf-row" key={tf}><b>{tf}</b><span className={row?.direction==="bullish"?"up":row?.direction==="bearish"?"down":""}>{label}</span><small>{row?.last!=null?fmt(row.last):"—"}</small><small>{row?.changePct!=null?(row.changePct>0?"+":"")+row.changePct.toFixed(2)+"%":(row?.sample??0)+" / 20+ bars"}</small></div>})}</div><p className="ma-structure-note">Bias dihitung per timeframe dari close terakhir terhadap mean 20 candle. Setiap timeframe dibaca terpisah dari sumber terpilih; data kurang dari 20 candle tidak diberi arah.</p></article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">04 / LIQUIDITY RANGE</span><h2>Recent High / Low</h2></div></div>{analysis?<div className="ma-levels"><div><span>Recent swing high</span><b>{fmt(analysis.localHigh)}</b></div><div><span>Recent swing low</span><b>{fmt(analysis.localLow)}</b></div><div><span>Equal-high pool candidates</span><b>{analysis.equalHighs.length ? fmt(Math.max(...analysis.equalHighs.map((p:any)=>p.price)))+" · "+analysis.equalHighs.length+" pivots" : "Not detected"}</b></div><div><span>Equal-low pool candidates</span><b>{analysis.equalLows.length ? fmt(Math.min(...analysis.equalLows.map((p:any)=>p.price)))+" · "+analysis.equalLows.length+" pivots" : "Not detected"}</b></div><div><span>60-bar high / low</span><b>{fmt(analysis.high)} / {fmt(analysis.low)}</b></div><div><span>Range midpoint (EQ)</span><b>{fmt(analysis.midpoint)}</b></div><div><span>Current range zone</span><b className={analysis.premiumDiscount==="Premium"?"down":analysis.premiumDiscount==="Discount"?"up":""}>{analysis.premiumDiscount}</b></div><div><span>Liquidity sweep validation</span><b className={analysis.sweptHigh||analysis.sweptLow?"up":""}>{analysis.sweptHigh?"Buy-side sweep confirmed":analysis.sweptLow?"Sell-side sweep confirmed":"No confirmed sweep"}</b></div></div>:<div className="ma-empty compact"><h3>Not calculated</h3><p>Menunggu histori OHLC yang cukup.</p></div>}</article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">05 / MARKET STRUCTURE</span><h2>Structure Monitor</h2></div></div>{analysis?<div className="ma-levels"><div><span>Latest confirmed swing high</span><b>{analysis.lastPivotHigh?fmt(analysis.lastPivotHigh.price):"Insufficient pivots"}</b></div><div><span>Latest confirmed swing low</span><b>{analysis.lastPivotLow?fmt(analysis.lastPivotLow.price):"Insufficient pivots"}</b></div><div><span>Previous swing high</span><b>{analysis.priorPivotHigh?fmt(analysis.priorPivotHigh.price):"—"}</b></div><div><span>Previous swing low</span><b>{analysis.priorPivotLow?fmt(analysis.priorPivotLow.price):"—"}</b></div><div><span>Structure sequence</span><b className={analysis.structureTrend==="Bullish structure"?"up":analysis.structureTrend==="Bearish structure"?"down":""}>{analysis.structureTrend}</b></div><div><span>Close validation</span><b className={analysis.breakState.startsWith("Bullish")?"up":analysis.breakState.startsWith("Bearish")?"down":""}>{analysis.breakState}</b></div><p className="ma-structure-note">BOS/CHoCH memakai urutan dua swing high dan dua swing low yang telah terkonfirmasi. Break valid jika close candle terakhir melewati pivot terakhir. Equal-high/low sweep hanya dikonfirmasi jika wick menembus pool dan candle yang sama ditutup kembali di sisi dalam level.</p></div>:<div className="ma-empty compact"><h3>Awaiting OHLC</h3><p>Structure requires valid candle history.</p></div>}</article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">06 / FIBONACCI</span><h2>Range Retracement</h2></div></div>{analysis?<div className="ma-fib">{analysis.fib.map(x=><div key={x.level}><span>{x.level.toFixed(3)}</span><b>{fmt(x.price)}</b></div>)}</div>:<div className="ma-empty compact"><h3>Awaiting confirmed range</h3><p>Fibonacci is derived from the latest 60-bar high-low range.</p></div>}</article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">07 / KEY LEVELS</span><h2>Price Reference Map</h2></div><span className="ma-tag">60-BAR RANGE</span></div>{analysis?<div className="ma-levels"><div><span>Range high · resistance reference</span><b>{fmt(analysis.high)}</b></div><div><span>Confirmed swing high</span><b>{analysis.lastPivotHigh?fmt(analysis.lastPivotHigh.price):"Unavailable"}</b></div><div><span>Equilibrium · 50%</span><b>{fmt(analysis.midpoint)}</b></div><div><span>Confirmed swing low</span><b>{analysis.lastPivotLow?fmt(analysis.lastPivotLow.price):"Unavailable"}</b></div><div><span>Range low · support reference</span><b>{fmt(analysis.low)}</b></div><p className="ma-structure-note">Reference levels dihitung dari 60 candle terakhir dan pivot terkonfirmasi. Ini bukan order level broker atau rekomendasi entry.</p></div>:<div className="ma-empty compact"><h3>Awaiting OHLC</h3><p>Key levels need valid candle history.</p></div>}</article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">08 / ORDER FLOW</span><h2>Order Book</h2></div></div><div className="ma-empty compact"><h3>Depth feed not available</h3><p>marketBars stores OHLC only. Level II bid/ask depth requires a separate broker depth source.</p></div></article>

        {source === "binance" && symbol === "QQQUSD" ? <article className="ma-panel ma-walls">
          <div className="ma-panel-head"><div><span className="ma-kicker">09 / SYNTHETIC LIQUIDITY MODEL</span><h2>QQQ Liquidity &amp; Wall Intelligence</h2></div><span className="ma-tag">BINANCE MARKET DATA</span></div>
          <p className="ma-structure-note">Estimasi zona konsentrasi likuiditas dari order-book depth, transaksi agregat, volume transaksi per harga, dan reaksi candle. Ini bukan options Open Interest/Gamma Wall.</p>
          {wallLoading && !wallData ? <div className="ma-empty compact"><h3>Calculating price-level concentration</h3><p>Mengambil snapshot depth dan transaksi pasar QQQUSDT.</p></div> : wallError ? <div className="ma-empty compact"><h3>Wall model unavailable</h3><p>{wallError}</p><button type="button" className="ma-retry" onClick={()=>setWallRetry(v=>v+1)}>Retry market data</button></div> : wallData ? <>
            <div className="ma-wall-summary"><div><span>REFERENCE PRICE · QQQUSDT</span><b>{wallData.spot ? fmt(wallData.spot) : "—"}</b></div><div><span>TRADE PRINTS</span><b>{wallData.tradeCount ?? 0}</b></div><div><span>DEPTH LEVELS</span><b>{wallData.depthLevels ?? 0}</b></div><div><span>BUCKET SIZE</span><b>{wallData.bucketSize ? fmt(wallData.bucketSize) : "—"}</b></div></div>
            <div className="ma-wall-columns">
              <div><div className="ma-wall-title up">ESTIMATED PUT / BUY WALL</div>{(wallData.buyWalls || []).length ? wallData.buyWalls!.map(w=><div className="ma-wall-row" key={"b"+w.price}><div><b>{fmt(w.price)}</b><small>Depth {Math.round(w.depthNotional).toLocaleString("en-US")} · Agg. trades {Math.round(w.tradeNotional).toLocaleString("en-US")} · Persist {w.persistence !== undefined ? Math.round(w.persistence*100)+"%" : "—"} · Depth Δ {w.depthChangePct !== undefined && w.depthChangePct !== null ? (w.depthChangePct > 0 ? "+" : "")+w.depthChangePct+"%" : "new"} · {w.status || "New / Unconfirmed"}</small></div><div className="ma-wall-meter"><i style={{width:w.score+"%"}}/></div><strong>{w.score}</strong></div>) : <p className="ma-structure-note">Belum ada buy wall yang memenuhi ambang model.</p>}</div>
              <div><div className="ma-wall-title down">ESTIMATED CALL / SELL WALL</div>{(wallData.sellWalls || []).length ? wallData.sellWalls!.map(w=><div className="ma-wall-row" key={"s"+w.price}><div><b>{fmt(w.price)}</b><small>Depth {Math.round(w.depthNotional).toLocaleString("en-US")} · Agg. trades {Math.round(w.tradeNotional).toLocaleString("en-US")} · Persist {w.persistence !== undefined ? Math.round(w.persistence*100)+"%" : "—"} · Depth Δ {w.depthChangePct !== undefined && w.depthChangePct !== null ? (w.depthChangePct > 0 ? "+" : "")+w.depthChangePct+"%" : "new"} · {w.status || "New / Unconfirmed"}</small></div><div className="ma-wall-meter sell"><i style={{width:w.score+"%"}}/></div><strong>{w.score}</strong></div>) : <p className="ma-structure-note">Belum ada sell wall yang memenuhi ambang model.</p>}</div>
            </div>
            <div className="ma-wall-columns ma-wall-events">
              <div><div className="ma-wall-title down">LIQUIDITY WITHDRAWAL</div>{(wallData.liquidityEvents || []).length ? wallData.liquidityEvents!.map((event,i)=><div className="ma-wall-row" key={"withdraw-"+event.side+"-"+event.price+"-"+i}><div><b>{event.side === "buy" ? "Bid" : "Ask"} · {fmt(event.price)}</b><small>Depth {Math.round(event.previousNotional).toLocaleString("en-US")} → {Math.round(event.currentNotional).toLocaleString("en-US")} · Δ {event.changePct}%</small></div><strong>Withdrawn</strong></div>) : <p className="ma-structure-note">Belum ada penarikan depth signifikan pada bucket yang sama.</p>}</div>
              <div><div className="ma-wall-title up">POTENTIAL ABSORPTION</div>{(wallData.absorptionCandidates || []).length ? wallData.absorptionCandidates!.map((item,i)=><div className="ma-wall-row" key={"absorb-"+item.side+"-"+item.price+"-"+i}><div><b>{item.label} · {fmt(item.price)}</b><small>Aggressor {Math.round(item.aggressiveNotional).toLocaleString("en-US")} · Resting depth {Math.round(item.restingDepth).toLocaleString("en-US")} · Reactions {item.reactionCount} · Persist {Math.round(item.persistence*100)}%</small></div><strong>{item.side.toUpperCase()}</strong></div>) : <p className="ma-structure-note">Belum ada kandidat absorption dengan kombinasi flow, depth, reaksi harga, dan persistensi.</p>}</div>
            </div>
            <p className="ma-structure-note">Snapshot: {wallData.asOf ? new Date(wallData.asOf).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})+" WIB" : "—"} · Last trade: {wallData.latestTradeAt ? new Date(wallData.latestTradeAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})+" WIB" : "—"} · Depth levels: {wallData.depthLevels ?? 0}. Skor relatif 0–100, bukan probabilitas. {wallData.caveat || "Single live browser snapshot; liquidity can change or be cancelled."}</p>
          </> : <div className="ma-empty compact"><h3>Waiting for QQQ market data</h3><p>Wall model hanya aktif pada Binance Futures · QQQUSDT.</p></div>}
        </article> : null}
      </section>
      <footer className="ma-foot"><span>FEED STATUS: {feedLabel} · {bars.length} VALID BARS</span><span>{updatedAt?"Last data update "+new Date(updatedAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})+" WIB":source==="binance"?"No Binance candle update":"No MT5 heartbeat received"}</span></footer>
      <style jsx>{`
        .ma-shell{min-height:calc(100dvh - 108px);padding:clamp(18px,2.4vw,36px);background:#0b111b;color:#e8edf5;font-family:Arial,sans-serif}
        .ma-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin:0 auto 24px;max-width:1680px}
        .ma-eyebrow,.ma-kicker,.ma-source span{font-size:10px;letter-spacing:1.5px;color:#9aabc1;font-weight:700}
        h1{font-size:clamp(27px,3vw,40px);letter-spacing:-1.2px;margin:9px 0 6px;font-weight:650}.ma-head p{color:#8e9bad;margin:0;font-size:13px}
        .ma-status{display:flex;align-items:center;gap:9px;border:1px solid #2b3b50;border-radius:7px;padding:11px 14px;background:#101a28;font-size:10px;letter-spacing:1px;font-weight:700;white-space:nowrap}
        .ma-status i{width:7px;height:7px;border-radius:50%;background:#8391a4}.ma-status.live i{background:#4cc99a;box-shadow:0 0 10px #4cc99a}.ma-status.error i,.ma-status.offline i{background:#d87979}.ma-status.stale i{background:#d5a65c}
        .ma-toolbar{max-width:1680px;margin:0 auto 18px;padding:16px;display:flex;align-items:end;gap:16px;flex-wrap:wrap;background:linear-gradient(145deg,#111d2c,#0f1927);border:1px solid #26364b;border-radius:11px;box-shadow:0 8px 24px rgba(0,0,0,.1)}
        label{display:grid;gap:7px;color:#9aabc1;font-size:9px;letter-spacing:1.1px;font-weight:700}select{min-width:120px;background:#0b1421;color:#e8edf5;border:1px solid #2a3a50;border-radius:5px;padding:10px 30px 10px 11px;font-size:12px}
        .ma-source{display:grid;gap:7px;padding:0 12px;border-left:1px solid #29384b}.ma-source strong{font-size:12px;font-weight:600;color:#d9e1ec}
        .ma-grid{max-width:1680px;margin:auto;display:grid;grid-template-columns:1.5fr 1fr;gap:14px}.ma-panel{min-width:0;background:linear-gradient(145deg,#111d2c,#0f1927);border:1px solid #26364b;border-radius:11px;padding:clamp(14px,1.5vw,20px);min-height:220px;box-shadow:0 10px 28px rgba(0,0,0,.12)}
        .ma-chart{grid-row:span 2;min-height:510px}.ma-panel-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid #233147}
        .ma-panel h2{font-size:15px;margin:6px 0 0;font-weight:600}.ma-tag{font-size:9px;color:#d2ac6c;border:1px solid #59492f;border-radius:4px;padding:6px 8px;letter-spacing:.6px}
        .ma-chart-wrap{padding-top:14px}.ma-drawing-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:10px 0 8px;padding:7px;background:#0b1421;border:1px solid #26364b;border-radius:7px}.ma-drawing-toolbar button{display:inline-flex;align-items:center;gap:6px;background:transparent;border:1px solid transparent;border-radius:5px;color:#aebbd0;padding:7px 9px;font-size:10px;cursor:pointer}.ma-drawing-toolbar button.active{background:#263449;border-color:#8b7049;color:#f0cc8e}.ma-drawing-toolbar button span{font-size:10px}.ma-drawing-toolbar .ma-drawing-clear{margin-left:auto;border-color:#344256}.ma-drawing-toolbar small{color:#e5bd78;font-size:10px;padding:0 5px}.ma-chart-meta{display:flex;justify-content:space-between;gap:12px;color:#8e9bad;font-size:10px;margin-bottom:8px}.ma-chart-meta strong{font-size:14px}.ma-chart-wrap svg{width:100%;height:auto;display:block;overflow:visible;user-select:none}.ma-chart-legend{display:flex;gap:15px;flex-wrap:wrap;color:#8493a7;font-size:10px;padding-top:8px}.ma-chart-legend span{display:flex;align-items:center;gap:6px}.ma-chart-legend i{width:8px;height:8px;border-radius:2px}.bull{background:#49c99a}.bear{background:#df747d}
        .ma-empty{height:390px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;max-width:480px;margin:auto;padding:22px}.ma-empty h3{font-size:15px;margin:12px 0 7px}.ma-empty p{font-size:12px;line-height:1.7;color:#8e9bad;margin:0}.ma-cross{font-size:44px;color:#c6a36b}.ma-empty.compact{height:150px;padding:14px}.ma-empty.compact h3{font-size:13px}
        .ma-metrics,.ma-levels{padding-top:8px}.ma-metrics>div,.ma-levels>div,.ma-fib>div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 3px;border-bottom:1px solid #1d2a3c;font-size:11px}.ma-metrics span,.ma-levels span,.ma-fib span{color:#8e9bad}.ma-metrics b,.ma-levels b,.ma-fib b{font-size:12px;color:#e3eaf3;font-weight:600}.up{color:#49c99a!important}.down{color:#df747d!important}.ma-mtf-list{padding-top:8px}.ma-mtf-row{display:grid;grid-template-columns:48px 1fr 100px 72px;align-items:center;gap:8px;padding:11px 3px;border-bottom:1px solid #1d2a3c;font-size:11px}.ma-mtf-row>b{color:#d9e1ec}.ma-mtf-row>span{font-weight:700}.ma-mtf-row>small{text-align:right;color:#9aa8ba;font-size:10px}.ma-structure-note{font-size:10px;line-height:1.6;color:#8796aa;margin:12px 2px 0}.ma-error{font-size:11px;color:#df8a8f}.ma-retry{margin-top:12px;border:1px solid #8b7049;background:#1b2634;color:#e8c98f;border-radius:6px;padding:8px 12px;font-size:11px;font-weight:700;cursor:pointer}.ma-retry:hover{background:#263449}
        .ma-wall-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:15px 0}.ma-wall-summary>div{background:#0b1421;border:1px solid #223047;border-radius:6px;padding:10px}.ma-wall-summary span{display:block;color:#8796aa;font-size:9px;letter-spacing:.8px}.ma-wall-summary b{display:block;margin-top:6px;font-size:14px}.ma-wall-columns{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:16px}.ma-wall-title{font-size:10px;font-weight:800;letter-spacing:1px;margin-bottom:8px}.ma-wall-row{display:grid;grid-template-columns:minmax(100px,1fr) minmax(70px,1fr) 30px;gap:10px;align-items:center;padding:10px 2px;border-bottom:1px solid #1d2a3c}.ma-wall-row>div:first-child{display:grid;gap:4px}.ma-wall-row b{font-size:12px}.ma-wall-row small{font-size:9px;color:#8796aa}.ma-wall-row strong{text-align:right;font-size:11px}.ma-wall-meter{height:6px;background:#253448;border-radius:8px;overflow:hidden}.ma-wall-meter i{display:block;height:100%;background:#49c99a;border-radius:8px}.ma-wall-meter.sell i{background:#df747d}.ma-foot{max-width:1680px;margin:14px auto 0;display:flex;justify-content:space-between;gap:12px;color:#78879b;font-size:10px;flex-wrap:wrap}
        @media(max-width:850px){.ma-head{flex-direction:column}.ma-grid{grid-template-columns:1fr}.ma-wall-columns{grid-template-columns:1fr}.ma-wall-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.ma-chart{grid-row:auto;min-height:0}.ma-empty{height:270px}.ma-toolbar{align-items:stretch}.ma-source{padding:7px 0;border:0}.ma-mtf-row{grid-template-columns:42px 1fr 86px 62px;gap:5px}.ma-drawing-toolbar button span{display:none}.ma-drawing-toolbar button{padding:8px 10px}.ma-drawing-toolbar .ma-drawing-clear{margin-left:auto}}
      `}</style>
    </main>
  );
}
