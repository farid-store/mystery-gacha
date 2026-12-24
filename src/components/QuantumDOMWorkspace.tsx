"use client";
import {useCallback,useEffect,useMemo,useState,type FormEvent} from "react";
import {useAuth} from "@/lib/auth/AuthProvider";
import styles from "./QuantumDOMWorkspace.module.css";

type Candle={time:number;open:number;high:number;low:number;close:number;volume:number};
type Level={price:number;qty:number;notional:number};
type Trade={price:number;qty:number;time:number;buyerTaker:boolean};
type Source="futures"|"spot";
type Snapshot={markPrice:number|null;changePct:number|null;quoteVolume:number|null;funding:number|null;openInterest:number|null;spread:number|null;updatedAt:number|null};
const FUT="https://fapi.binance.com/fapi/v1/";
const SPOT="https://api.binance.com/api/v3/";
const SYMBOLS=["XAUUSDT","QQQUSDT","XAUTUSDT","PAXGUSDT"];
const TFS=["1m","5m","15m","1h","4h"];
function num(v:unknown){if(typeof v==="number"&&Number.isFinite(v))return v;if(typeof v==="string"&&v.trim()&&Number.isFinite(Number(v)))return Number(v);return 0;}
function fmt(v:number,digits=2){return v.toLocaleString("en-US",{maximumFractionDigits:digits});}
function fmtPct(v:number|null){return v==null?"—":(v>=0?"+":"")+v.toFixed(2)+"%";}
async function getJson(url:string){
 const response=await fetch(url,{cache:"no-store"});
 const payload=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(String(payload.msg||payload.message||("HTTP "+response.status)));
 if(payload&&typeof payload==="object"&&!Array.isArray(payload)&&"code" in payload)throw new Error(String(payload.msg||"Binance API error "+payload.code));
 return payload;
}
function normalizeCandle(row:any):Candle{return {time:num(row[0]),open:num(row[1]),high:num(row[2]),low:num(row[3]),close:num(row[4]),volume:num(row[5])};}
function normalizeLevels(rows:any[]):Level[]{return (Array.isArray(rows)?rows:[]).map(row=>({price:num(row[0]),qty:num(row[1]),notional:num(row[0])*num(row[1])})).filter(row=>row.price>0&&row.qty>0);}
function chartY(value:number,min:number,max:number,top:number,height:number){return top+(max-value)/(max-min||1)*height;}
function fmtTime(value:number){return new Date(value).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",hour:"2-digit",minute:"2-digit",day:"2-digit",month:"short"});}

export default function QuantumDOMWorkspace(){
 const {user,loading:authLoading}=useAuth();
 const [symbol,setSymbol]=useState("XAUUSDT"),[draft,setDraft]=useState("XAUUSDT"),[source,setSource]=useState<Source>("futures"),[timeframe,setTimeframe]=useState("5m");
 const [candles,setCandles]=useState<Candle[]>([]),[bids,setBids]=useState<Level[]>([]),[asks,setAsks]=useState<Level[]>([]),[trades,setTrades]=useState<Trade[]>([]);
 const [snapshot,setSnapshot]=useState<Snapshot>({markPrice:null,changePct:null,quoteVolume:null,funding:null,openInterest:null,spread:null,updatedAt:null});
 const [loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[error,setError]=useState(""),[bookError,setBookError]=useState("");
 const [updated,setUpdated]=useState(0),[reload,setReload]=useState(0);
 const [bookDepth,setBookDepth]=useState(12);

 const load=useCallback(async()=>{
  if(!user)return;
  setRefreshing(true);
  try{
   const base=source==="futures"?FUT:SPOT,encoded=encodeURIComponent(symbol);
   const klineUrl=base+"klines?symbol="+encoded+"&interval="+encodeURIComponent(timeframe)+"&limit=160";
   const depthUrl=base+"depth?symbol="+encoded+"&limit=50";
   const tickerUrl=base+"ticker/24hr?symbol="+encoded;
   const [klineData,depthData,tickerData]=await Promise.all([getJson(klineUrl),getJson(depthUrl),getJson(tickerUrl)]);
   if(!Array.isArray(klineData)||!klineData.length)throw new Error("Binance mengembalikan candle kosong untuk "+symbol+".");
   const nextCandles=klineData.map(normalizeCandle);
   const nextBids=normalizeLevels(depthData.bids).sort((a,b)=>b.price-a.price);
   const nextAsks=normalizeLevels(depthData.asks).sort((a,b)=>a.price-b.price);
   if(!nextBids.length||!nextAsks.length)throw new Error("Order book belum memiliki level bid/ask.");
   let funding:number|null=null,openInterest:number|null=null,nextTrades:Trade[]=[];
   if(source==="futures"){
    const optional=await Promise.allSettled([
     getJson(FUT+"premiumIndex?symbol="+encoded),
     getJson(FUT+"openInterest?symbol="+encoded),
     getJson(FUT+"aggTrades?symbol="+encoded+"&limit=40")
    ]);
    if(optional[0].status==="fulfilled")funding=num(optional[0].value.lastFundingRate)*100;
    if(optional[1].status==="fulfilled")openInterest=num(optional[1].value.openInterest);
    if(optional[2].status==="fulfilled")nextTrades=(Array.isArray(optional[2].value)?optional[2].value:[]).map((item:any)=>({price:num(item.p),qty:num(item.q),time:num(item.T),buyerTaker:!Boolean(item.m)})).reverse();
   }else{
    const rawTrades=await getJson(SPOT+"trades?symbol="+encoded+"&limit=40").catch(()=>[]);
    nextTrades=(Array.isArray(rawTrades)?rawTrades:[]).map((item:any)=>({price:num(item.price),qty:num(item.qty),time:num(item.time),buyerTaker:!Boolean(item.isBuyerMaker)})).reverse();
   }
   const bestBid=nextBids[0]?.price??0,bestAsk=nextAsks[0]?.price??0;
   setCandles(nextCandles);setBids(nextBids);setAsks(nextAsks);setTrades(nextTrades);
   setSnapshot({
    markPrice:source==="futures"?num(tickerData.lastPrice):num(tickerData.lastPrice),
    changePct: tickerData.priceChangePercent==null?null:num(tickerData.priceChangePercent),
    quoteVolume:tickerData.quoteVolume==null?null:num(tickerData.quoteVolume),
    funding,openInterest,spread:bestBid>0&&bestAsk>0?bestAsk-bestBid:null,updatedAt:Date.now()
   });
   setUpdated(Date.now());setError("");setBookError("");
  }catch(cause){
   setError(cause instanceof Error?cause.message:"Data market tidak dapat dimuat.");
   setCandles([]);setBids([]);setAsks([]);setTrades([]);
  }finally{setLoading(false);setRefreshing(false);}
 },[user,symbol,source,timeframe]);

 useEffect(()=>{if(authLoading)return;if(!user){setLoading(false);setError("Sesi anggota belum aktif.");return;}let stop=false,timer:ReturnType<typeof setTimeout>|undefined;const tick=async()=>{if(document.visibilityState==="visible")await load();if(!stop)timer=setTimeout(tick,10000);};void load().then(()=>{if(!stop)timer=setTimeout(tick,10000);});const vis=()=>{if(document.visibilityState==="visible")void load();};document.addEventListener("visibilitychange",vis);return()=>{stop=true;if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",vis);};},[authLoading,user,load,reload]);

 const price=snapshot.markPrice??candles[candles.length-1]?.close??0;
 const spreadPct=snapshot.spread&&price>0?snapshot.spread/price*100:null;
 const book=useMemo(()=>{
  const bidTotal=bids.slice(0,20).reduce((s,x)=>s+x.notional,0),askTotal=asks.slice(0,20).reduce((s,x)=>s+x.notional,0),total=bidTotal+askTotal;
  return {bidTotal,askTotal,imbalance:total>0?(bidTotal-askTotal)/total*100:0,ratio:askTotal>0?bidTotal/askTotal:null};
 },[bids,asks]);
 const maxQty=Math.max(1,...bids.slice(0,bookDepth).map(x=>x.qty),...asks.slice(0,bookDepth).map(x=>x.qty));
 const flow=useMemo(()=>{const buy=trades.filter(t=>t.buyerTaker).reduce((s,t)=>s+t.price*t.qty,0),sell=trades.filter(t=>!t.buyerTaker).reduce((s,t)=>s+t.price*t.qty,0);return {buy,sell,net:buy-sell,total:buy+sell};},[trades]);
 const chart=useMemo(()=>{
  if(candles.length<2)return null;
  const min=Math.min(...candles.map(c=>c.low)),max=Math.max(...candles.map(c=>c.high)),top=18,height=286,width=960;
  const candleWidth=Math.max(2,Math.min(8,width/candles.length*.55));
  const items=candles.map((c,index)=>{
   const x=20+index/(candles.length-1)*width,yOpen=chartY(c.open,min,max,top,height),yClose=chartY(c.close,min,max,top,height),yHigh=chartY(c.high,min,max,top,height),yLow=chartY(c.low,min,max,top,height);
   return {x,yOpen,yClose,yHigh,yLow,up:c.close>=c.open,bodyY:Math.min(yOpen,yClose),bodyH:Math.max(1,Math.abs(yClose-yOpen)),volume:c.volume};
  });
  const volumeMax=Math.max(1,...candles.map(c=>c.volume));
  const volumeItems=items.map((item,index)=>({x:item.x,y:340-item.volume/volumeMax*38,w:candleWidth,h:item.volume/volumeMax*38,up:item.up}));
  return {min,max,items,volumeItems,first:candles[0].time,last:candles[candles.length-1].time};
 },[candles]);
 const submitSymbol=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();const value=draft.toUpperCase().replace(/[^A-Z0-9]/g,"");if(value.length<5||value.length>20){setError("Symbol tidak valid.");return;}setSymbol(value);setError("");};
 const statusLabel=updated&&Date.now()-updated<25000?"LIVE REST":"STALE";
 if(authLoading||loading&&candles.length===0)return <div className={styles.loading}><span className={styles.loader}/>Mengambil market data publik Binance…</div>;
 return <section className={styles.workspace+" gb-quantum-dom-workspace"}>
  <header className={styles.header}><div><div className={styles.eyebrow}>QUANTUM DOM <span/> MARKET MICROSTRUCTURE</div><h1>Quantum DOM</h1><p>Order book, depth imbalance, candle structure, dan trade flow dari endpoint publik Binance.</p></div><div className={styles.headerActions}><span className={styles.status+" "+styles[(statusLabel==="LIVE REST"?"live":"stale")]}><i/>{statusLabel}</span><button type="button" onClick={()=>void load()} disabled={refreshing}>{refreshing?"Updating…":"Refresh"}</button></div></header>
  <section className={styles.controlBar}>
   <form onSubmit={submitSymbol} className={styles.symbolForm}><label>SYMBOL<input value={draft} onChange={e=>setDraft(e.target.value.toUpperCase())} list="qdom-symbols" spellCheck={false}/><datalist id="qdom-symbols">{SYMBOLS.map(value=><option value={value} key={value}/>)}</datalist></label><button type="submit">Load pair</button></form>
   <label className={styles.controlLabel}>SOURCE<select value={source} onChange={e=>setSource(e.target.value as Source)}><option value="futures">Binance Futures</option><option value="spot">Binance Spot</option></select></label>
   <div className={styles.tfGroup}>{TFS.map(value=><button type="button" key={value} className={timeframe===value?styles.activeTf:""} onClick={()=>setTimeframe(value)}>{value}</button>)}</div>
  </section>
  {error?<div className={styles.error}><b>Market source unavailable</b><span>{error}</span><small>Symbol mungkin tidak terdaftar pada market yang dipilih atau endpoint sedang membatasi permintaan. Tidak ada data pengganti yang digunakan.</small></div>:null}
  <section className={styles.marketStrip}>
   <article><small>LAST PRICE</small><strong>{price>0?fmt(price,price<10?5:2):"—"}</strong><span>{symbol} · {source.toUpperCase()}</span></article>
   <article><small>24H CHANGE</small><strong className={(snapshot.changePct||0)>=0?styles.good:styles.bad}>{fmtPct(snapshot.changePct)}</strong><span>Binance ticker</span></article>
   <article><small>24H QUOTE VOLUME</small><strong>{snapshot.quoteVolume==null?"—":snapshot.quoteVolume.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</strong><span>USDT quote volume if reported</span></article>
   <article><small>SPREAD</small><strong>{snapshot.spread==null?"—":fmt(snapshot.spread,price<10?5:3)}</strong><span>{spreadPct==null?"—":spreadPct.toFixed(4)+"%"} of mid price</span></article>
   <article><small>FUNDING RATE</small><strong>{source==="futures"&&snapshot.funding!=null?fmtPct(snapshot.funding):"—"}</strong><span>{source==="futures"?"Futures only":"Not available on Spot"}</span></article>
   <article><small>OPEN INTEREST</small><strong>{source==="futures"&&snapshot.openInterest!=null?fmt(snapshot.openInterest,2):"—"}</strong><span>{source==="futures"?"Futures only":"Not available on Spot"}</span></article>
  </section>

  <div className={styles.mainGrid}>
   <section className={styles.panel+" "+styles.chartPanel}>
    <div className={styles.panelHead}><div><h2>Price structure</h2><p>{candles.length} candles · {timeframe} · {chart?fmtTime(chart.first)+" → "+fmtTime(chart.last):"No chart data"}</p></div><span className={styles.tag}>OHLCV</span></div>
    {chart?<svg viewBox="0 0 1000 400" role="img" aria-label="Binance OHLC candlestick chart">
     {[20,90,160,230,300,360].map(y=><line key={y} x1="20" x2="980" y1={y} y2={y} stroke="rgba(215,205,179,.09)" strokeDasharray="3 5"/>)}
     {chart.items.map((item,index)=><g key={index}><line x1={item.x} x2={item.x} y1={item.yHigh} y2={item.yLow} stroke={item.up?"#66c99a":"#ec7b80"} strokeWidth="1.2"/><rect x={item.x-3} y={item.bodyY} width="6" height={item.bodyH} rx="1" fill={item.up?"#66c99a":"#ec7b80"}/></g>)}
     {chart.volumeItems.map((item,index)=><rect key={"v"+index} x={item.x-2} y={item.y} width={4} height={item.h} fill={item.up?"rgba(102,201,154,.38)":"rgba(236,123,128,.38)"}/>)}
     <text x="22" y="14" fill="#929ba2" fontSize="10">HIGH {fmt(chart.max,5)}</text><text x="22" y="395" fill="#929ba2" fontSize="10">LOW {fmt(chart.min,5)}</text>
    </svg>:<div className={styles.empty}>Candle belum tersedia untuk symbol dan timeframe ini.</div>}
    <div className={styles.chartFoot}><span>Source: {source==="futures"?"fapi.binance.com":"api.binance.com"}</span><span>Refresh period 10s · REST</span></div>
   </section>
   <section className={styles.panel+" "+styles.bookPanel}>
    <div className={styles.panelHead}><div><h2>Order book depth</h2><p>Top bid/ask levels by price and quantity.</p></div><label className={styles.depthSelect}>LEVELS<select value={bookDepth} onChange={e=>setBookDepth(num(e.target.value))}><option value={8}>8</option><option value={12}>12</option><option value={20}>20</option></select></label></div>
    {bids.length&&asks.length?<div className={styles.bookColumns}>
     <div className={styles.bookSide}><div className={styles.bookLabel+" "+styles.askText}>ASK · SELL</div><div className={styles.bookHeader}><span>PRICE</span><span>QTY</span><span>NOTIONAL</span></div>{asks.slice(0,bookDepth).reverse().map((item,index)=><div className={styles.bookRow} key={"a"+index}><i style={{width:Math.max(2,item.notional/Math.max(1,...asks.slice(0,bookDepth).map(x=>x.notional))*100)+"%"}}/><b className={styles.askText}>{fmt(item.price,5)}</b><span>{fmt(item.qty,3)}</span><small>{item.notional.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</small></div>)}</div>
     <div className={styles.bookSide}><div className={styles.bookLabel+" "+styles.bidText}>BID · BUY</div><div className={styles.bookHeader}><span>PRICE</span><span>QTY</span><span>NOTIONAL</span></div>{bids.slice(0,bookDepth).map((item,index)=><div className={styles.bookRow} key={"b"+index}><i style={{width:Math.max(2,item.notional/Math.max(1,...bids.slice(0,bookDepth).map(x=>x.notional))*100)+"%"}}/><b className={styles.bidText}>{fmt(item.price,5)}</b><span>{fmt(item.qty,3)}</span><small>{item.notional.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</small></div>)}</div>
    </div>:<div className={styles.empty}>Order book belum tersedia.</div>}
    <div className={styles.imbalance}><div><small>TOP 20 BID NOTIONAL</small><b className={styles.bidText}>{book.bidTotal.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</b></div><div><small>TOP 20 ASK NOTIONAL</small><b className={styles.askText}>{book.askTotal.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</b></div><div><small>DEPTH IMBALANCE</small><b className={book.imbalance>=0?styles.bidText:styles.askText}>{book.imbalance>=0?"+":""}{book.imbalance.toFixed(2)}%</b></div></div>
   </section>
  </div>

  <div className={styles.lowerGrid}>
   <section className={styles.panel}><div className={styles.panelHead}><div><h2>Liquidity heatmap</h2><p>Ranked visible depth notional; not a liquidation feed.</p></div><span className={styles.tag}>LIVE BOOK</span></div>
    <div className={styles.depthHeat}>{[...asks.slice(0,10).reverse().map(x=>({...x,kind:"ask"})),...bids.slice(0,10).map(x=>({...x,kind:"bid"}))].map((item,index)=><div className={styles.heatRow} key={item.kind+index}><span>{item.kind==="ask"?"ASK":"BID"}</span><b>{fmt(item.price,5)}</b><div className={styles.heatBar}><i className={item.kind==="ask"?styles.askFill:styles.bidFill} style={{width:Math.max(2,item.notional/Math.max(1,...bids.slice(0,10).map(x=>x.notional),...asks.slice(0,10).map(x=>x.notional))*100)+"%"}}/></div><small>{item.notional.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</small></div>)}</div>
   </section>
   <section className={styles.panel}><div className={styles.panelHead}><div><h2>Recent aggressor flow</h2><p>{trades.length} recent trades from {source==="futures"?"aggTrades":"trades"}.</p></div><span className={styles.tag}>TRADE TAPE</span></div>
    <div className={styles.flowStats}><div><small>BUY TAKER</small><b className={styles.good}>{flow.buy.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</b></div><div><small>SELL TAKER</small><b className={styles.bad}>{flow.sell.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</b></div><div><small>NET FLOW</small><b className={flow.net>=0?styles.good:styles.bad}>{flow.net>=0?"+":""}{flow.net.toLocaleString("en-US",{notation:"compact",maximumFractionDigits:2})}</b></div></div>
    <div className={styles.tradeTape}>{trades.slice(-15).reverse().map((trade,index)=><div key={index}><span className={trade.buyerTaker?styles.good:styles.bad}>{trade.buyerTaker?"BUY":"SELL"}</span><b>{fmt(trade.price,5)}</b><small>{fmt(trade.qty,4)}</small><time>{new Date(trade.time).toLocaleTimeString("id-ID",{timeZone:"Asia/Jakarta"})}</time></div>)}{!trades.length?<div className={styles.empty}>Tidak ada trade tape.</div>:null}</div>
   </section>
  </div>
  <footer className={styles.footer}>DATA SOURCE <b>BINANCE PUBLIC {source.toUpperCase()} REST API</b> · NO SYNTHETIC MARKET DATA</footer>
 </section>;
}
