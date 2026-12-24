"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {useAuth} from "@/lib/auth/AuthProvider";
import styles from "./ShareCenterWorkspace.module.css";

type Row=Record<string,any>&{id:string};
type Account=Row&{accountLabel?:string;name?:string;currency?:string;receivedAt?:unknown;updatedAt?:unknown;positions?:Row[];mtf?:Row[];fibo?:Row[]};
type DayValue={pnl:number;trades:number};
type MarketLevel={label:string;price:number;weight:number};
type MarketBundle={symbol:string;price:number;levels:MarketLevel[];supports:MarketLevel[];resistances:MarketLevel[];poc:number|null;vwap:number|null;funding:number|null;takerRatio:number|null};
type LiquidityBundle={symbol:string;price:number;up:{price:number;score:number}[];down:{price:number;score:number}[];funding:number|null;takerRatio:number|null};

const API="https://fapi.binance.com/fapi/v1/";
const num=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"&&v.trim()&&Number.isFinite(Number(v))?Number(v):0;
function millis(v:unknown):number{if(v&&typeof v==="object"){const x=v as {toMillis?:()=>number;seconds?:number;_seconds?:number};if(typeof x.toMillis==="function")return x.toMillis();if(typeof x.seconds==="number")return x.seconds*1000;if(typeof x._seconds==="number")return x._seconds*1000;}if(v instanceof Date)return v.getTime();if(typeof v==="number")return v>0&&v<1e11?v*1000:v;if(typeof v==="string"){const t=Date.parse(v);return Number.isFinite(t)?t:0;}return 0;}
function dayWib(v:unknown){const t=millis(v);return t?new Date(t+7*3600000).toISOString().slice(0,10):"";}
function money(v:number,c?:string){const cur=String(c||"USD").toUpperCase();try{return new Intl.NumberFormat("id-ID",{style:"currency",currency:/^[A-Z]{3}$/.test(cur)?cur:"USD",maximumFractionDigits:2}).format(v);}catch{return v.toFixed(2);}}
function price(v:number){return v.toLocaleString("en-US",{maximumFractionDigits:5});}
async function getJson(url:string):Promise<any>{const response=await fetch(url,{cache:"no-store"});if(!response.ok)throw new Error("HTTP "+response.status);const payload=await response.json();if(payload&&typeof payload==="object"&&!Array.isArray(payload)&&"code" in payload)throw new Error(String(payload.msg||"Binance API error"));return payload;}
function makeHeader(title:string){return ["*GOLDEN BREAK CAPITAL* · "+title,new Date().toLocaleString("id-ID",{timeZone:"Asia/Jakarta"}),""];}

export default function ShareCenterWorkspace(){
 const {user,loading:authLoading}=useAuth();
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [data,setData]=useState<{account:Account|null;history:Row[];dailyPnl:Row[]}>({account:null,history:[],dailyPnl:[]});
 const [accountsLoading,setAccountsLoading]=useState(true),[dataLoading,setDataLoading]=useState(true),[error,setError]=useState("");
 const [now,setNow]=useState(Date.now()),[reload,setReload]=useState(0);
 const [symbol,setSymbol]=useState("XAUUSDT"),[hideNominal,setHideNominal]=useState(true),[month,setMonth]=useState(()=>new Date(Date.now()+7*3600000).toISOString().slice(0,7));
 const [shareTitle,setShareTitle]=useState("Share Center"),[shareText,setShareText]=useState("Pilih salah satu ringkasan untuk disiapkan.");
 const [market,setMarket]=useState<MarketBundle|null>(null),[liquidity,setLiquidity]=useState<LiquidityBundle|null>(null);
 const [marketLoading,setMarketLoading]=useState(false),[marketError,setMarketError]=useState("");
 const canvasRef=useRef<HTMLCanvasElement>(null);

 useEffect(()=>{const t=window.setInterval(()=>setNow(Date.now()),5000);return()=>window.clearInterval(t);},[]);
 useEffect(()=>{
  if(authLoading)return;
  if(!user){setAccounts([]);setAccountsLoading(false);setDataLoading(false);setError("Sesi anggota belum aktif.");return;}
  let stop=false,timer:ReturnType<typeof setTimeout>|undefined,busy=false;setAccountsLoading(true);
  const load=async()=>{if(stop||busy)return;busy=true;try{const r=await fetch("/api/mt5/accounts?tool=share-center",{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw new Error("Daftar akun MT5 gagal dimuat ("+r.status+").");const p=await r.json();if(!stop){setAccounts(Array.isArray(p.accounts)?p.accounts:[]);setError("");}}catch(e){if(!stop)setError(e instanceof Error?e.message:"Gagal memuat akun.");}finally{busy=false;if(!stop)setAccountsLoading(false);}};
  const tick=async()=>{if(document.visibilityState==="visible")await load();if(!stop)timer=setTimeout(tick,30000);};
  void load().then(()=>{if(!stop)timer=setTimeout(tick,30000);});
  const vis=()=>{if(document.visibilityState==="visible")void load();};document.addEventListener("visibilitychange",vis);
  return()=>{stop=true;if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",vis);};
 },[user,authLoading,reload]);

 const selected=useMemo(()=>[...accounts].sort((a,b)=>{
  const at=millis(a.receivedAt),bt=millis(b.receivedAt),aa=at?Math.max(0,now-at):Infinity,ba=bt?Math.max(0,now-bt):Infinity;
  const al=aa<=20000,bl=ba<=20000;if(al!==bl)return al?-1:1;
  const as=aa>20000&&aa<=60000,bs=ba>20000&&ba<=60000;if(as!==bs)return as?-1:1;
  return bt-at||millis(b.updatedAt)-millis(a.updatedAt);
 })[0]||null,[accounts,now]);
 const accountId=selected?.id||"";
 useEffect(()=>{
  if(!accountId){setData({account:null,history:[],dailyPnl:[]});setDataLoading(!accountsLoading);return;}
  let stop=false,timer:ReturnType<typeof setTimeout>|undefined,busy=false;setDataLoading(true);
  const load=async()=>{if(stop||busy)return;busy=true;try{const r=await fetch("/api/mt5/accounts/"+encodeURIComponent(accountId)+"?part=share-center",{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw new Error("Data Share Center gagal dimuat ("+r.status+").");const p=await r.json();if(!stop){setData({account:p.account||null,history:Array.isArray(p.history)?p.history:[],dailyPnl:Array.isArray(p.dailyPnl)?p.dailyPnl:[]});setError("");}}catch(e){if(!stop)setError(e instanceof Error?e.message:"Gagal memuat data akun.");}finally{busy=false;if(!stop)setDataLoading(false);}};
  void load();const tick=async()=>{if(document.visibilityState==="visible")await load();if(!stop)timer=setTimeout(tick,60000);};timer=setTimeout(tick,60000);
  const vis=()=>{if(document.visibilityState==="visible")void load();};document.addEventListener("visibilitychange",vis);
  return()=>{stop=true;if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",vis);};
 },[accountId,accountsLoading,reload]);

 const monthRows=useMemo(()=>{
  const map=new Map<string,DayValue>(),official=new Set<string>();
  data.dailyPnl.forEach(row=>{const key=[row.date,row.day,row.id].find((v):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v));if(key){official.add(key);map.set(key,{pnl:num(row.pnl??row.netProfit),trades:num(row.trades)});}});
  data.history.forEach(row=>{const key=dayWib(row.closeTime);if(!key||official.has(key))return;const entry=map.get(key)||{pnl:0,trades:0};entry.pnl+=num(row.netProfit);entry.trades+=1;map.set(key,entry);});
  return [...map.entries()].filter(([key])=>key.startsWith(month+"-")).sort((a,b)=>a[0].localeCompare(b[0]));
 },[data.dailyPnl,data.history,month]);
 const monthStats=useMemo(()=>({pnl:monthRows.reduce((s,[,v])=>s+v.pnl,0),days:monthRows.length,trades:monthRows.reduce((s,[,v])=>s+v.trades,0),wins:data.history.filter(row=>dayWib(row.closeTime).startsWith(month+"-")&&num(row.netProfit)>0).length}),[monthRows,data.history,month]);
 const today=dayWib(now),todayRows=data.history.filter(row=>dayWib(row.closeTime)===today),todayNet=todayRows.reduce((s,row)=>s+num(row.netProfit),0),todayWins=todayRows.filter(row=>num(row.netProfit)>0).length;
 const account=data.account||selected,mtf=Array.isArray(account?.mtf)?account.mtf.filter(item=>item.valid):[];

 const fetchMarketBundle=async():Promise<{market:MarketBundle;liquidity:LiquidityBundle}>=>{
  setMarketLoading(true);setMarketError("");
  try{
   const encoded=encodeURIComponent(symbol);
   const [daily,weekly,monthly,intraday,funding,taker]=await Promise.all([
    getJson(API+"klines?symbol="+encoded+"&interval=1d&limit=3"),
    getJson(API+"klines?symbol="+encoded+"&interval=1w&limit=3"),
    getJson(API+"klines?symbol="+encoded+"&interval=1M&limit=3"),
    getJson(API+"klines?symbol="+encoded+"&interval=15m&limit=500"),
    getJson(API+"premiumIndex?symbol="+encoded),
    getJson(API+"takerlongshortRatio?symbol="+encoded+"&period=5m&limit=12")
   ]);
   if(!Array.isArray(daily)||daily.length<2||!Array.isArray(weekly)||weekly.length<2||!Array.isArray(monthly)||!monthly.length||!Array.isArray(intraday)||intraday.length<10)throw new Error("Data candle tidak cukup untuk menghitung level.");
   const last=daily[daily.length-1],previous=daily[daily.length-2],week=weekly[weekly.length-1],prevWeek=weekly[weekly.length-2],monthBar=monthly[monthly.length-1],current=num(intraday[intraday.length-1][4]);
   const levels:MarketLevel[]=[
    {label:"Previous Day High",price:num(previous[2]),weight:3},{label:"Previous Day Low",price:num(previous[3]),weight:3},{label:"Daily Open",price:num(last[1]),weight:3},
    {label:"Previous Week High",price:num(prevWeek[2]),weight:4},{label:"Previous Week Low",price:num(prevWeek[3]),weight:4},{label:"Weekly Open",price:num(week[1]),weight:3},{label:"Monthly Open",price:num(monthBar[1]),weight:3}
   ].filter(item=>item.price>0);
   const recent=intraday.slice(-96);let quote=0,volume=0;const buckets=new Map<number,number>();
   recent.forEach((k:any)=>{const typical=(num(k[2])+num(k[3])+num(k[4]))/3,vol=num(k[7]);quote+=typical*vol;volume+=vol;const step=Math.max(current*.00025,.01),bucket=Math.round(typical/step)*step;buckets.set(bucket,(buckets.get(bucket)||0)+vol);});
   const vwap=volume>0?quote/volume:null,poc=[...buckets.entries()].sort((a,b)=>b[1]-a[1])[0];
   if(vwap)levels.push({label:"24h VWAP proxy",price:vwap,weight:2});if(poc)levels.push({label:"24h Volume POC proxy",price:poc[0],weight:2});
   const sorted=[...levels].sort((a,b)=>a.price-b.price),supports=sorted.filter(item=>item.price<=current).sort((a,b)=>b.price-a.price).slice(0,4),resistances=sorted.filter(item=>item.price>current).sort((a,b)=>a.price-b.price).slice(0,4);
   const takerRows=Array.isArray(taker)?taker:[],takerRatio=takerRows.length?takerRows.reduce((s:number,x:any)=>s+num(x.buySellRatio),0)/takerRows.length:null,fundingRate=funding&&funding.lastFundingRate!=null?num(funding.lastFundingRate)*100:null;
   const marketData:MarketBundle={symbol,price:current,levels,supports,resistances,poc:poc?poc[0]:null,vwap,funding:fundingRate,takerRatio};
   const tiers=[{lev:10,weight:.15},{lev:25,weight:.30},{lev:50,weight:.30},{lev:100,weight:.25}],clusters=new Map<number,number>(),step=Math.max(current*.0007,.01);
   (intraday as any[]).slice(-200).forEach(k=>{
    const high=num(k[2]),low=num(k[3]),close=num(k[4]),quoteVol=num(k[7]),buyQuote=num(k[10]);if(!(quoteVol>0&&close>0))return;
    const buyRatio=Math.max(0,Math.min(1,buyQuote/quoteVol)),typical=(high+low+close)/3;
    tiers.forEach(tier=>{const up=Math.round(typical*(1+1/tier.lev-.004)/step)*step,down=Math.round(typical*(1-1/tier.lev+.004)/step)*step;clusters.set(up,(clusters.get(up)||0)+quoteVol*buyRatio*tier.weight);clusters.set(down,(clusters.get(down)||0)+quoteVol*(1-buyRatio)*tier.weight);});
   });
   const ranked=[...clusters.entries()].map(([p,score])=>({price:p,score})).sort((a,b)=>b.score-a.score);
   const liquidityData:LiquidityBundle={symbol,price:current,up:ranked.filter(x=>x.price>current).slice(0,4),down:ranked.filter(x=>x.price<=current).slice(0,4),funding:fundingRate,takerRatio};
   setMarket(marketData);setLiquidity(liquidityData);return {market:marketData,liquidity:liquidityData};
  }catch(e){const message=e instanceof Error?e.message:"Gagal memuat Binance Futures.";setMarketError(message);setMarket(null);setLiquidity(null);throw e;}
  finally{setMarketLoading(false);}
 };
 const fiboText=()=>{
  if(!mtf.length)return "Data MTF/Fibo belum tersedia pada snapshot EA.";
  return mtf.map(item=>{
   const dir=num(item.dir)>0?"UP":num(item.dir)<0?"DOWN":"NEUTRAL";
   const sides=(["BUY","SELL"] as const).map(label=>{const side=label==="BUY"?item.buy:item.sell;if(!side?.valid)return "";const levels=Array.isArray(side.levels)?side.levels:[];const ote=[num(levels[3]),num(levels[4])].filter(x=>x>0).sort((a,b)=>a-b);return label+" OTE "+(ote.length?ote.map(price).join("–"):"—")+" · SL "+price(num(side.sl))+" · TP "+price(num(side.tp));}).filter(Boolean);
   return String(item.tf||"TF")+" · "+dir+"\n"+(sides.length?sides.join("\n"):"Belum ada setup valid");
  }).join("\n\n");
 };
 const mtfText=()=>mtf.length?mtf.map(item=>String(item.tf||"TF")+": "+(num(item.dir)>0?"UP":num(item.dir)<0?"DOWN":"NEUTRAL")).join("\n"):"Data MTF belum tersedia pada snapshot EA.";
 const makeText=async(kind:string,marketData?:MarketBundle,liquidityData?:LiquidityBundle)=>{
  const footer="\n\n⚠️ Bukan saran finansial. Trading memiliki risiko.\n— Golden Break Capital";
  const header=makeHeader(kind.toUpperCase()).join("\n");
  let body="";
  if(kind==="levels"){
   if(!marketData)throw new Error("Market level belum tersedia.");
   body=["Symbol: "+marketData.symbol+" · Harga: "+price(marketData.price),"","RESISTANCE",...(marketData.resistances.map(x=>x.label+": "+price(x.price))),"","SUPPORT",...(marketData.supports.map(x=>x.label+": "+price(x.price))),"","VWAP 24j: "+(marketData.vwap?price(marketData.vwap):"—"),"Volume POC proxy: "+(marketData.poc?price(marketData.poc):"—"),"Sumber: Binance Futures OHLCV."].join("\n");
  }else if(kind==="liquidity"){
   if(!liquidityData)throw new Error("Liquidity estimate belum tersedia.");
   body=["Symbol: "+liquidityData.symbol+" · Harga: "+price(liquidityData.price),"","CLUSTER DI ATAS · estimasi model",...liquidityData.up.map(x=>price(x.price)+" · skor relatif "+x.score.toExponential(2)),"","CLUSTER DI BAWAH · estimasi model",...liquidityData.down.map(x=>price(x.price)+" · skor relatif "+x.score.toExponential(2)),"","Funding: "+(liquidityData.funding==null?"—":liquidityData.funding.toFixed(4)+"%"),"Taker buy/sell: "+(liquidityData.takerRatio==null?"—":liquidityData.takerRatio.toFixed(3)),"Estimasi berbasis distribusi volume dan asumsi leverage; bukan data likuidasi resmi."].join("\n");
  }else if(kind==="fibo")body=fiboText();
  else if(kind==="mtf")body=mtfText();
  else if(kind==="daily"){
   const positions=Array.isArray(account?.positions)?account.positions:[];
   const currentBalance=num(account?.balance);
   const percentage=currentBalance>0?todayNet/currentBalance*100:null;
   body=["Tanggal WIB: "+dayWib(now),"Closed trade: "+todayRows.length,"Win / Loss: "+todayWins+" / "+(todayRows.length-todayWins),"Win rate: "+(todayRows.length?(todayWins/todayRows.length*100).toFixed(1):"0")+"%","Hasil: "+(hideNominal?(percentage===null?"—":percentage.toFixed(2)+"% terhadap balance saat ini"):money(todayNet,account?.currency)),"Posisi terbuka: "+positions.length].join("\n");
  }else if(kind==="compliance"){
   const positions=Array.isArray(account?.positions)?account.positions:[];
   const noSl=positions.filter(row=>!(num(row.sl)>0));
   body=["Daily loss: "+num(account?.dailyLossPct).toFixed(2)+"% / "+num(account?.dailyLossLimitPct).toFixed(2)+"%","Overall loss: "+num(account?.overallLossPct).toFixed(2)+"% / "+num(account?.overallLossLimitPct).toFixed(2)+"%","Open positions without SL: "+noSl.length+" / "+positions.length,"Reported open risk: "+positions.reduce((s,row)=>s+num(row.riskPct),0).toFixed(2)+"%","Ringkasan snapshot, bukan sertifikasi prop firm."].join("\n");
  }
  return header+"\n"+kind.toUpperCase()+"\n\n"+body+footer;
 };
 const createShare=async(kind:string)=>{
  try{
   setMarketError("");
   let m=market,l=liquidity;
   if(kind==="levels"||kind==="liquidity"||kind==="all"){if(!m||!l){const result=await fetchMarketBundle();m=result.market;l=result.liquidity;}}
   if(kind==="all"){const pieces=[];for(const key of ["levels","liquidity","fibo","mtf"])pieces.push(await makeText(key,m||undefined,l||undefined));setShareTitle("Complete Market Intelligence Pack");setShareText(pieces.join("\n\n━━━━━━━━━━━━\n\n"));}
   else{const titleMap:Record<string,string>={levels:"Key Levels",liquidity:"Liquidity Map",fibo:"Fibo Zone",mtf:"Trend MTF",daily:"Daily Trading Recap",compliance:"Risk Summary"};setShareTitle(titleMap[kind]||"Share Center");setShareText(await makeText(kind,m||undefined,l||undefined));}
  }catch(e){setMarketError(e instanceof Error?e.message:"Gagal menyiapkan share card.");}
 };
 const monthNet=monthRows.reduce((s,[,v])=>s+v.pnl,0);
 const drawCanvas=()=>{
  const canvas=canvasRef.current,ctx=canvas?.getContext("2d");if(!canvas||!ctx)return;
  const w=1080,h=1350;canvas.width=w;canvas.height=h;
  const parts=month.split("-"),year=Number(parts[0]),m=Number(parts[1]);
  const offset=(new Date(Date.UTC(year,m-1,1)).getUTCDay()+6)%7,days=new Date(Date.UTC(year,m,0)).getUTCDate();
  ctx.fillStyle="#0c1118";ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(540,300,30,540,300,650);glow.addColorStop(0,"rgba(214,181,109,.14)");glow.addColorStop(1,"rgba(214,181,109,0)");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle="rgba(214,181,109,.7)";ctx.lineWidth=3;ctx.strokeRect(28,28,w-56,h-56);
  ctx.fillStyle="#d6b56d";ctx.font="600 26px Arial";ctx.fillText("GOLDEN BREAK CAPITAL",76,105);
  ctx.fillStyle="#f2efe8";ctx.font="600 58px Georgia";ctx.fillText("MONTHLY PNL RECAP",76,190);
  ctx.fillStyle="#929ba2";ctx.font="24px Arial";ctx.fillText(new Date(Date.UTC(year,m-1,1)).toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"})+" · "+String(selected?.accountLabel||selected?.name||"ADMIN MT5 SOURCE"),76,236);
  ctx.fillStyle="#17212c";ctx.fillRect(76,280,928,190);ctx.strokeStyle="rgba(214,181,109,.25)";ctx.strokeRect(76,280,928,190);
  ctx.fillStyle="#929ba2";ctx.font="18px Arial";ctx.fillText(hideNominal?"MONTH P/L / CURRENT BALANCE":"MONTH NET P/L",112,330);
  ctx.fillStyle=monthNet>=0?"#66c99a":"#ec7b80";ctx.font="600 54px Arial";
  const display=hideNominal?(num(account?.balance)>0?(monthNet/num(account?.balance)*100).toFixed(2)+"%":"—"):money(monthNet,account?.currency);
  ctx.fillText(display,112,400);
  ctx.fillStyle="#d6b56d";ctx.font="20px Arial";ctx.fillText("CLOSED TRADES  "+monthRows.reduce((s,[,v])=>s+v.trades,0)+"     RECORDED DAYS  "+monthRows.length,112,440);
  const left=76,top=545,cellW=132,cellH=116,map=new Map(monthRows);
  ["MON","TUE","WED","THU","FRI","SAT","SUN"].forEach((label,index)=>{ctx.fillStyle="#929ba2";ctx.font="600 17px Arial";ctx.fillText(label,left+index*cellW+8,top-24);});
  for(let d=1;d<=days;d++){const index=offset+d-1,col=index%7,row=Math.floor(index/7),x=left+col*cellW,y=top+row*cellH,key=parts[0]+"-"+parts[1]+"-"+String(d).padStart(2,"0"),entry=map.get(key);
   ctx.fillStyle=entry?(entry.pnl>=0?"rgba(102,201,154,.11)":"rgba(236,123,128,.11)"):"#141c26";ctx.fillRect(x+3,y+3,cellW-6,cellH-6);ctx.strokeStyle="rgba(215,205,179,.13)";ctx.strokeRect(x+3,y+3,cellW-6,cellH-6);
   ctx.fillStyle="#d8ddd9";ctx.font="600 20px Arial";ctx.fillText(String(d),x+13,y+30);
   if(entry){ctx.fillStyle=entry.pnl>=0?"#66c99a":"#ec7b80";ctx.font="600 16px Arial";const value=hideNominal?(num(account?.balance)>0?(entry.pnl/num(account?.balance)*100).toFixed(1)+"%":"—"):money(entry.pnl,account?.currency);ctx.fillText(value.slice(0,14),x+12,y+62);ctx.fillStyle="#929ba2";ctx.font="14px Arial";ctx.fillText(entry.trades+" trades",x+12,y+88);}
  }
  ctx.fillStyle="#929ba2";ctx.font="17px Arial";ctx.fillText("Source: MT5 closed trade history + dailyPnl · WIB",76,1274);
  ctx.fillStyle="#d6b56d";ctx.font="600 15px Arial";ctx.fillText("TRADING INVOLVES RISK · NOT FINANCIAL ADVICE",76,1310);
 };
 useEffect(()=>{drawCanvas();},[month,monthRows,monthNet,hideNominal,account,selected]);
 const downloadPng=()=>{const canvas=canvasRef.current;if(!canvas)return;const link=document.createElement("a");link.download="golden-break-pnl-"+month+".png";link.href=canvas.toDataURL("image/png");link.click();};
 const sharePng=async()=>{const canvas=canvasRef.current;if(!canvas)return;canvas.toBlob(async blob=>{if(!blob)return;const file=new File([blob],"golden-break-pnl-"+month+".png",{type:"image/png"});if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:"Golden Break PnL Recap"});}catch(e){if(!(e instanceof Error&&e.name==="AbortError"))setError("Gagal membagikan PNG.");}}else downloadPng();},"image/png");};
 const copyText=async()=>{try{await navigator.clipboard.writeText(shareText);}catch{setError("Clipboard tidak tersedia pada browser ini.");}};
 const nativeShare=async()=>{try{if(navigator.share)await navigator.share({title:shareTitle,text:shareText});else await navigator.clipboard.writeText(shareText);}catch(e){if(!(e instanceof Error&&e.name==="AbortError"))setError("Fitur share tidak tersedia.");}};
 const age=selected&&millis(selected.receivedAt)?Math.max(0,(now-millis(selected.receivedAt))/1000):Infinity,status=!selected||!Number.isFinite(age)?"offline":age<=20?"live":age<=60?"stale":"offline";
 if(authLoading||accountsLoading||dataLoading&&accounts.length===0)return <div className={styles.loading}><span className={styles.loader}/>Menghubungkan Share Center ke sumber MT5 admin…</div>;
 return <section className={styles.workspace+" gb-share-center-workspace"}>
  <header className={styles.header}><div><div className={styles.eyebrow}>SHARE INTELLIGENCE <span/> MEMBER REPORT STUDIO</div><h1>Share Center</h1><p>Ringkasan MTF/Fibo, market levels, hasil harian, dan PNG kalender P/L berdasarkan data aktual.</p></div><div className={styles.headerActions}><span className={styles.status+" "+styles[status]}><i/>{status.toUpperCase()}</span><button type="button" onClick={()=>setReload(v=>v+1)}>Refresh</button></div></header>
  <div className={styles.accountBar}><div><small>ADMIN MT5 SOURCE</small><strong>{selected?.accountLabel||selected?.name||accountId||"Akun belum tersedia"}</strong><span>{accountId||"—"}</span></div><label><input type="checkbox" checked={hideNominal} onChange={e=>setHideNominal(e.target.checked)}/> Sembunyikan nominal (tampilkan %)</label></div>
  {error?<div className={styles.error}>{error}</div>:null}
  <div className={styles.sectionHead}><div><h2>Quick share cards</h2><p>Pilih ringkasan untuk disiapkan sebagai teks WhatsApp/clipboard.</p></div></div>
  <div className={styles.shareGrid}>
   {[["levels","Key Levels","PDH/PDL, Daily/Weekly Open, VWAP & volume POC"],["liquidity","Liquidity Map","Estimated volume clusters, funding and taker ratio"],["fibo","Fibo Zone","OTE, SL and TP from the EA snapshot"],["mtf","Trend MTF","Arah timeframe dari snapshot EA"],["daily","Daily Recap","Hasil closed trade WIB hari ini"],["compliance","Risk Summary","Daily/overall loss, SL and open risk"]].map(([key,title,desc])=><button key={key} type="button" onClick={()=>void createShare(key)}><small>{String(desc)}</small><b>{String(title)}</b></button>)}
   <button type="button" className={styles.packageButton} onClick={()=>void createShare("all")}><small>Key Levels + Liquidity + Fibo + MTF</small><b>Complete Intelligence Pack</b></button>
  </div>
  <section className={styles.editor}><div className={styles.panelHead}><div><h2>{shareTitle}</h2><p>Teks dapat diedit sebelum disalin atau dibagikan.</p></div><span className={styles.count}>{shareText.length} karakter</span></div><textarea value={shareText} onChange={e=>setShareText(e.target.value)} rows={12}/><div className={styles.actions}><button type="button" onClick={()=>void copyText()}>Copy text</button><button type="button" onClick={()=>void nativeShare()}>Share / WhatsApp</button></div>{marketError?<p className={styles.info}>{marketError}</p>:null}{marketLoading?<p className={styles.info}>Mengambil market data publik Binance…</p>:null}</section>
  <section className={styles.pngPanel}><div className={styles.panelHead}><div><h2>PNG PnL Calendar Recap</h2><p>Kalender bulanan dari histori closed trade dan agregat dailyPnl.</p></div><span className={styles.count}>1080 × 1350</span></div><div className={styles.pngToolbar}><label>Month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><div><b>{money(monthNet,account?.currency)}</b><small>{monthStats.trades} trades · {monthStats.days} recorded days</small></div></div><div className={styles.canvasWrap}><canvas ref={canvasRef} width={1080} height={1350}/></div><div className={styles.actions}><button type="button" onClick={downloadPng}>Download PNG</button><button type="button" onClick={()=>void sharePng()}>Share PNG</button></div><p className={styles.note}>PNG memakai record dailyPnl untuk tanggal yang tercakup dan closed trade untuk tanggal yang belum tercakup. Data histori dibatasi oleh API 5.000 transaksi terbaru. Mode persentase membandingkan P/L dengan balance snapshot saat ini, bukan return time-weighted.</p></section>
  <footer className={styles.footer}>DATA SOURCE <b>ADMIN MT5 → HISTORY / DAILY PNL · BINANCE PUBLIC FUTURES DATA</b></footer>
 </section>;
}
