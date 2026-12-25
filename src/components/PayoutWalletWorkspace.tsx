"use client";

import { useDialogs } from "@/components/Dialogs";import {FormEvent,useEffect,useMemo,useState} from "react";
import {useAuth} from "@/lib/auth/AuthProvider";
import {app} from "@/lib/firebase/client";
import {doc,getFirestore,onSnapshot} from "firebase/firestore";
import styles from "./PayoutWalletWorkspace.module.css";

type Wallet={id:string;label:string;network:"btc"|"usdt-trc20"|"usdt-erc20"|"usdt-bep20";address:string;apiKey?:string|null};
type Tx={network:string;label:string;amount:number;symbol:"BTC"|"USDT";time:number;txid:string;url:string};
type Result={wallet:Wallet;balance:number;symbol:"BTC"|"USDT";txs:Tx[];error?:string;limitedHistory?:boolean};
const TRON_CONTRACT="TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const ETH_CONTRACT="0xdAC17F958D2ee523a2206206994597C13D831ec";
const BNB_CONTRACT="0x55d398326f99059fF775485246999027B3197955";
const ETHERSCAN_BASE="https://api.etherscan.io/v2/api";
const BSC_RPC=["https://bsc-dataseed.binance.org/","https://rpc.ankr.com/bsc"];
const TRANSFER_TOPIC="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const n=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"&&v.trim()&&Number.isFinite(Number(v))?Number(v):0;
function money(v:number){return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(v);}
function amount(v:number,symbol:string){return v.toLocaleString("en-US",{maximumFractionDigits:symbol==="BTC"?8:4})+" "+symbol;}
function date(v:number){return v?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(v*1000)+" WIB":"—";}
function maskAddress(value:string){if(value.length<18)return value;return value.slice(0,8)+"…"+value.slice(-7);}
async function json(url:string){const response=await fetch(url,{cache:"no-store"});if(!response.ok)throw new Error("HTTP "+response.status);return response.json();}
async function rpc(url:string,method:string,params:any[]){const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});const body=await response.json();if(!response.ok||body.error)throw new Error(body.error?.message||("RPC HTTP "+response.status));return body.result;}
async function rpcFallback(method:string,params:any[]){let last:unknown;for(const url of BSC_RPC){try{return await rpc(url,method,params);}catch(error){last=error;}}throw last instanceof Error?last:new Error("BSC RPC unavailable");}
function hexNumber(value:string){if(!value||value==="0x")return 0;return Number(BigInt(value));}
function padAddress(value:string){return value.toLowerCase().replace("0x","").padStart(64,"0");}

async function fetchWallet(wallet:Wallet):Promise<Omit<Result,"wallet">>{
 if(wallet.network==="btc"){
  const data=await json("https://blockstream.info/api/address/"+encodeURIComponent(wallet.address));
  const stats=data.chain_stats||{},mempool=data.mempool_stats||{};
  const sats=n(stats.funded_txo_sum)-n(stats.spent_txo_sum)+n(mempool.funded_txo_sum)-n(mempool.spent_txo_sum);
  const txRaw=await json("https://blockstream.info/api/address/"+encodeURIComponent(wallet.address)+"/txs").catch(()=>[]);
  const txs:Tx[]=(Array.isArray(txRaw)?txRaw:[]).slice(0,25).filter((tx:any)=>Array.isArray(tx.vout)&&tx.vout.some((out:any)=>out.scriptpubkey_address===wallet.address)).map((tx:any)=>{
   const value=tx.vout.filter((out:any)=>out.scriptpubkey_address===wallet.address).reduce((sum:number,out:any)=>sum+n(out.value),0)/1e8;
   return {network:"btc",label:wallet.label,amount:value,symbol:"BTC",time:n(tx.status?.block_time)||Math.floor(Date.now()/1000),txid:String(tx.txid),url:"https://blockstream.info/tx/"+String(tx.txid)};
  });
  return {balance:sats/1e8,symbol:"BTC",txs};
 }
 if(wallet.network==="usdt-trc20"){
  const data=await json("https://api.trongrid.io/v1/accounts/"+encodeURIComponent(wallet.address));
  let balance=0;const account=data.data?.[0];
  if(account&&Array.isArray(account.trc20))account.trc20.forEach((token:any)=>{if(token[TRON_CONTRACT])balance=Number(token[TRON_CONTRACT])/1e6;});
  const txData=await json("https://api.trongrid.io/v1/accounts/"+encodeURIComponent(wallet.address)+"/transactions/trc20?contract_address="+TRON_CONTRACT+"&limit=25&only_confirmed=true").catch(()=>({data:[]}));
  const txs:Tx[]=(txData.data||[]).filter((item:any)=>item.to===wallet.address).map((item:any)=>({network:"usdt-trc20",label:wallet.label,amount:Number(item.value)/1e6,symbol:"USDT",time:Math.floor(n(item.block_timestamp)/1000),txid:String(item.transaction_id),url:"https://tronscan.org/#/transaction/"+String(item.transaction_id)}));
  return {balance,symbol:"USDT",txs};
 }
 if(wallet.network==="usdt-erc20"){
  if(!wallet.apiKey)throw new Error("API key Etherscan diperlukan untuk ERC20.");
  const base=ETHERSCAN_BASE+"?chainid=1&apikey="+encodeURIComponent(wallet.apiKey);
  const query="&module=account&contractaddress="+ETH_CONTRACT+"&address="+encodeURIComponent(wallet.address);
  const balanceData=await json(base+"&action=tokenbalance"+query+"&tag=latest");
  if(!/^\d+$/.test(String(balanceData.result)))throw new Error(String(balanceData.result||balanceData.message||"Respons Etherscan tidak valid."));
  const balance=Number(balanceData.result)/1e6;
  const txData=await json(base+"&action=tokentx"+query+"&sort=desc&page=1&offset=25");
  const txs:Tx[]=(Array.isArray(txData.result)?txData.result:[]).filter((item:any)=>String(item.to).toLowerCase()===wallet.address.toLowerCase()).map((item:any)=>({network:"usdt-erc20",label:wallet.label,amount:Number(item.value)/1e6,symbol:"USDT",time:n(item.timeStamp),txid:String(item.hash),url:"https://etherscan.io/tx/"+String(item.hash)}));
  return {balance,symbol:"USDT",txs};
 }
 if(wallet.network==="usdt-bep20"){
  const data="0x70a08231"+padAddress(wallet.address);
  const balanceHex=await rpcFallback("eth_call",[{to:BNB_CONTRACT,data},"latest"]);
  const balance=hexNumber(balanceHex)/1e18;
  let txs:Tx[]=[];
  try{
   const latest=parseInt(await rpcFallback("eth_blockNumber",[]),16),fromBlock="0x"+Math.max(0,latest-5000).toString(16);
   const logs=await rpcFallback("eth_getLogs",[{fromBlock,toBlock:"latest",address:BNB_CONTRACT,topics:[TRANSFER_TOPIC,null,"0x"+padAddress(wallet.address)]}]);
   for(const log of (Array.isArray(logs)?logs:[]).slice(-25).reverse()){
    const value=hexNumber(log.data)/1e18;let time=Math.floor(Date.now()/1000);
    try{const block=await rpcFallback("eth_getBlockByNumber",[log.blockNumber,false]);time=parseInt(block.timestamp,16);}catch{}
    txs.push({network:"usdt-bep20",label:wallet.label,amount:value,symbol:"USDT",time,txid:String(log.transactionHash),url:"https://bscscan.com/tx/"+String(log.transactionHash)});
   }
  }catch(error){console.warn("BEP20 history best-effort failed:",error);}
  return {balance,symbol:"USDT",txs,limitedHistory:true};
 }
 throw new Error("Network wallet tidak dikenal.");
}

export default function PayoutWalletWorkspace(){
  const dialogs = useDialogs();
 const {user,loading:authLoading}=useAuth();
 const [wallets,setWallets]=useState<Wallet[]>([]),[results,setResults]=useState<Result[]>([]),[configLoading,setConfigLoading]=useState(true),[loading,setLoading]=useState(false);
 const [configError,setConfigError]=useState(""),[refreshError,setRefreshError]=useState(""),[notice,setNotice]=useState("");
 const [btcPrice,setBtcPrice]=useState(0),[lastUpdate,setLastUpdate]=useState(0),[reload,setReload]=useState(0);
 const [admin,setAdmin]=useState(false),[showAdmin,setShowAdmin]=useState(false),[saving,setSaving]=useState(false);
 const [label,setLabel]=useState(""),[network,setNetwork]=useState<Wallet["network"]>("usdt-trc20"),[address,setAddress]=useState(""),[apiKey,setApiKey]=useState("");
 const [pin,setPin]=useState("");
 const [transactions,setTransactions]=useState<Tx[]>([]);
 const [showPin,setShowPin]=useState(false),[pendingSave,setPendingSave]=useState<Wallet[]|null>(null);
 useEffect(()=>{setAdmin(new URLSearchParams(window.location.search).get("admin")==="1");setPin(window.sessionStorage.getItem("faridfx_pin")||"");},[]);
 useEffect(()=>{
  if(authLoading)return;
  if(!user){setConfigLoading(false);setConfigError("Sesi anggota belum aktif.");return;}
  const db=getFirestore(app);const reference=doc(db,"payoutWallets","config");
  const unsubscribe=onSnapshot(reference,snapshot=>{
   const raw=snapshot.exists()?snapshot.data().wallets:[];
   setWallets(Array.isArray(raw)?raw as Wallet[]:[]);setConfigError("");setConfigLoading(false);
  },error=>{setConfigError(error.code==="permission-denied"?"Firestore belum mengizinkan read payoutWallets/config. Periksa rules yang sudah digunakan wallet lama.":"Gagal membaca konfigurasi wallet: "+error.message);setConfigLoading(false);});
  return()=>unsubscribe();
 },[user,authLoading,reload]);

 const refresh=async()=>{
  if(!wallets.length){setResults([]);setTransactions([]);setLastUpdate(Date.now());setRefreshError("");return;}
  setLoading(true);setRefreshError("");
  try{
   const priceData=await json("https://api.coinbase.com/v2/prices/BTC-USD/spot").catch(()=>null);
   const nextBtc=Number(priceData?.data?.amount);if(Number.isFinite(nextBtc)&&nextBtc>0)setBtcPrice(nextBtc);
   const next=await Promise.all(wallets.map(async wallet=>{
    try{return {wallet,...await fetchWallet(wallet)} as Result;}
    catch(error){return {wallet,balance:0,symbol:wallet.network==="btc"?"BTC":"USDT",txs:[],error:error instanceof Error?error.message:"Data wallet tidak dapat dimuat."} as Result;}
   }));
   setResults(next);
   const tx=next.flatMap(item=>item.txs).sort((a,b)=>b.time-a.time);
   setTransactions(tx);setLastUpdate(Date.now());
  }catch(error){setRefreshError(error instanceof Error?error.message:"Gagal memperbarui wallet.");}
  finally{setLoading(false);}
 };
 useEffect(()=>{if(configLoading)return;void refresh();},[configLoading,wallets]);
 useEffect(()=>{if(configLoading)return;const t=window.setInterval(()=>{if(document.visibilityState==="visible")void refresh();},60000);const vis=()=>{if(document.visibilityState==="visible")void refresh();};document.addEventListener("visibilitychange",vis);return()=>{window.clearInterval(t);document.removeEventListener("visibilitychange",vis);};},[configLoading,wallets]);
 const totalUsd=results.reduce((sum,item)=>sum+item.balance*(item.symbol==="BTC"?btcPrice:1),0);
 const totalReceived=transactions.reduce((sum,item)=>sum+item.amount*(item.symbol==="BTC"?btcPrice:1),0);
 const cumulative=useMemo(()=>{const ordered=[...transactions].sort((a,b)=>a.time-b.time);let total=0;return ordered.map(item=>{total+=item.amount*(item.symbol==="BTC"?btcPrice:1);return total;});},[transactions,btcPrice]);
 const chartPoints=useMemo(()=>{if(cumulative.length<2)return "";const min=Math.min(...cumulative),max=Math.max(...cumulative),span=max-min||1;return cumulative.map((value,index)=>{const x=20+index/(cumulative.length-1)*560,y=170-(value-min)/span*130;return x.toFixed(1)+","+y.toFixed(1);}).join(" ");},[cumulative]);
 const apiBase=()=>((new URLSearchParams(window.location.search).get("api")||"https://funded-journey-nu.vercel.app").replace(/\/+$/,""));
 const saveWallets=async(next:Wallet[])=>{
  if(saving)return;let enteredPin=pin.trim()||(await dialogs.prompt("Masukkan PIN kontrol dashboard:",{title:"Verifikasi kontrol dashboard",inputType:"password",placeholder:"PIN dashboard",required:true}))||"";if(!enteredPin.trim())return;
  setPin(enteredPin.trim());window.sessionStorage.setItem("faridfx_pin",enteredPin.trim());setSaving(true);setNotice("");
  try{
   const response=await fetch(apiBase()+"/api/commands",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"save_wallets",wallets:next,pin:enteredPin.trim()})});
   const payload=await response.json().catch(()=>({}));
   if(response.status===401){window.sessionStorage.removeItem("faridfx_pin");setPin("");throw new Error("PIN salah.");}
   if(!response.ok||payload.ok===false)throw new Error(String(payload.error||("HTTP "+response.status)));
   setNotice("Konfigurasi wallet dikirim dan tersimpan melalui jalur admin yang lama.");
   setShowPin(false);setPendingSave(null);
  }catch(error){setNotice("Gagal menyimpan: "+(error instanceof Error?error.message:"Service command tidak dapat dihubungi."));}
  finally{setSaving(false);}
 };
 const addWallet=(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();
  const cleanLabel=label.trim(),cleanAddress=address.trim();
  if(!cleanLabel||!cleanAddress){setNotice("Label dan address wajib diisi.");return;}
  if(network==="btc"&&!/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{20,80}$/.test(cleanAddress)){setNotice("Format address Bitcoin tidak valid.");return;}
  if(network==="usdt-trc20"&&!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(cleanAddress)){setNotice("Format address TRON tidak valid.");return;}
  if((network==="usdt-erc20"||network==="usdt-bep20")&&!/^0x[a-fA-F0-9]{40}$/.test(cleanAddress)){setNotice("Format address EVM tidak valid.");return;}
  const next=[...wallets,{id:"w_"+Date.now(),label:cleanLabel,network,address:cleanAddress,apiKey:apiKey.trim()||null}];
  setPendingSave(next);setShowPin(true);
 };
 const deleteWallet=async(id:string)=>{if(!(await dialogs.confirm("Hapus wallet ini dari pemantauan konfigurasi?",{title:"Hapus wallet",confirmLabel:"Lanjutkan"})))return;setPendingSave(wallets.filter(item=>item.id!==id));setShowPin(true);};
 const copyAddress=async(value:string)=>{try{await navigator.clipboard.writeText(value);setNotice("Address disalin.");}catch{setNotice("Clipboard tidak tersedia.");}};
 const networkLabel=(value:string)=>value==="btc"?"Bitcoin":value==="usdt-trc20"?"USDT · TRON TRC20":value==="usdt-erc20"?"USDT · Ethereum ERC20":"USDT · BNB Chain BEP20";
 if(authLoading||configLoading)return <div className={styles.loading}><span className={styles.loader}/>Menghubungkan Payout Wallet ke Firestore…</div>;
 return <section className={styles.workspace+" gb-payout-wallet-workspace"}>
  <header className={styles.header}><div><div className={styles.eyebrow}>TREASURE VAULT <span/> ON-CHAIN MONITOR</div><h1>Payout Wallet</h1><p>Saldo dan transaksi masuk dibaca langsung dari explorer/node publik untuk alamat payout terkonfigurasi.</p></div><div className={styles.headerActions}><span className={styles.updated}>{lastUpdate?"Updated "+new Date(lastUpdate).toLocaleTimeString("id-ID"):"Waiting for data"}</span><button type="button" onClick={()=>void refresh()} disabled={loading}>{loading?"Refreshing…":"Refresh"}</button>{admin?<button type="button" onClick={()=>setShowAdmin(v=>!v)}>{showAdmin?"Tutup admin":"Kelola Wallet"}</button>:null}</div></header>
  {configError?<div className={styles.error}>{configError}</div>:null}{refreshError?<div className={styles.error}>{refreshError}</div>:null}{notice?<div className={styles.notice}>{notice}</div>:null}
  <div className={styles.kpis}><article><small>TOTAL WALLET VALUE</small><strong>{money(totalUsd)}</strong><span>Estimasi USD, live public sources</span></article><article><small>TOTAL RECEIVED</small><strong>{money(totalReceived)}</strong><span>Akumulasi transaksi masuk yang tercatat</span></article><article><small>CONNECTED WALLETS</small><strong>{wallets.length}</strong><span>Alamat pada config payout</span></article><article><small>INCOMING TRANSACTIONS</small><strong>{transactions.length}</strong><span>Riwayat yang berhasil terbaca</span></article></div>
  {showAdmin&&admin?<section className={styles.adminPanel}><div className={styles.panelHead}><div><h2>Kelola alamat payout</h2><p>Konfigurasi tetap disimpan di payoutWallets/config lewat action save_wallets yang sudah ada.</p></div></div><form className={styles.form} onSubmit={addWallet}><label>Label<input value={label} onChange={e=>setLabel(e.target.value)} placeholder="USDT Payout Utama" maxLength={80} required/></label><label>Network<select value={network} onChange={e=>setNetwork(e.target.value as Wallet["network"])}><option value="usdt-trc20">USDT — TRON (TRC20)</option><option value="usdt-erc20">USDT — Ethereum (ERC20)</option><option value="usdt-bep20">USDT — BNB Chain (BEP20)</option><option value="btc">BTC — Bitcoin (native)</option></select></label><label className={styles.addressField}>Public address<input value={address} onChange={e=>setAddress(e.target.value)} placeholder="Wallet address publik" required/></label><label>API Key Etherscan<input type="password" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="Khusus ERC20; opsional untuk network lain" autoComplete="off"/></label><button type="submit" disabled={saving}>+ Tambah Wallet</button></form><div className={styles.adminList}>{wallets.map(wallet=><div key={wallet.id}><span><b>{wallet.label}</b><small>{networkLabel(wallet.network)} · {maskAddress(wallet.address)}</small></span><button type="button" onClick={()=>deleteWallet(wallet.id)}>Hapus</button></div>)}{!wallets.length?<small>Belum ada wallet.</small>:null}</div></section>:null}
  <div className={styles.sectionHead}><div><h2>Wallet terhubung</h2><p>Snapshot balance dan status pembacaan tiap jaringan.</p></div></div>
  <div className={styles.walletGrid}>{results.map(item=><article key={item.wallet.id}><div className={styles.walletTop}><div><small>{networkLabel(item.wallet.network)}</small><h3>{item.wallet.label}</h3></div><span className={item.error?styles.badgeError:styles.badgeLive}>{item.error?"ERROR":"CONNECTED"}</span></div><strong className={styles.balance}>{amount(item.balance,item.symbol)}</strong><b className={styles.usd}>{money(item.balance*(item.symbol==="BTC"?btcPrice:1))}</b><div className={styles.address}><span>{maskAddress(item.wallet.address)}</span><button type="button" onClick={()=>void copyAddress(item.wallet.address)}>Copy</button></div>{item.error?<p className={styles.walletError}>{item.error}</p>:item.limitedHistory?<p className={styles.subtle}>Saldo live akurat; riwayat BEP20 best-effort dan dibatasi 5.000 block terakhir.</p>:<p className={styles.subtle}>{item.txs.length} incoming transactions read</p>}</article>)}{!results.length?<div className={styles.empty}>Belum ada alamat payout yang terkonfigurasi.</div>:null}</div>
  <section className={styles.chartPanel}><div className={styles.panelHead}><div><h2>Kumulatif payout diterima</h2><p>Penjumlahan nilai USD transaksi masuk berdasarkan waktu.</p></div></div>{chartPoints?<svg viewBox="0 0 600 190" role="img" aria-label="Cumulative payout chart"><path d={"M "+chartPoints.split(" ").join(" L ")} fill="none" stroke="#d6b56d" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><text x="20" y="18" fill="#929ba2" fontSize="11">{money(totalReceived)}</text></svg>:<div className={styles.empty}>Belum ada cukup transaksi untuk menggambar kurva kumulatif.</div>}</section>
  <div className={styles.sectionHead}><div><h2>Riwayat transaksi masuk</h2><p>Digabung dari seluruh wallet, terbaru dahulu.</p></div></div>
  <div className={styles.tableWrap}><table><thead><tr><th>TIME WIB</th><th>WALLET</th><th>NETWORK</th><th>AMOUNT</th><th>EST. USD</th><th>TRANSACTION</th></tr></thead><tbody>{transactions.map((tx,index)=><tr key={tx.txid+index}><td>{date(tx.time)}</td><td>{tx.label}</td><td>{networkLabel(tx.network as Wallet["network"])}</td><td className={styles.mono}>{amount(tx.amount,tx.symbol)}</td><td className={styles.mono}>{money(tx.amount*(tx.symbol==="BTC"?btcPrice:1))}</td><td><a href={tx.url} target="_blank" rel="noreferrer">{tx.txid.slice(0,12)}…</a></td></tr>)}{!transactions.length?<tr><td colSpan={6} className={styles.empty}>Belum ada transaksi masuk yang berhasil terbaca.</td></tr>:null}</tbody></table></div>
  <p className={styles.disclaimer}>Data berasal dari Blockstream, TronGrid, Etherscan, BNB Chain RPC, dan Coinbase public spot. Harga BTC memakai Coinbase; USDT ditampilkan pada estimasi USD 1:1. Tidak ada private key atau seed phrase yang disimpan atau digunakan.</p>
  {showPin&&pendingSave?<div className={styles.pinOverlay}><div className={styles.pinModal}><h3>Konfirmasi konfigurasi wallet</h3><p>Perubahan akan dikirim melalui command service lama dan memerlukan PIN dashboard.</p><label>PIN kontrol<input type="password" value={pin} onChange={e=>setPin(e.target.value)} autoComplete="current-password"/></label><div><button type="button" onClick={()=>{setShowPin(false);setPendingSave(null);}}>Batal</button><button type="button" disabled={saving||!pin.trim()} onClick={()=>void saveWallets(pendingSave)}>{saving?"Menyimpan…":"Konfirmasi & Simpan"}</button></div></div></div>:null}
  <footer className={styles.footer}>DATA SOURCE <b>FIRESTORE payoutWallets/config → PUBLIC BLOCKCHAIN EXPLORERS</b></footer>
 </section>;
}
