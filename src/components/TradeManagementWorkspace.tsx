"use client";

import { useDialogs } from "@/components/Dialogs";import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./TradeManagementWorkspace.module.css";

type Row = Record<string, any> & { id: string };
type Account = Row & { accountLabel?: string; name?: string; currency?: string; receivedAt?: unknown; updatedAt?: unknown; positions?: Row[]; pendingOrders?: Row[] };
type Command = Row & { action?: string; status?: string; message?: string; params?: unknown[]; createdAt?: unknown };
type Tab = "positions" | "orders" | "history" | "commands";

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : 0;
function stamp(v: unknown): number {
  if (v && typeof v === "object") {
    const x = v as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof x.toMillis === "function") return x.toMillis();
    if (typeof x.seconds === "number") return x.seconds * 1000;
    if (typeof x._seconds === "number") return x._seconds * 1000;
  }
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return v > 0 && v < 1e11 ? v * 1000 : v;
  if (typeof v === "string") { const t = Date.parse(v); return Number.isFinite(t) ? t : 0; }
  return 0;
}
function date(v: unknown): string {
  const t = stamp(v);
  return t ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(t) + " WIB" : "—";
}
function money(v: unknown, currency?: string): string {
  const code = String(currency || "USD").toUpperCase();
  try { return new Intl.NumberFormat("id-ID", { style: "currency", currency: /^[A-Z]{3}$/.test(code) ? code : "USD", maximumFractionDigits: 2 }).format(num(v)); }
  catch { return num(v).toLocaleString("en-US", { maximumFractionDigits: 2 }); }
}
function price(v: unknown): string { return num(v) ? num(v).toLocaleString("en-US", { maximumFractionDigits: 5 }) : "—"; }
function side(v: unknown): "BUY" | "SELL" { const x = String(v ?? "").toLowerCase(); return x.includes("sell") || x === "1" || x === "s" ? "SELL" : "BUY"; }
function bestAccount(accounts: Account[], now: number): Account | null {
  return [...accounts].sort((a, b) => {
    const at = stamp(a.receivedAt), bt = stamp(b.receivedAt);
    const aa = at ? Math.max(0, now - at) : Number.POSITIVE_INFINITY;
    const ba = bt ? Math.max(0, now - bt) : Number.POSITIVE_INFINITY;
    const al = aa <= 20000, bl = ba <= 20000;
    if (al !== bl) return al ? -1 : 1;
    const as = aa > 20000 && aa <= 60000, bs = ba > 20000 && ba <= 60000;
    if (as !== bs) return as ? -1 : 1;
    if (at !== bt) return bt - at;
    return stamp(b.updatedAt) - stamp(a.updatedAt);
  })[0] || null;
}
function CommandStatus({ value }: { value: string }) {
  const key = ["done", "sent", "pending", "error", "expired"].includes(value) ? value : "unknown";
  const labels: Record<string, string> = { done: "DONE", sent: "SENT", pending: "PENDING", error: "ERROR", expired: "EXPIRED", unknown: value || "UNKNOWN" };
  return <span className={styles["cmd_" + key] || styles.cmd_unknown}>{labels[key]}</span>;
}

export default function TradeManagementWorkspace() {
  const dialogs = useDialogs();
  const { user, loading: authLoading } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [data, setData] = useState<{ account: Account | null; history: Row[]; commands: Command[] }>({ account: null, history: [], commands: [] });
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(Date.now());
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState<Tab>("positions");
  const [search, setSearch] = useState("");
  const [resultFilter, setResultFilter] = useState<"all" | "win" | "loss">("all");
  const [lot, setLot] = useState("0.01");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [sending, setSending] = useState(false);
  const [armed, setArmed] = useState("");
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 5000); return () => window.clearInterval(timer); }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { setAccounts([]); setAccountsLoading(false); setDataLoading(false); setError("Sesi anggota belum aktif."); return; }
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, busy = false;
    setAccountsLoading(true);
    const refresh = async () => {
      if (stopped || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5/accounts?tool=trade-management", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Daftar akun MT5 gagal dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) { setAccounts(Array.isArray(payload.accounts) ? payload.accounts as Account[] : []); setError(""); }
      } catch (cause) { if (!stopped) setError(cause instanceof Error ? cause.message : "Daftar akun MT5 gagal dimuat."); }
      finally { busy = false; if (!stopped) setAccountsLoading(false); }
    };
    const tick = async () => { if (document.visibilityState === "visible") await refresh(); if (!stopped) timer = setTimeout(tick, 30000); };
    void refresh().then(() => { if (!stopped) timer = setTimeout(tick, 30000); });
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stopped = true; if (timer) clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [user, authLoading, reload]);

  const selected = useMemo(() => bestAccount(accounts, now), [accounts, now]);
  const accountId = selected?.id ?? "";
  const account = data.account || selected;
  const positions = Array.isArray(account?.positions) ? account.positions : [];
  const orders = Array.isArray(account?.pendingOrders) ? account.pendingOrders : [];
  const received = stamp(selected?.receivedAt);
  const age = received ? Math.max(0, (now - received) / 1000) : Number.POSITIVE_INFINITY;
  const status = !selected || !received ? "offline" : age <= 20 ? "live" : age <= 60 ? "stale" : "offline";
  const label = selected ? String(selected.accountLabel || selected.name || ("MT5 " + selected.id)) : "Akun MT5 belum tersedia";
  const currency = account?.currency;

  useEffect(() => {
    if (!accountId) { setData({ account: null, history: [], commands: [] }); setDataLoading(!accountsLoading); return; }
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, busy = false;
    setDataLoading(true);
    const refresh = async () => {
      if (stopped || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/mt5/accounts/" + encodeURIComponent(accountId) + "?part=trade-management", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("Data trading MT5 gagal dimuat (" + response.status + ").");
        const payload = await response.json();
        if (!stopped) {
          setData({ account: payload.account && typeof payload.account === "object" ? payload.account as Account : null, history: Array.isArray(payload.history) ? payload.history as Row[] : [], commands: Array.isArray(payload.commands) ? payload.commands as Command[] : [] });
          setError("");
        }
      } catch (cause) { if (!stopped) setError(cause instanceof Error ? cause.message : "Data trading MT5 gagal dimuat."); }
      finally { busy = false; if (!stopped) setDataLoading(false); }
    };
    void refresh();
    const tick = async () => { if (document.visibilityState === "visible") await refresh(); if (!stopped) timer = setTimeout(tick, 15000); };
    timer = setTimeout(tick, 15000);
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stopped = true; if (timer) clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [accountId, accountsLoading, reload]);

  useEffect(() => () => { if (armTimer.current) clearTimeout(armTimer.current); if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);

  const searchRows = (rows: Row[]) => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => !q || [row.symbol, row.ticket, row.comment, row.type].map((v) => String(v ?? "")).join(" ").toLowerCase().includes(q));
  };
  const filteredPositions = useMemo(() => searchRows(positions), [positions, search]);
  const filteredOrders = useMemo(() => searchRows(orders), [orders, search]);
  const filteredHistory = useMemo(() => data.history.filter((row) => {
    const pnl = num(row.netProfit);
    if (resultFilter === "win" && pnl <= 0) return false;
    if (resultFilter === "loss" && pnl >= 0) return false;
    const q = search.trim().toLowerCase();
    return !q || [row.symbol, row.ticket, row.type].map((v) => String(v ?? "")).join(" ").toLowerCase().includes(q);
  }), [data.history, resultFilter, search]);
  const stats = useMemo(() => ({
    net: data.history.reduce((sum, row) => sum + num(row.netProfit), 0),
    wins: data.history.filter((row) => num(row.netProfit) > 0).length,
    losses: data.history.filter((row) => num(row.netProfit) < 0).length,
    floating: positions.reduce((sum, row) => sum + num(row.profit), 0),
  }), [data.history, positions]);
  const commandRows = data.commands.slice().sort((a, b) => stamp(b.createdAt) - stamp(a.createdAt));

  const notify = (message: string, failed = false) => {
    setNotice((failed ? "Gagal: " : "") + message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 7000);
  };
  const callCommand = async (action: string, params: unknown[] = []) => {
    if (!accountId || sending) return;
    let pin = window.sessionStorage.getItem("faridfx_pin") || "";
    if (!pin) pin = (await dialogs.prompt("Masukkan PIN kontrol dashboard:", {title:"Verifikasi kontrol dashboard", inputType:"password", placeholder:"PIN dashboard", required:true})) || "";
    if (!pin.trim()) return;
    window.sessionStorage.setItem("faridfx_pin", pin.trim());
    setSending(true); setNotice("");
    try {
      const apiBase = (new URLSearchParams(window.location.search).get("api") || "https://funded-journey-nu.vercel.app").replace(/\/+$/, "");
      const response = await fetch(apiBase + "/api/commands", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountId, action, params, pin: pin.trim() }) });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) { window.sessionStorage.removeItem("faridfx_pin"); throw new Error("PIN salah."); }
      if (!response.ok || payload.ok === false) throw new Error(String(payload.error || ("HTTP " + response.status)));
      notify("Perintah " + action + " masuk antrean. Menunggu konfirmasi dari terminal EA.");
      setReload((value) => value + 1);
    } catch (cause) { notify(cause instanceof Error ? cause.message : "Service command tidak dapat dihubungi.", true); }
    finally { setSending(false); }
  };
  const openPosition = async (direction: "buy" | "sell") => {
    if (!account) return;
    const volume = Number(lot || 0.01), stop = Number(sl || 0);
    if (!(volume > 0)) { notify("Volume harus lebih besar dari nol.", true); return; }
    if (account.maxFloatingLossEnabled === true && num(account.maxFloatingLossPct) > 0) {
      const entry = direction === "buy" ? num(account.ask) : num(account.bid);
      const baseline = num(account.maxFloatingLossBaseline);
      const effectivePct = num(account.maxFloatingLossEffectivePct ?? Math.max(0, num(account.maxFloatingLossPct) - num(account.floatingLossSlippageBufferPct)));
      if (!(stop > 0)) { notify("Max Floating Loss aktif: Stop Loss wajib diisi.", true); return; }
      if (!(entry > 0) || !(baseline > 0)) { notify("Snapshot harga/baseline EA belum lengkap.", true); return; }
      if ((direction === "buy" && stop >= entry) || (direction === "sell" && stop <= entry)) { notify("Posisi Stop Loss tidak valid terhadap entry.", true); return; }
      const tickSize = num(account.tickSize), tickValue = num(account.tickValueLoss);
      let risk = -1;
      if (tickSize > 0 && tickValue > 0) risk = Math.abs(entry - stop) / tickSize * tickValue * volume;
      else if (num(account.contractSize) > 0 && String(account.currency || "").toUpperCase() === "USD") risk = Math.abs(entry - stop) * num(account.contractSize) * volume;
      if (!(risk >= 0)) { notify("Spesifikasi tick/contract belum tersedia untuk estimasi risiko.", true); return; }
      const allowed = baseline * effectivePct / 100;
      if (risk > allowed + 1e-8) { notify("Estimasi risiko " + money(risk, currency) + " melebihi batas Max FL " + money(allowed, currency) + ".", true); return; }
    }
    await callCommand("open_order", [direction, String(lot || "0.01"), String(sl || "0"), String(tp || "0")]);
  };
  const armOrRun = (key: string, run: () => void) => {
    if (armed === key) { if (armTimer.current) clearTimeout(armTimer.current); setArmed(""); run(); return; }
    if (armTimer.current) clearTimeout(armTimer.current);
    setArmed(key);
    armTimer.current = setTimeout(() => setArmed(""), 4000);
  };

  if (authLoading || accountsLoading && !accounts.length) return <div className={styles.loading}><span className={styles.loader} />Menghubungkan sumber akun MT5…</div>;

  return <section className={styles.workspace + " gb-trade-management-workspace"}>
    <header className={styles.header}><div><div className={styles.eyebrow}>EXECUTION DESK <span /> MT5 TRADE MANAGEMENT</div><h1>Trade Management</h1><p>Posisi aktif, pending order, histori, dan antrean command dari akun sumber MT5 admin.</p></div><div className={styles.headerActions}><span className={styles.status + " " + styles[status]}><i />{status.toUpperCase()}</span><button type="button" className={styles.refresh} onClick={() => setReload((v) => v + 1)}>Refresh</button></div></header>
    <div className={styles.accountBar}><div className={styles.accountIdentity}><span className={styles.accountMark}>GB</span><div><small>SUMBER ADMIN MT5 · PEMILIHAN OTOMATIS</small><strong>{label}</strong><span>ID akun: {accountId || "—"}</span></div></div><div className={styles.accountStats}><span>Balance <b>{money(account?.balance, currency)}</b></span><span>Equity <b>{money(account?.equity, currency)}</b></span><span>Floating <b className={stats.floating >= 0 ? styles.positive : styles.negative}>{money(stats.floating, currency)}</b></span></div></div>
    {error ? <div className={styles.error}>{error}</div> : null}{notice ? <div className={styles.notice}>{notice}</div> : null}
    <div className={styles.stats}><article><small>OPEN POSITIONS</small><strong>{positions.length}</strong><span>Posisi dari snapshot EA</span></article><article><small>PENDING ORDERS</small><strong>{orders.length}</strong><span>Order menunggu eksekusi</span></article><article><small>CLOSED TRADES</small><strong>{data.history.length.toLocaleString("id-ID")}</strong><span>{stats.wins} win · {stats.losses} loss</span></article><article><small>NET CLOSED P/L</small><strong className={stats.net >= 0 ? styles.positive : styles.negative}>{money(stats.net, currency)}</strong><span>Histori yang dibaca API</span></article></div>

    <section className={styles.orderPanel}><div className={styles.panelHead}><div><h2>Market execution</h2><p>Memakai command contract EA yang sudah digunakan sistem lama.</p></div><span className={styles.pinTag}>PIN CONTROL</span></div><div className={styles.orderForm}>
      <label>Volume (lot)<input type="number" min="0.01" step="0.01" value={lot} onChange={(e) => setLot(e.target.value)} /></label><label>Stop Loss<input type="number" min="0" step="any" value={sl} onChange={(e) => setSl(e.target.value)} /></label><label>Take Profit<input type="number" min="0" step="any" value={tp} onChange={(e) => setTp(e.target.value)} /></label>
      <button type="button" className={styles.buyButton} disabled={!accountId || sending} onClick={() => void openPosition("buy")}>BUY</button><button type="button" className={styles.sellButton} disabled={!accountId || sending} onClick={() => void openPosition("sell")}>SELL</button>
    </div><div className={styles.controlRow}><button type="button" className={styles.pauseButton} disabled={!accountId || sending} onClick={() => void callCommand("ea_off")}>EA OFF · PAUSE</button><button type="button" disabled={!accountId || sending} onClick={() => armOrRun("ea_on", () => void callCommand("ea_on"))}>{armed === "ea_on" ? "KLIK LAGI UNTUK EA ON" : "EA ON"}</button><button type="button" disabled={!accountId || sending} onClick={() => void callCommand("sync_on")}>SYNC ON</button><button type="button" disabled={!accountId || sending} onClick={() => void callCommand("sync_off")}>SYNC OFF</button></div><small className={styles.warning}>EA OFF mengikuti perilaku pause langsung yang sudah ada. SENT bukan berarti order telah dieksekusi.</small></section>

    <nav className={styles.tabs}>{([{ id: "positions", label: "Open Positions", count: positions.length }, { id: "orders", label: "Pending Orders", count: orders.length }, { id: "history", label: "Trade History", count: data.history.length }, { id: "commands", label: "Command Log", count: data.commands.filter((c) => c.status === "pending" || c.status === "sent").length }] as const).map((item) => <button type="button" key={item.id} className={tab === item.id ? styles.activeTab : ""} onClick={() => { setTab(item.id); setSearch(""); }}><span>{item.label}</span><b>{item.count}</b></button>)}</nav>
    <div className={styles.toolbar}><div><h2>{tab === "positions" ? "Open positions" : tab === "orders" ? "Pending orders" : tab === "history" ? "Closed trade history" : "Command queue"}</h2><p>{dataLoading ? "Memperbarui data…" : "Snapshot terakhir: " + date(selected?.receivedAt)}</p></div><div className={styles.filters}><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari symbol, ticket, comment…" />{tab === "history" ? <select value={resultFilter} onChange={(e) => setResultFilter(e.target.value as "all" | "win" | "loss")}><option value="all">Semua hasil</option><option value="win">Profit</option><option value="loss">Loss</option></select> : null}</div></div>

    {tab === "positions" ? <div className={styles.tableWrap}><table><thead><tr><th>SYMBOL</th><th>TYPE</th><th>VOLUME</th><th>OPEN</th><th>CURRENT</th><th>SL</th><th>TP</th><th>FLOATING P/L</th><th>RISK</th><th>OPEN TIME</th><th>TICKET</th><th>ACTION</th></tr></thead><tbody>
      {filteredPositions.map((row) => <tr key={String(row.ticket ?? row.id)}><td><b>{String(row.symbol || "—")}</b></td><td><span className={styles.direction + " " + (side(row.type) === "BUY" ? styles.buy : styles.sell)}>{side(row.type)}</span></td><td className={styles.number}>{num(row.volume).toFixed(2)}</td><td className={styles.number}>{price(row.priceOpen)}</td><td className={styles.number}>{price(row.priceCurrent)}</td><td className={styles.number}>{price(row.sl)}</td><td className={styles.number}>{price(row.tp)}</td><td className={styles.number + " " + (num(row.profit) >= 0 ? styles.positive : styles.negative)}>{money(row.profit, currency)}</td><td className={styles.number}>{row.riskMoney != null ? money(row.riskMoney, currency) + " (" + num(row.riskPct).toFixed(2) + "%)" : "—"}</td><td className={styles.date}>{date(row.openTime)}</td><td className={styles.number}>{String(row.ticket ?? row.id)}</td><td><button type="button" className={styles.closeButton} disabled={sending} onClick={() => armOrRun("close-" + String(row.ticket ?? row.id), () => void callCommand("close_ticket", [String(row.ticket ?? row.id)]))}>{armed === "close-" + String(row.ticket ?? row.id) ? "YAKIN? KLIK LAGI" : "CLOSE"}</button></td></tr>)}
      {!filteredPositions.length ? <tr><td colSpan={12} className={styles.empty}>{dataLoading ? "Memuat posisi…" : "Tidak ada posisi yang cocok atau posisi aktif kosong."}</td></tr> : null}
    </tbody></table></div> : null}

    {tab === "orders" ? <div className={styles.tableWrap}><table><thead><tr><th>SYMBOL</th><th>TYPE</th><th>VOLUME</th><th>PRICE</th><th>SL</th><th>TP</th><th>SETUP</th><th>EXPIRATION</th><th>TICKET</th></tr></thead><tbody>
      {filteredOrders.map((row) => <tr key={String(row.ticket ?? row.id)}><td><b>{String(row.symbol || "—")}</b></td><td>{String(row.type || "—")}</td><td className={styles.number}>{num(row.volume).toFixed(2)}</td><td className={styles.number}>{price(row.price)}</td><td className={styles.number}>{price(row.sl)}</td><td className={styles.number}>{price(row.tp)}</td><td className={styles.date}>{date(row.timeSetup)}</td><td className={styles.date}>{date(row.timeExpiration)}</td><td className={styles.number}>{String(row.ticket ?? row.id)}</td></tr>)}
      {!filteredOrders.length ? <tr><td colSpan={9} className={styles.empty}>{dataLoading ? "Memuat pending orders…" : "Tidak ada pending order."}</td></tr> : null}
    </tbody></table><div className={styles.tableNote}>Kontrak lama belum menyediakan perintah pembatalan pending order dari modul ini; tabel pending order ditampilkan read-only.</div></div> : null}

    {tab === "history" ? <div className={styles.tableWrap}><table><thead><tr><th>SYMBOL</th><th>TYPE</th><th>VOLUME</th><th>OPEN</th><th>CLOSE</th><th>OPEN TIME</th><th>CLOSE TIME</th><th>DURATION</th><th>GROSS</th><th>SWAP</th><th>COMMISSION</th><th>NET P/L</th><th>TICKET</th></tr></thead><tbody>
      {filteredHistory.slice(0, 500).map((row) => <tr key={row.id}><td><b>{String(row.symbol || "—")}</b></td><td>{side(row.type)}</td><td className={styles.number}>{num(row.volume).toFixed(2)}</td><td className={styles.number}>{price(row.openPrice)}</td><td className={styles.number}>{price(row.closePrice)}</td><td className={styles.date}>{date(row.openTime)}</td><td className={styles.date}>{date(row.closeTime)}</td><td className={styles.number}>{num(row.durationSec) ? Math.round(num(row.durationSec)) + "s" : "—"}</td><td className={styles.number}>{money(row.profit, currency)}</td><td className={styles.number}>{money(row.swap, currency)}</td><td className={styles.number}>{money(row.commission, currency)}</td><td className={styles.number + " " + (num(row.netProfit) >= 0 ? styles.positive : styles.negative)}>{money(row.netProfit, currency)}</td><td className={styles.number}>{String(row.ticket ?? row.id)}</td></tr>)}
      {!filteredHistory.length ? <tr><td colSpan={13} className={styles.empty}>{dataLoading ? "Memuat histori…" : "Belum ada closed trade."}</td></tr> : null}
    </tbody></table><div className={styles.tableNote}>Maksimal 500 closed trade terbaru pada tampilan ini. Histori pada database tidak diubah.</div></div> : null}

    {tab === "commands" ? <div className={styles.tableWrap}><table><thead><tr><th>WAKTU</th><th>COMMAND</th><th>PARAMETER</th><th>STATUS</th><th>KETERANGAN</th></tr></thead><tbody>
      {data.commands.slice().sort((a, b) => stamp(b.createdAt) - stamp(a.createdAt)).slice(0, 100).map((row) => <tr key={row.id}><td className={styles.date}>{date(row.createdAt)}</td><td><b>{String(row.action || "—")}</b></td><td className={styles.number}>{Array.isArray(row.params) ? row.params.map(String).join(", ") : "—"}</td><td><CommandStatus value={String(row.status || "")} /></td><td>{String(row.message || "—")}</td></tr>)}
      {!data.commands.length ? <tr><td colSpan={5} className={styles.empty}>Belum ada command yang tercatat.</td></tr> : null}
    </tbody></table></div> : null}
    <footer className={styles.footer}><span>DATA SOURCE <b>ADMIN MT5 → SNAPSHOT / HISTORY / COMMAND QUEUE</b></span><span>Service command lama dipertahankan. Tidak ada perintah pembatalan pending order yang ditambahkan.</span></footer>
  </section>;
}
