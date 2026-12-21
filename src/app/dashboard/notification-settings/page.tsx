"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";

type Settings = {
  categories: Record<string, boolean>;
  priceAlerts: { enabled: boolean; intervalMinutes: number; cooldownMinutes: number; assets: Record<string, { enabled: boolean; upPercent: number; downPercent: number }> };
};
const LABELS: Record<string,string> = {
  account_security:"Account & Security", live_chat:"Live Chat", ticket_support:"Ticket Support", payments:"Pembayaran", partners_ib:"Partner / IB", pdf_module:"PDF Module", membership_vip:"Membership & VIP", trading_signals:"Trading Signals", market_analysis:"Market Analysis",
  rewards_gacha:"Rewards & Gacha", events_giveaways:"Events & Giveaway", new_challenges:"New Challenges", reward_updates:"Reward Updates", announcements:"System Announcements", custom:"Custom Notification", price_alert:"Price Alert",
};
const SYMBOLS = ["BTCUSDT","XAUUSDT","QQQUSDT"];

export default function NotificationSettingsPage() {
  const a = useAdmin();
  const user = a.status === "admin" ? a.user : null;
  const [settings,setSettings] = useState<Settings|null>(null);
  const [msg,setMsg] = useState("");
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    if (!user) return;
    apiFetch<{settings:Settings}>(user,"/api/admin/notification-settings").then(d=>setSettings(d.settings)).catch(e=>setMsg((e as Error).message));
  },[user]);
  function patchAsset(symbol:string, key:"enabled"|"upPercent"|"downPercent", value:boolean|number) {
    setSettings(s=>s ? {...s,priceAlerts:{...s.priceAlerts,assets:{...s.priceAlerts.assets,[symbol]:{...s.priceAlerts.assets[symbol],[key]:value}}}} : s);
  }
  async function save() {
    if (!user || !settings) return;
    setBusy(true); setMsg("");
    try { await apiFetch(user,"/api/admin/notification-settings",{method:"PUT",body:JSON.stringify(settings)}); setMsg("Pengaturan berhasil disimpan."); }
    catch(e) { setMsg((e as Error).message); }
    finally { setBusy(false); }
  }
  if (a.status==="loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status==="anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status==="denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status==="error") return <p className="muted">Error: {a.message}</p>;
  if (!settings) return <p className="muted">{msg || "Memuat pengaturan..."}</p>;
  return <div className="stack">
    <div className="row space"><h1>Notification Settings</h1><Link href="/dashboard/notifications" className="btn">← Composer</Link></div>
    <section className="card stack"><h2>Kategori Global</h2><p className="small">Kategori OFF tidak boleh dikirim melalui composer admin.</p>
      {Object.entries(LABELS).map(([key,label])=><label className="row space" key={key}><span>{label}</span><input type="checkbox" checked={settings.categories[key]===true} onChange={e=>setSettings(s=>s?{...s,categories:{...s.categories,[key]:e.target.checked}}:s)}/></label>)}
    </section>
    <section className="card stack"><h2>Price Alert · Binance USDⓈ-M Perpetual</h2>
      <p className="small">Otomatisasi belum dijadwalkan. Pengaturan ini hanya disimpan dan tidak akan mengirim alert otomatis sampai mekanisme pemicu diaktifkan di kemudian hari.</p>
      <label className="row space">Aktifkan price alert<input type="checkbox" checked={settings.priceAlerts.enabled} onChange={e=>setSettings(s=>s?{...s,priceAlerts:{...s.priceAlerts,enabled:e.target.checked}}:s)}/></label>
      <div className="grid">
        <label className="field">Periode pemantauan (menit)<select value={settings.priceAlerts.intervalMinutes} onChange={e=>setSettings(s=>s?{...s,priceAlerts:{...s.priceAlerts,intervalMinutes:Number(e.target.value)}}:s)}>{[1,5,15,30,60].map(n=><option key={n} value={n}>{n} menit</option>)}</select></label>
        <label className="field">Cooldown (menit)<input type="number" min="1" max="1440" value={settings.priceAlerts.cooldownMinutes} onChange={e=>setSettings(s=>s?{...s,priceAlerts:{...s.priceAlerts,cooldownMinutes:Number(e.target.value)}}:s)}/></label>
      </div>
      {SYMBOLS.map(symbol=><div className="stack" key={symbol}>
        <div className="row space"><b>{symbol}</b><label className="row">Aktif<input type="checkbox" checked={settings.priceAlerts.assets[symbol]?.enabled===true} onChange={e=>patchAsset(symbol,"enabled",e.target.checked)}/></label></div>
        <div className="grid">
          <label className="field">Kenaikan (%)<input type="number" min="0.01" max="20" step="0.01" value={settings.priceAlerts.assets[symbol]?.upPercent ?? 1} onChange={e=>patchAsset(symbol,"upPercent",Number(e.target.value))}/></label>
          <label className="field">Penurunan (%)<input type="number" min="0.01" max="20" step="0.01" value={settings.priceAlerts.assets[symbol]?.downPercent ?? 1} onChange={e=>patchAsset(symbol,"downPercent",Number(e.target.value))}/></label>
        </div><hr/>
      </div>)}
      <p className="small">Sumber: Binance USDⓈ-M Perpetual. Pastikan simbol tersedia dan status kontrak aktif sebelum mengaktifkan pemantauan.</p>
    </section>
    <div className="row"><button className="btn btn-primary" disabled={busy} onClick={save}>{busy?"Menyimpan...":"Simpan Pengaturan"}</button>{msg&&<span className="muted">{msg}</span>}</div>
  </div>;
}
