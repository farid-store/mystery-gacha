"use client";
import { useEffect,useMemo,useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./CommandIntelligenceWorkspace.module.css";

type Row=Record<string,any>&{id:string};
type Account=Row&{accountLabel?:string;name?:string;currency?:string;receivedAt?:unknown;updatedAt?:unknown;positions?:Row[];mtf?:Row[];sig?:Row[]};
type Payload={account:Account|null;history:Row[];commands:Row[];signals:Row[];dailyPnl:Row[];meta?:{historyScanned?:number;historyLimit?:number}};
const num=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"&&v.trim()&&Number.isFinite(Number(v))?Number(v):0;
function millis(v:unknown):number{
 if(v&&typeof v==="object"){const x=v as {toMillis?:()=>number;seconds?:number;_seconds?:number};if(typeof x.toMillis==="function")return x.toMillis();if(typeof x.seconds==="number")return x.seconds*1000;if(typeof x._seconds==="number")return x._seconds*1000;}
 if(v instanceof Date)return v.getTime();
 if(typeof v==="number")return v>0&&v<1e11?v*1000:v;
 if(typeof v==="string"){const t=Date.parse(v);return Number.isFinite(t)?t:0;}
 return 0;
}
function day(v:unknown){const t=millis(v);return t?new Date(t+7*3600000).toISOString().slice(0,10):"";}
function money(v:unknown,c?:string){const cur=String(c||"USD").toUpperCase();try{return new Intl.NumberFormat("id-ID",{style:"currency",currency:/^[A-Z]{3}$/.test(cur)?cur:"USD",maximumFractionDigits:2}).format(num(v));}catch{return num(v).toFixed(2);}}
function best(accounts:Account[],now:number){return [...accounts].sort((a,b)=>{const at=millis(a.receivedAt),bt=millis(b.receivedAt),aa=at?Math.max(0,now-at):Infinity,ba=bt?Math.max(0,now-bt):Infinity,al=aa<=20000,bl=ba<=20000;if(al!==bl)return al?-1:1;const as=aa>20000&&aa<=60000,bs=ba>20000&&ba<=60000;if(as!==bs)return as?-1:1;return bt-at||millis(b.updatedAt)-millis(a.updatedAt);})[0]||null;}
function statusFor(account:Account|null,now:number){if(!account)return "offline";const t=millis(account.receivedAt);if(!t)return "offline";const age=Math.max(0,(now-t)/1000);return age<=20?"live":age<=60?"stale":"offline";}

export default function CommandIntelligenceWorkspace(){
 const {user,loading:authLoading}=useAuth();
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [data,setData]=useState<Payload>({account:null,history:[],commands:[],signals:[],dailyPnl:[]});
 const [loading,setLoading]=useState(true),[accountsLoading,setAccountsLoading]=useState(true),[error,setError]=useState("");
 const [now,setNow]=useState(Date.now()),[reload,setReload]=useState(0);
 useEffect(()=>{const t=window.setInterval(()=>setNow(Date.now()),5000);return()=>window.clearInterval(t);},[]);
 useEffect(()=>{
  if(authLoading)return;
  if(!user){setAccounts([]);setAccountsLoading(false);setLoading(false);setError("Sesi anggota belum aktif.");return;}
  let stop=false,timer:ReturnType<typeof setTimeout>|undefined,busy=false;
  setAccountsLoading(true);
  const load=async()=>{if(stop||busy)return;busy=true;try{const r=await fetch("/api/mt5/accounts?tool=command-intelligence",{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw new Error("Daftar akun MT5 gagal dimuat ("+r.status+").");const p=await r.json();if(!stop){setAccounts(Array.isArray(p.accounts)?p.accounts:[]);setError("");}}catch(e){if(!stop)setError(e instanceof Error?e.message:"Gagal memuat akun MT5.");}finally{busy=false;if(!stop)setAccountsLoading(false);}};
  const tick=async()=>{if(document.visibilityState==="visible")await load();if(!stop)timer=setTimeout(tick,30000);};
  void load().then(()=>{if(!stop)timer=setTimeout(tick,30000);});
  const vis=()=>{if(document.visibilityState==="visible")void load();};document.addEventListener("visibilitychange",vis);
  return()=>{stop=true;if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",vis);};
 },[user,authLoading,reload]);

 const selected=useMemo(()=>best(accounts,now),[accounts,now]);
 const selectedId=selected?.id||"";
 useEffect(()=>{
  if(!selectedId){setData({account:null,history:[],commands:[],signals:[],dailyPnl:[]});setLoading(!accountsLoading);return;}
  let stop=false,timer:ReturnType<typeof setTimeout>|undefined,busy=false;
  setLoading(true);
  const load=async()=>{if(stop||busy)return;busy=true;try{const r=await fetch("/api/mt5/accounts/"+encodeURIComponent(selectedId)+"?part=command-intelligence",{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw new Error("Diagnostik MT5 gagal dimuat ("+r.status+").");const p=await r.json();if(!stop){setData({account:p.account||null,history:Array.isArray(p.history)?p.history:[],commands:Array.isArray(p.commands)?p.commands:[],signals:Array.isArray(p.signals)?p.signals:[],dailyPnl:Array.isArray(p.dailyPnl)?p.dailyPnl:[],meta:p.meta});setError("");}}catch(e){if(!stop)setError(e instanceof Error?e.message:"Gagal memuat diagnostik.");}finally{busy=false;if(!stop)setLoading(false);}};
  void load();
  const tick=async()=>{if(document.visibilityState==="visible")await load();if(!stop)timer=setTimeout(tick,30000);};
  timer=setTimeout(tick,30000);
  const vis=()=>{if(document.visibilityState==="visible")void load();};document.addEventListener("visibilitychange",vis);
  return()=>{stop=true;if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",vis);};
 },[selectedId,accountsLoading,reload]);

 const account=data.account||selected;
 const positions=Array.isArray(account?.positions)?account.positions:[];
 const mtf=Array.isArray(account?.mtf)?account.mtf:[];
 const status=statusFor(selected,now);
 const coverage=useMemo(()=>{
  const dates=[...new Set(data.history.map(item=>day(item.closeTime)).filter(Boolean))].sort();
  const net=data.history.reduce((sum,item)=>sum+num(item.netProfit),0);
  const start=num(account?.startingBalance??account?.initialBalance);
  const reconstructed=num(account?.balance)-net;
  const gap=start>0?reconstructed-start:null;
  const tolerance=Math.max(5,start*.01);
  return {days:dates.length,first:dates[0]||"—",last:dates[dates.length-1]||"—",trades:data.history.length,net,start,reconstructed,gap,tolerance,ok:gap!==null&&Math.abs(gap)<=tolerance};
 },[data.history,account]);
 const survival=useMemo(()=>{
  const dailyLimit=num(account?.dailyLossLimitPct),overallLimit=num(account?.overallLossLimitPct);
  const dailyUsed=num(account?.dailyLossPct),overallUsed=num(account?.overallLossPct);
  const reportedRisk=positions.reduce((sum,item)=>sum+Math.max(0,num(item.riskMoney??item.riskAmount)),0);
  const floating=positions.reduce((sum,item)=>sum+num(item.profit??item.netProfit),0);
  return {dailyLimit,overallLimit,dailyUsed,overallUsed,dailyRoom:account?.dailyRoomMoney,overallRoom:account?.overallRoomMoney,reportedRisk,floating};
 },[account,positions]);
 const queue=useMemo(()=>{
  const commands=data.commands.slice().sort((a,b)=>millis(b.createdAt)-millis(a.createdAt));
  return {commands,pending:commands.filter(item=>item.status==="pending").length,sent:commands.filter(item=>item.status==="sent").length,done:commands.filter(item=>item.status==="done").length,errors:commands.filter(item=>item.status==="error"||item.status==="expired").length};
 },[data.commands]);
 const signals=useMemo(()=>{
  const bull=mtf.filter(item=>item.valid!==false&&num(item.dir)>0).length;
  const bear=mtf.filter(item=>item.valid!==false&&num(item.dir)<0).length;
  const neutral=mtf.filter(item=>item.valid!==false&&num(item.dir)===0).length;
  const active=Array.isArray(account?.sig)?account.sig.filter(item=>item.valid).length:0;
  return {bull,bear,neutral,active};
 },[mtf,account]);

 if(authLoading||accountsLoading||loading&&accounts.length===0)return <div className={styles.loading}><span className={styles.loader}/>Memeriksa integritas data admin MT5…</div>;
 return(
  <section className={styles.workspace+" gb-command-intelligence-workspace"}>
   <header className={styles.header}>
    <div><div className={styles.eyebrow}>COMMAND INTELLIGENCE <span/> DATA INTEGRITY & SURVIVAL</div><h1>Command Intelligence</h1><p>Diagnostik snapshot, konsistensi histori, drawdown, konfluensi timeframe, dan antrean command.</p></div>
    <div className={styles.headerActions}><span className={styles.status+" "+styles[status]}><i/>{status.toUpperCase()}</span><button type="button" onClick={()=>setReload(value=>value+1)}>Refresh</button></div>
   </header>
   <div className={styles.accountBar}><div><small>ADMIN MT5 SOURCE</small><strong>{account?.accountLabel||account?.name||selectedId||"Akun belum tersedia"}</strong><span>{selectedId||"—"} · {account?.server||"server belum tersedia"}</span></div><div className={styles.snapshot}>LAST SNAPSHOT <b>{selected?.receivedAt?new Date(millis(selected.receivedAt)).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"}):"Tidak tersedia"}</b></div></div>
   {error?<div className={styles.error}>{error}</div>:null}
   {data.meta?.historyScanned!=null&&data.meta.historyLimit!=null&&data.meta.historyScanned>=data.meta.historyLimit?<div className={styles.info}>Audit command memakai {data.meta.historyScanned} transaksi terakhir sesuai batas pembacaan API. Hasil cakupan histori dapat parsial.</div>:null}
   <div className={styles.metrics}>
    <article><small>HISTORY COVERAGE</small><strong>{coverage.trades.toLocaleString("id-ID")}</strong><span>{coverage.days} hari · {coverage.first} → {coverage.last}</span></article>
    <article><small>START BALANCE CHECK</small><strong className={coverage.ok?styles.good:styles.warn}>{coverage.gap===null?"N/A":coverage.ok?"MATCH":"REVIEW"}</strong><span>{coverage.gap===null?"Modal awal belum tersedia":"Gap "+money(coverage.gap,account?.currency)+" · toleransi "+money(coverage.tolerance,account?.currency)}</span></article>
    <article><small>OPEN EXPOSURE</small><strong>{positions.length} posisi</strong><span>Risk reported {money(survival.reportedRisk,account?.currency)}</span></article>
    <article><small>COMMAND QUEUE</small><strong>{queue.pending+queue.sent}</strong><span>{queue.done} done · {queue.errors} error / expired</span></article>
   </div>
   <div className={styles.grid}>
    <section className={styles.panel}>
     <div className={styles.panelHead}><h2>Data integrity</h2><span className={styles.count}>SERVER SOURCE</span></div>
     <div className={styles.rows}>
      <div><span>EA / Firestore status</span><b className={status==="live"?styles.good:styles.warn}>{status.toUpperCase()}</b></div>
      <div><span>Histori closed trade</span><b>{coverage.trades.toLocaleString("id-ID")}</b></div>
      <div><span>Reconstructed starting balance</span><b>{money(coverage.reconstructed,account?.currency)}</b></div>
      <div><span>Declared starting balance</span><b>{money(coverage.start,account?.currency)}</b></div>
      <div><span>Reconciliation result</span><b className={coverage.ok?styles.good:styles.warn}>{coverage.gap===null?"Not verifiable":coverage.ok?"Within tolerance":"Check deposits / withdrawals"}</b></div>
     </div>
     <p>Selisih dapat dipengaruhi deposit, withdrawal, credit, dan histori yang tidak lengkap. Ini adalah pemeriksaan indikatif, bukan bukti mutlak kesalahan EA.</p>
    </section>
    <section className={styles.panel}>
     <div className={styles.panelHead}><h2>Survival metrics</h2><span className={styles.count}>EA VALUES</span></div>
     {[{label:"Daily drawdown",value:survival.dailyUsed,limit:survival.dailyLimit,room:survival.dailyRoom},{label:"Overall drawdown",value:survival.overallUsed,limit:survival.overallLimit,room:survival.overallRoom}].map(item=>{
      const usage=item.limit>0?item.value/item.limit*100:0;
      return <div className={styles.riskRow} key={item.label}><div><b>{item.label}</b><span>{item.value.toFixed(2)}% / {item.limit.toFixed(2)}% · room {item.room==null?"—":money(item.room,account?.currency)}</span></div><div className={styles.meter}><i style={{width:Math.max(0,Math.min(100,usage))+"%"}}/></div></div>;
     })}
     <div className={styles.riskMeta}><span>Balance <b>{money(account?.balance,account?.currency)}</b></span><span>Equity <b>{money(account?.equity,account?.currency)}</b></span><span>Floating <b>{money(survival.floating,account?.currency)}</b></span></div>
    </section>
    <section className={styles.panel}>
     <div className={styles.panelHead}><h2>Multi-timeframe confluence</h2><span className={styles.count}>{signals.active} active signal slots</span></div>
     <div className={styles.signalSummary}><div><small>BULLISH</small><b className={styles.good}>{signals.bull}</b></div><div><small>BEARISH</small><b className={styles.bad}>{signals.bear}</b></div><div><small>NEUTRAL</small><b>{signals.neutral}</b></div></div>
     <div className={styles.mtfList}>{mtf.map(item=><div key={String(item.tf)}><b>{String(item.tf||"—")}</b><span className={num(item.dir)>0?styles.good:num(item.dir)<0?styles.bad:styles.neutral}>{num(item.dir)>0?"BULLISH":num(item.dir)<0?"BEARISH":"NEUTRAL"}</span><small>{item.buy?.valid?"BUY setup":item.sell?.valid?"SELL setup":"No setup"}</small></div>)}{!mtf.length?<p>Field MTF belum tersedia pada snapshot akun.</p>:null}</div>
    </section>
    <section className={styles.panel}>
     <div className={styles.panelHead}><h2>Command state</h2><span className={styles.count}>{queue.commands.length} latest records</span></div>
     <div className={styles.commandStats}><div><small>PENDING</small><b>{queue.pending}</b></div><div><small>SENT</small><b>{queue.sent}</b></div><div><small>DONE</small><b className={styles.good}>{queue.done}</b></div><div><small>ERROR / EXPIRED</small><b className={styles.bad}>{queue.errors}</b></div></div>
     <div className={styles.commandList}>{queue.commands.slice(0,8).map(item=><div key={item.id}><span>{String(item.action||"—")}</span><b className={item.status==="done"?styles.good:item.status==="error"?styles.bad:styles.warn}>{String(item.status||"unknown").toUpperCase()}</b><small>{item.createdAt?new Date(millis(item.createdAt)).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"}):"—"}</small></div>)}{!queue.commands.length?<p>Belum ada catatan command.</p>:null}</div>
     <p>Status SENT berarti command masuk antrean, bukan bukti order sudah dieksekusi terminal.</p>
    </section>
   </div>
   <footer className={styles.footer}>DIAGNOSTIC ONLY · ADMIN MT5 SNAPSHOT / HISTORY / SIGNALS / COMMANDS</footer>
  </section>
 );
}
