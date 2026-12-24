import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { isSuperAdmin } from "@/lib/auth/server";
import { effectiveLevel, atLeast } from "@/lib/server/members";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import { MODULES } from "@/terminal/meta";
import { PAGES } from "@/terminal/pages";

export const dynamic = "force-dynamic";

function cookieOf(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

// Alamat API terminal lama yang tertanam di kode terminal (nilai bawaan).
const OLD_API = "https://funded-journey-nu.vercel.app";

// Opsional: arahkan API terminal ke alamat lain lewat env TERMINAL_API_BASE.
//   - kosong / tidak diisi  -> tetap memakai API terminal lama
//   - "self"                -> memakai API di situs ini (setelah folder api dipindahkan)
//   - "https://alamat-lain" -> memakai alamat itu
// Hanya mengganti nilai bawaan pada pola  get('api') || '<alamat>'  (logika JS tidak diubah).
function withApiBase(html: string): string {
  const b = (process.env.TERMINAL_API_BASE ?? "").trim();
  if (!b) return html;
  const target = b === "self" ? "" : b.replace(/\/+$/, "");
  const re = new RegExp("(get\\('api'\\) \\|\\| ')" + OLD_API.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(')", "g");
  return html.replace(re, (_m, a: string, c: string) => a + target + c);
}

// Halaman modul terminal. Dikirim hanya bila sesi valid dan level mencukupi.
export async function GET(req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  if (!/^[a-z0-9-]{1,40}$/.test(name)) return new Response("Modul tidak ditemukan.", { status: 404 });

  const mod = MODULES.find((m) => m.key === name);
  const html = PAGES[mod?.pageKey ?? name];
  if (!mod || !mod.ready || !html) return new Response("Modul tidak ditemukan.", { status: 404 });

  const origin = new URL(req.url).origin;
  const go = (path: string) => new Response(null, { status: 302, headers: { Location: origin + path } });

  const sess = cookieOf(req, "gb_session");
  if (!sess) return go("/member?masuk=1");

  let decoded;
  try {
    decoded = await adminAuth().verifySessionCookie(sess, false);
  } catch {
    return go("/member?masuk=1");
  }

  const accessSnap = await adminDb().collection("siteSettings").doc("tradingTools").get();
  const settingsData = accessSnap.data() ?? {};
  const enabled = (settingsData.enabled ?? {}) as Record<string, unknown>;
  if (enabled[mod.key] === false) return go("/terminal");

  const configured = (settingsData.minLevels ?? {}) as Record<string, LevelKey>;
  const configuredLevel = configured[mod.key];
  const minLevel: LevelKey = configuredLevel && configuredLevel in LEVEL_RANK ? configuredLevel : mod.minLevel;

  if (isSuperAdmin(decoded)) {
    // Admin dapat membuka semua modul. Mode "Lihat sebagai" mengikuti aturan akses
    // terbaru yang disimpan admin untuk masing-masing alat.
    const va = cookieOf(req, "gb_viewas");
    if (va === "member" || va === "verified" || va === "vip") {
      if (LEVEL_RANK[va as LevelKey] < LEVEL_RANK[minLevel]) return go(`/member?butuh=${minLevel}`);
    }
  } else {
    const snap = await adminDb().collection("users").doc(decoded.uid).get();
    if (!atLeast(effectiveLevel(snap.data()), minLevel)) return go(`/member?butuh=${minLevel}`);
  }

  // Alias alat akun memakai dokumen dan runtime asli yang sama. Hanya tab yang
  // ditampilkan/diaktifkan yang dibatasi; seluruh ID, event, data, dan kalkulasi tetap.
  // View control memuat aksi owner-only (Master Switch, close-all, dan order manual).
  // Jangan tampilkan kepada akun verified/member walaupun modul Trade Management dapat diakses.
  const viewAsLevel = cookieOf(req, "gb_viewas");
  const canUseOwnerControls = isSuperAdmin(decoded) && !["member", "verified", "vip"].includes(viewAsLevel ?? "");
  const views = mod.views?.filter((view) => view !== "control" || canUseOwnerControls);
  let output = withApiBase(html);

  // The legacy akun runtime already contains the payout-wallet data engine.
  // Keep wallet markup inert on unrelated aliases so they do not trigger
  // blockchain requests or expose wallet administration controls.
  const walletViewTemplate = /<template id="gb-wallet-view-template">([\s\S]*?)<\/template>/;
  const walletModalTemplate = /<template id="gb-wallet-modal-template">([\s\S]*?)<\/template>/;
  if (mod.key === "payout-wallet") {
    output = output
      .replace(walletViewTemplate, "$1")
      .replace(walletModalTemplate, "$1");
  } else {
    output = output
      .replace(walletViewTemplate, "")
      .replace(walletModalTemplate, "");
  }
  if (mod.key === "backtest") {
    const backtestPolish = `<style id="gb-backtest-editorial">
      #view-backtest { width:100%; min-width:0; }
      #view-backtest .section-head {
        display:flex; align-items:flex-end; justify-content:space-between; gap:16px;
        margin:0 0 14px; padding:clamp(14px,1.8vw,22px);
        border:1px solid var(--line); border-radius:13px;
        background:linear-gradient(135deg,color-mix(in srgb,var(--surface2) 92%,transparent),color-mix(in srgb,var(--surface) 96%,transparent));
      }
      #view-backtest .section-head h2 { margin:0 0 6px; font-family:var(--fh); font-size:clamp(20px,1.7vw,25px); letter-spacing:-.02em; color:var(--text); }
      #view-backtest .section-head p { max-width:82ch; margin:0; color:var(--muted); font-size:12px; line-height:1.7; }
      #view-backtest .bt-data {
        padding:clamp(12px,1.4vw,18px); border:1px solid var(--line);
        border-radius:13px; background:var(--surface);
        box-shadow:var(--shadow-sm,0 8px 24px rgba(0,0,0,.18));
      }
      #view-backtest .bt-data .panel-title { padding-bottom:10px; margin-bottom:10px; border-bottom:1px solid var(--line); }
      #view-backtest .bt-data .panel-title h3 { font-family:var(--fb); font-size:13px; font-weight:700; letter-spacing:.01em; }
      #view-backtest .bt-main {
        grid-template-columns:minmax(0,1.55fr) minmax(300px,.82fr);
        gap:14px; margin-top:14px;
      }
      #view-backtest .btx-card, #view-backtest .bt-side>.card {
        border:1px solid var(--line); border-radius:13px;
        background:var(--surface); box-shadow:var(--shadow-sm,0 8px 24px rgba(0,0,0,.18));
      }
      #view-backtest .btx-card { padding:clamp(10px,1.2vw,16px); gap:12px; }
      #view-backtest .btx-top { gap:10px; }
      #view-backtest .btx-tfs { border-color:var(--line); background:var(--surface2); }
      #view-backtest .btx-tfs button { min-height:36px; }
      #view-backtest .btx-ib { min-width:36px; min-height:36px; border-radius:9px; }
      #view-backtest .btx-plot {
        height:clamp(380px,60dvh,680px); border-radius:11px;
        border-color:var(--line); background:#0c1118;
      }
      #view-backtest .btx-rail { flex-basis:40px; width:40px; }
      #view-backtest .btx-rail button { min-height:36px; border-radius:8px; }
      #view-backtest .btx-grp { border-color:var(--line); border-radius:10px; background:var(--surface2); }
      #view-backtest .btd-tabs { gap:5px; padding:8px 0; }
      #view-backtest .btd-tabs button { border-radius:9px; min-height:39px; font-size:11.5px; }
      #view-backtest .bt-side { gap:14px; }
      #view-backtest .bt-side>.card { padding:14px; }
      #view-backtest .bt-side .panel-title { margin-bottom:10px; }
      #view-backtest .sel, #view-backtest input.sel, #view-backtest select.sel {
        border-radius:8px; border-color:var(--line2); background:var(--surface2); color:var(--text);
      }
      #view-backtest .bt-hint, #view-backtest .bt-file-sub { color:var(--muted); }
      @media (max-width:980px) {
        #view-backtest .bt-main { grid-template-columns:minmax(0,1fr); }
        #view-backtest .bt-side { grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start; }
      }
      @media (max-width:760px) {
        #view-backtest .section-head { padding:13px; margin-bottom:10px; }
        #view-backtest .section-head p { font-size:11.5px; }
        #view-backtest .bt-data { padding:11px; }
        #view-backtest .bt-main { gap:10px; margin-top:10px; }
        #view-backtest .btx-card { padding:9px; gap:9px; }
        #view-backtest .btx-top { align-items:stretch; flex-direction:column; }
        #view-backtest .btx-tools { justify-content:flex-end; flex-wrap:wrap; }
        #view-backtest .btx-plot { height:min(58dvh,520px); min-height:320px; }
        #view-backtest .btx-stage { gap:5px; }
        #view-backtest .btx-rail { flex-basis:34px; width:34px; }
        #view-backtest .btx-rail button { min-height:34px; }
        #view-backtest .bt-side { grid-template-columns:minmax(0,1fr); gap:10px; }
        #view-backtest .bt-side>.card { padding:11px; }
      }
    </style>`;
    output = output.replace("</head>", backtestPolish + "</head>");
  }
  {
    // Keep the original Alat back action, but let the site's shared Nav own the
    // global header and mobile tabbar. No second terminal header or extra chrome.
    const workspaceNav = `<style id="gb-workspace-nav">
      .app>.gbx-bar{
        display:flex!important;align-items:center;justify-content:flex-start;
        min-height:38px;padding:5px 0;margin:0 0 10px;gap:0;
        position:relative;top:auto;z-index:2;
        background:transparent;border:0;box-shadow:none;backdrop-filter:none;
      }
      .app>.gbx-bar b,.app>.gbx-bar a:last-child{display:none!important}
      .app>.gbx-bar a{
        display:inline-flex;align-items:center;gap:6px;min-height:30px;
        padding:5px 10px;border:1px solid rgba(148,163,184,.16);
        border-radius:7px;background:rgba(148,163,184,.045);
        color:#aebbd0;font:600 11px/1.2 "DM Sans",system-ui,sans-serif;
        text-decoration:none;transition:background .15s,border-color .15s,color .15s;
      }
      .app>.gbx-bar a:hover{background:rgba(214,177,95,.08);border-color:rgba(214,177,95,.32);color:#e8d19b}
      .layout>.nav{
        display:flex;align-items:center;gap:4px;padding:5px 0;margin:0 0 14px;
        border:0;border-bottom:1px solid rgba(148,163,184,.13);border-radius:0;
        background:transparent;box-shadow:none;overflow-x:auto;overflow-y:hidden;
        overscroll-behavior-x:contain;scrollbar-width:thin;
      }
      .layout>.nav .tab{
        flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;
        gap:7px;min-height:32px;padding:7px 11px;border:0;border-radius:7px;
        background:transparent;color:#8796aa;font:600 11px/1.2 "DM Sans",system-ui,sans-serif;
        white-space:nowrap;box-shadow:none;
      }
      .layout>.nav .tab:hover{background:rgba(148,163,184,.075);color:#e2e8f0}
      .layout>.nav .tab.active{color:#e8d19b;background:rgba(214,177,95,.10);box-shadow:inset 0 0 0 1px rgba(214,177,95,.12)}
      .layout>.nav .tab .tico{width:17px;height:17px;flex:0 0 17px;opacity:.82}
      @media(max-width:760px){
        .app>.gbx-bar{min-height:34px;margin-bottom:7px}
        .layout>.nav{gap:3px;padding:4px 0;margin:0 0 10px}
        .layout>.nav .tab{min-height:31px;padding:6px 8px;font-size:10px}
        .layout>.nav .tab .tico{width:16px;height:16px;flex-basis:16px}
      }
    </style>`;
    output = output.replace("</head>", workspaceNav + "</head>");
  }
  if (views?.length) {
    const allowed = views.map((v) => `[data-view="${v}"]`).join(",");
    const allowedViews = views.map((v) => `#view-${v}`).join(",");
    const startup = `<style id="gb-tool-scope">
      .nav .tab:not(${allowed}){display:none!important}
      .layout .view:not(${allowedViews}){display:none!important}
    </style>
    <script id="gb-tool-start">
      (function(){
        var views=${JSON.stringify(views)};
        function activate(){
          var target=document.querySelector('.nav .tab[data-view="'+views[0]+'"]');
          if(target && !target.classList.contains('active')) target.click();
        }
        if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',activate,{once:true});
        else setTimeout(activate,0);
      })();
    </script>`;
    const ownerControlStyle = canUseOwnerControls && mod.key === "trade-management"
      ? `<style id="gb-owner-control-access">#view-control{display:block!important}.nav .tab[data-view="control"]{display:inline-flex!important}</style>`
      : "";
    output = output.replace("</head>", startup + ownerControlStyle + "</head>");
  }

  // Account Dashboard: tampilkan hanya ringkasan akun dan konektivitas.
  // Elemen yang dipakai bersama runtime tetap berada di DOM agar listener/data lama
  // tidak terputus; komponen milik News, Market Analysis, Performance, Risk, dan
  // Trade Management disembunyikan khusus pada halaman dashboard.
  if (mod.key === "account-dashboard") {
    const dashboardScope = `<style id="gb-account-dashboard-scope">
      .app>.hud{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;padding:10px clamp(10px,2vw,18px);margin:0;background:rgba(10,17,27,.96);border-bottom:1px solid rgba(148,163,184,.12)}
      .app>.hud>.brand,.app>.hud>.ticker{display:none!important}
      .app>.hud>.res{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0}
      .app>.hud>.res .rchip{min-width:0;padding:10px 12px;border-radius:9px}
      .app>.hud>.res .rchip .ri{display:none}
      .app>.hud>.top-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;margin:0;border-radius:9px}
      .app>.hud>.top-actions #fxBtn,.app>.hud>.top-actions #notifBtn,.app>.hud>.top-actions #diagBtn,.app>.hud>.top-actions #ecoReads,.app>.hud>.top-actions #ecoBtn,.app>.hud>.top-actions #ecoFullBtn,.app>.hud>.top-actions #limitsBtn{display:none!important}
      .app>.account-strip{display:flex;gap:8px 16px;flex-wrap:wrap;padding:8px clamp(12px,2vw,22px);font-size:10px}
      .app>.ea-strip{display:none!important}
      .app>.layout{width:min(100% - 28px,1500px);margin:14px auto 30px}
      .app>.layout>.nav{display:none!important}
      #view-overview{display:block!important;min-width:0}
      #view-overview>.arena,#view-overview>#integrityCard{display:none!important}
      #view-overview>.section-head:has(+.quests),#view-overview>#questBoard{display:none!important}
      #view-overview>#ovCalCard{display:none!important}
      #view-overview>.grid2:has(#trendBadgeWrap){grid-template-columns:minmax(0,1fr)!important}
      #view-overview>.grid2:has(#trendBadgeWrap)>.card:has(#trendBadgeWrap){display:none!important}
      #view-overview>.grid2:has(#liveMaxFLMetrics)>.card:has(#liveMaxFLMetrics){display:none!important}
      #view-overview>.grid2:has(#liveMaxFLMetrics){grid-template-columns:minmax(0,1fr)!important}
      #view-overview>.grid2:has(#performanceMetrics){display:none!important}
      #view-overview>.section-head:has([data-jump="positions"]),
      #view-overview>.table-card:has(#overviewPos){display:none!important}
      #view-overview>.section-head{margin:18px 0 10px!important}
      #view-overview>.section-head h2{font:650 15px/1.35 "DM Sans",system-ui,sans-serif;letter-spacing:.01em}
      #view-overview>.section-head p{font:400 11px/1.5 "DM Sans",system-ui,sans-serif;color:#8f9db1}
      #view-overview>.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
      #view-overview>.arena{margin-bottom:14px;min-width:0;overflow:hidden}
      #view-overview .card.panel{min-width:0;border-radius:12px}
      #view-overview .panel-title{gap:10px;flex-wrap:wrap}
      #view-overview .chart{min-width:0;max-width:100%;overflow:hidden}
      @media(max-width:900px){
        .app>.layout{width:calc(100% - 22px);margin:10px auto 22px}
        .app>.hud>.res{grid-template-columns:repeat(2,minmax(0,1fr))}
        .app>.hud>.top-actions{gap:6px}
        #view-overview>.kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      }
      @media(max-width:600px){
        .app>.layout{width:calc(100% - 16px);margin:8px auto 18px}
        #view-overview>.section-head{margin:14px 0 8px!important}
        #view-overview>.section-head h2{font-size:14px}
        #view-overview>.kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
        #view-overview>.arena{margin-bottom:10px;border-radius:11px}
        #view-overview .card.panel{padding:12px}
        #view-overview .panel-title h3{font-size:12px}
      }
    </style>`;
    output = output.replace("</head>", dashboardScope + "</head>");
    output = output.replace("Risk &amp; Sync Status", "Account Connection &amp; Sync");
  }

  // Tool alias berbagi runtime akun, tetapi tidak boleh membawa chrome Account Dashboard.
  // Sembunyikan HUD dan strip global untuk setiap alat mandiri; view yang diizinkan
  // tetap dirender dari runtime asli agar data, event, dan kalkulasi tidak diduplikasi.
  if (mod.pageKey === "akun" && mod.key !== "account-dashboard") {
    const standaloneToolView = `<style id="gb-standalone-tool-shell">
      .app>.hud,.app>.ea-strip,.app>.account-strip,.app>#diagBanner,.app>#alertsBox{display:none!important}
      .app>.layout{width:min(calc(100% - 28px),1500px);margin:14px auto 28px;display:block;min-width:0}
      .app>.layout>.nav{margin:0 0 14px;position:sticky;top:48px;z-index:30}
      .app>.layout>.stage,.app>.layout>.stage>main,.app>.layout>.stage>#content{display:block;width:100%;min-width:0;max-width:100%}
      .app>.layout>.view{min-width:0;width:100%;max-width:100%;padding:0}
      .app>.layout>.view.active{display:block}
      .app>.layout .section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0 10px}
      .app>.layout .section-head h2{margin:0;font:650 15px/1.35 "DM Sans",system-ui,sans-serif;letter-spacing:.01em}
      .app>.layout .section-head p{margin:4px 0 0;font:400 11px/1.55 "DM Sans",system-ui,sans-serif;color:#91a0b4}
      .app>.layout .card,.app>.layout .table-card{min-width:0;max-width:100%;border-radius:12px}
      .app>.layout .grid2,.app>.layout .grid3{min-width:0;gap:12px}
      .app>.layout .hero{min-height:0!important;margin:0 0 14px!important;padding:13px 15px!important;border-radius:11px!important}
      .app>.layout .hero-scene{display:none!important}
      .app>.layout .hero-info{position:static!important;max-width:100%}
      .app>.layout .hero-info>b{font:650 13px/1.3 "DM Sans",system-ui,sans-serif}
      .app>.layout .hero-info>span{font:400 10px/1.5 "DM Sans",system-ui,sans-serif}
      .app>.layout .ctl,.app>.layout .toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
      .app>.layout input,.app>.layout select,.app>.layout button{max-width:100%}
      .app>.layout .table-scroll{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain}
      .app>.layout canvas,.app>.layout svg{max-width:100%}
      @media(max-width:900px){
        .app>.layout{width:calc(100% - 22px);margin:10px auto 22px}
        .app>.layout .grid3{grid-template-columns:repeat(2,minmax(0,1fr))}
      }
      @media(max-width:760px){
        .app>.layout{width:calc(100% - 16px);margin:8px auto 18px}
        .app>.layout>.nav{top:42px;margin-bottom:10px}
        .app>.layout .grid2,.app>.layout .grid3{grid-template-columns:minmax(0,1fr)!important;gap:9px}
        .app>.layout .section-head{margin:14px 0 8px}
        .app>.layout .section-head h2{font-size:14px}
        .app>.layout .card,.app>.layout .table-card{border-radius:10px}
        .app>.layout .hero{padding:11px 12px!important;margin-bottom:10px!important}
        .app>.layout .ctl,.app>.layout .toolbar{align-items:stretch}
        .app>.layout .toolbar input,.app>.layout .toolbar select{flex:1 1 130px;min-width:0}
      }
      @media(max-width:420px){
        .app>.layout .grid3{grid-template-columns:minmax(0,1fr)!important}
        .app>.layout .section-head{align-items:flex-start}
      }
    </style>`;
    output = output.replace("</head>", standaloneToolView + "</head>");
  }
  // Polesan komposisi khusus alat mandiri. Hanya CSS; tidak menyentuh DOM,
  // handler, kalkulasi, sumber data, atau integrasi masing-masing modul.
  if (mod.key === "backtest" || mod.key === "qdom" || mod.key === "terminal") {
    const focusedToolPolish = `<style id="gb-focused-tool-polish">
      .app>.layout{width:min(calc(100% - 40px),1600px);margin:18px auto 34px}
      .app>.layout .card{border-color:rgba(148,163,184,.14);box-shadow:0 8px 26px rgba(0,0,0,.13)}
      .app>.layout .section-head{margin:8px 0 14px}
      .app>.layout .section-head h2{font-size:17px;letter-spacing:-.02em}
      .app>.layout .section-head p{max-width:900px;font-size:12px;line-height:1.65}
      /* Backtest: chart first, compact ticket beside it, grouped setup fields. */
      #view-backtest .bt-data{margin-bottom:14px}
      #view-backtest .bt-form-data{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
      #view-backtest .bt-form-data label{min-width:0}
      #view-backtest .bt-form-data .bt-src-bin,
      #view-backtest .bt-form-data .bt-src-csv{min-width:0}
      #view-backtest .bt-main{display:grid;grid-template-columns:minmax(0,1fr) minmax(290px,340px);align-items:start;gap:14px}
      #view-backtest #btCard{min-width:0}
      #view-backtest .bt-side,#view-backtest .bt-ticket{min-width:0}
      #view-backtest .table-card{overflow:hidden}
      #view-backtest .table-scroll{border-radius:9px}
      #view-backtest .panel-title{gap:10px;flex-wrap:wrap}
      /* Quantum DOM: two market workspaces remain equal and never squeeze each other. */
      #view-qdom .qd-dualwrap{display:flex;flex-direction:column;gap:14px;min-width:0}
      #view-qdom #qmcBar{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:14px;padding:14px 16px}
      #view-qdom .qmc-t small,#view-qdom .qs-t small{max-width:980px;line-height:1.55}
      #view-qdom .qmc-row{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}
      #view-qdom #qsPreset{padding:14px 16px}
      #view-qdom .qs-ph{display:grid;grid-template-columns:minmax(200px,1fr) minmax(300px,1.2fr) auto;align-items:center;gap:14px}
      #view-qdom .qs-pbtns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      #view-qdom #qsTop{padding:15px}
      #view-qdom .qs-h{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap}
      #view-qdom .qs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      #view-qdom .qd-duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:14px}
      #view-qdom .qd-inst{min-width:0;max-width:100%;overflow:hidden}
      #view-qdom .qd-head{padding:13px 14px}
      #view-qdom .qd-ctrls{gap:9px}
      #view-qdom .qd-cg{min-width:0}
      #view-qdom .qd-below{margin-top:12px}
      /* Terminal Chart: focused workspace shell; chart runtime and iframe source remain untouched. */
      #view-terminal{min-width:0}
      #view-terminal>.hero{
        display:flex;align-items:center;min-height:0!important;position:relative;overflow:hidden;
        padding:17px 20px!important;margin:0 0 14px!important;border:1px solid rgba(196,164,103,.18);
        border-radius:12px!important;background:linear-gradient(112deg,rgba(18,29,45,.98),rgba(12,19,30,.96) 62%,rgba(22,28,38,.96));
        box-shadow:inset 3px 0 0 rgba(198,164,101,.72),0 8px 24px rgba(0,0,0,.14)
      }
      #view-terminal>.hero:after{content:"";position:absolute;right:7%;top:-72px;width:210px;height:210px;border:1px solid rgba(198,164,101,.09);border-radius:50%;box-shadow:0 0 0 26px rgba(198,164,101,.025),0 0 0 54px rgba(198,164,101,.018);pointer-events:none}
      #view-terminal .hero-info{position:relative!important;z-index:1;max-width:850px!important}
      #view-terminal .hero-info>b{display:block;color:#e4c98e!important;font:700 12px/1.4 "DM Sans",system-ui,sans-serif;letter-spacing:.13em}
      #view-terminal .hero-info>span{display:block;margin-top:5px;color:#a9b6c8!important;font:400 11px/1.6 "DM Sans",system-ui,sans-serif}
      #view-terminal .hero-info>em{display:inline-flex;margin-top:9px;padding:4px 8px;border:1px solid rgba(198,164,101,.2);border-radius:5px;color:#c9ad77;font:600 9px/1.2 "JetBrains Mono",monospace;letter-spacing:.09em}
      #view-terminal>.card.panel{padding:0!important;overflow:hidden;border:1px solid rgba(148,163,184,.16);border-radius:13px;background:linear-gradient(180deg,rgba(16,25,38,.98),rgba(10,16,26,.98));box-shadow:0 12px 32px rgba(0,0,0,.2)}
      #view-terminal>.card.panel>div:first-child{min-height:58px;padding:11px 15px!important;border-bottom:1px solid rgba(148,163,184,.12)}
      #view-terminal>.card.panel>div:first-child b{font:700 11px/1.4 "DM Sans",system-ui,sans-serif;letter-spacing:.12em;color:#d7bd88!important}
      #view-terminal>.card.panel>div:first-child div{font:400 10px/1.5 "DM Sans",system-ui,sans-serif;color:#8796aa!important}
      #view-terminal #terminalReload{min-height:34px;padding:7px 11px;border:1px solid rgba(198,164,101,.25);border-radius:7px;background:rgba(198,164,101,.07);color:#ddc28e;font:600 10px/1.3 "DM Sans",system-ui,sans-serif;transition:background .15s,border-color .15s}
      #view-terminal #terminalReload:hover{background:rgba(198,164,101,.14);border-color:rgba(198,164,101,.45)}
      #view-terminal>.card.panel>div:nth-child(2){padding:0 10px 10px}
      #view-terminal iframe#terminalFrame{height:calc(100vh - 190px)!important;min-height:700px!important;border:1px solid rgba(148,163,184,.15)!important;border-radius:9px!important;background:#0b111b!important}
      #view-terminal #terminalOverlay{border:1px solid rgba(148,163,184,.12);font:600 10px/1.4 "DM Sans",system-ui,sans-serif;letter-spacing:.1em}
      @media(max-width:760px){
        #view-terminal>.hero{padding:13px 14px!important;margin-bottom:10px!important}
        #view-terminal .hero-info>b{font-size:11px}
        #view-terminal .hero-info>span{font-size:10px}
        #view-terminal>.card.panel>div:first-child{align-items:flex-start!important;padding:10px 11px!important}
        #view-terminal>.card.panel>div:first-child>div{max-width:calc(100% - 8px)}
        #view-terminal>.card.panel>div:nth-child(2){padding:0 6px 6px}
        #view-terminal iframe#terminalFrame{height:72vh!important;min-height:520px!important}
      }
      @media(max-width:420px){
        #view-terminal>.card.panel>div:first-child{gap:8px!important}
        #view-terminal #terminalReload{min-height:31px;padding:6px 8px;font-size:9px}
        #view-terminal iframe#terminalFrame{height:70vh!important;min-height:480px!important}
      }
      @media(max-width:1100px){
        .app>.layout{width:calc(100% - 28px)}
        #view-backtest .bt-main{grid-template-columns:minmax(0,1fr) 290px}
        #view-qdom .qs-ph{grid-template-columns:minmax(0,1fr) minmax(280px,1.2fr)}
        #view-qdom .qs-pmode{grid-column:1/-1;justify-self:end}
      }
      @media(max-width:760px){
        .app>.layout{width:calc(100% - 16px);margin:8px auto 20px}
        .app>.layout .section-head h2{font-size:15px}
        #view-backtest .bt-form-data{grid-template-columns:repeat(2,minmax(0,1fr))}
        #view-backtest .bt-main{grid-template-columns:minmax(0,1fr);gap:10px}
        #view-qdom #qmcBar{grid-template-columns:minmax(0,1fr);gap:10px}
        #view-qdom .qmc-row{justify-content:flex-start}
        #view-qdom .qs-ph{grid-template-columns:minmax(0,1fr);gap:10px}
        #view-qdom .qs-pmode{grid-column:auto;justify-self:start}
        #view-qdom .qs-grid,#view-qdom .qd-duo{grid-template-columns:minmax(0,1fr)}
        #view-qdom #qsTop{padding:11px}
        #view-terminal iframe#terminalFrame{height:72vh!important;min-height:520px!important}
      }
      @media(max-width:440px){
        #view-backtest .bt-form-data{grid-template-columns:minmax(0,1fr)}
        #view-qdom .qs-pbtns{grid-template-columns:minmax(0,1fr)}
        #view-qdom .qd-ctrls{gap:7px}
      }
    </style>`;
    output = output.replace("</head>", focusedToolPolish + "</head>");
  }
  // Konsistensi visual untuk seluruh alat yang memakai runtime akun bersama.
  // CSS dibatasi ke view alat; struktur, ID, event, dan data runtime tetap utuh.
  if (mod.pageKey === "akun" && mod.key !== "account-dashboard") {
    const accountToolPolish = `<style id="gb-account-tool-polish">
      .app>.layout .view .section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0 12px}
      .app>.layout .view .section-head h2{font:650 15px/1.35 "DM Sans",system-ui,sans-serif;letter-spacing:-.015em;color:#e7edf6}
      .app>.layout .view .section-head p{max-width:920px;font:400 11px/1.6 "DM Sans",system-ui,sans-serif;color:#91a0b4}
      .app>.layout .view .card,.app>.layout .view .table-card{border:1px solid rgba(148,163,184,.13);border-radius:12px;box-shadow:0 7px 22px rgba(0,0,0,.12);min-width:0}
      .app>.layout .view .panel-title{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
      .app>.layout .view .panel-title h3{font:650 12px/1.4 "DM Sans",system-ui,sans-serif;letter-spacing:.01em}
      .app>.layout .view .grid2,.app>.layout .view .grid3{gap:12px;min-width:0}
      .app>.layout .view .table-scroll{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;border-radius:9px}
      .app>.layout .view table{border-collapse:separate;border-spacing:0;min-width:620px}
      .app>.layout .view th{font:650 10px/1.4 "DM Sans",system-ui,sans-serif;letter-spacing:.035em;text-transform:uppercase;color:#91a0b4}
      .app>.layout .view td{font:500 11px/1.5 "DM Sans",system-ui,sans-serif}
      .app>.layout .view input,.app>.layout .view select,.app>.layout .view textarea{min-width:0;max-width:100%;font-family:"DM Sans",system-ui,sans-serif}
      .app>.layout .view button{font-family:"DM Sans",system-ui,sans-serif}
      .app>.layout .view .note{line-height:1.6}
      /* Desktop menengah: pertahankan dua kolom yang seimbang, bukan runtuh
         menjadi satu kolom panjang; grid tiga kartu turun menjadi dua. */
      @media(min-width:1001px) and (max-width:1280px){
        .app>.layout .view .grid2{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr)}
        .app>.layout .view .grid3{grid-template-columns:repeat(2,minmax(0,1fr))}
      }
      @media(min-width:1281px){
        .app>.layout .view .grid3{grid-template-columns:repeat(3,minmax(0,1fr))}
      }
      @media(min-width:1100px){
        .app>.layout .view .section-head h2{font-size:16px}
        .app>.layout .view .card,.app>.layout .view .table-card{border-radius:13px}
      }
      @media(max-width:760px){
        .app>.layout .view .section-head{margin:14px 0 9px;align-items:flex-start}
        .app>.layout .view .card,.app>.layout .view .table-card{border-radius:10px}
        .app>.layout .view .grid2,.app>.layout .view .grid3{gap:9px}
        .app>.layout .view table{min-width:560px}
      }
    </style>`;
    output = output.replace("</head>", accountToolPolish + "</head>");
  }
  // Memindahkan komponen overview ke alat pemiliknya. Node DOM asli dipindahkan
  // (bukan diduplikasi) agar ID, listener, dan updater runtime tetap terhubung.
  const relocationScripts: Record<string, string> = {
    "market-analysis": `(function(){
      function move(){
        var card=document.querySelector("#view-overview #trendBadgeWrap")?.closest(".card");
        var target=document.getElementById("view-mtf");
        var news=document.getElementById("newsInfoWrap");
        if(news)news.style.display="none";
        if(card&&target){
          var mtfCards=document.getElementById("mtfCards");
          if(mtfCards)mtfCards.after(card);else target.appendChild(card);
          var grid=card.parentElement;
          if(grid&&grid.classList.contains("grid2")&&!grid.children.length)grid.remove();
        }
      }
      if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",move,{once:true});else move();
    })();`,
    "economic-news": `(function(){
      function move(){
        var node=document.getElementById("newsInfoWrap");
        var target=document.getElementById("view-news");
        if(!node||!target||target.querySelector("#gb-news-context"))return;
        var card=document.createElement("div");
        card.id="gb-news-context";card.className="card panel";card.style.margin="0 0 12px";
        var head=document.createElement("div");head.className="panel-title";
        var title=document.createElement("h3");title.textContent="Market Context";
        head.appendChild(title);card.appendChild(head);
        node.style.marginTop="0";card.appendChild(node);
        var form=document.getElementById("newsForm")?.closest(".card");
        if(form)form.after(card);else target.appendChild(card);
        var heading=target.querySelector(".section-head h2");
        if(heading)heading.textContent="Event & Alert";
        var description=target.querySelector(".section-head p");
        if(description)description.textContent="Catat event tambahan yang perlu dipantau dan memicu alert. Kalender ekonomi MT5 tersedia pada tab Kalender.";
        var note=target.querySelector(".news-form")?.parentElement?.querySelector(".note");
        if(note)note.textContent="Kalender ekonomi utama tersedia pada tab Kalender. Gunakan form ini hanya untuk event tambahan seperti pidato, pengumuman lokal, atau agenda yang belum masuk feed MT5.";
      }
      if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",move,{once:true});else move();
    })();`,
    "risk-compliance": `(function(){
      function move(){
        var target=document.getElementById("view-risk");
        if(!target||target.querySelector("#gb-risk-live-extras"))return;
        var max=document.getElementById("liveMaxFLMetrics")?.closest(".card");
        var guard=document.getElementById("guardMini")?.closest(".card");
        if((max||guard)&&!target.querySelector("#gb-risk-live-extras")){
          var head=document.createElement("div");head.className="section-head";
          head.innerHTML="<div><h2>EA Guard &amp; Floating Exposure</h2><p>Konfigurasi floating loss dan status guard dari runtime EA.</p></div>";
          var grid=document.createElement("div");grid.id="gb-risk-live-extras";grid.className="grid2";
          if(max)grid.appendChild(max);if(guard)grid.appendChild(guard);
          target.appendChild(head);target.appendChild(grid);
        }
        var quest=document.getElementById("questBoard");
        var challenge=document.getElementById("view-challenge");
        var challengeHead=challenge?.querySelector(".section-head");
        if(quest&&challenge&&challengeHead&&!challenge.querySelector("#questBoard")){
          var wrap=document.createElement("div");wrap.className="card panel";wrap.style.margin="0 0 14px";
          var title=document.createElement("div");title.className="panel-title";
          var h=document.createElement("h3");h.textContent="Personal Account Milestones";
          var note=document.createElement("span");note.className="tag neutral";note.textContent="Bukan aturan prop firm";
          title.appendChild(h);title.appendChild(note);wrap.appendChild(title);wrap.appendChild(quest);
          challengeHead.after(wrap);
        }
      }
      if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",move,{once:true});else move();
    })();`,
    "performance": `(function(){
      function move(){
        var node=document.getElementById("performanceMetrics")?.closest(".card");
        var target=document.getElementById("view-analytics");
        var heading=target?.querySelector(".section-head");
        if(node&&target&&heading&&!target.querySelector("#performanceMetrics"))heading.after(node);
      }
      if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",move,{once:true});else move();
    })();`,

  };
  const relocation = relocationScripts[mod.key];
  if (relocation) output = output.replace("</body>", `<script id="gb-tool-content-relocation">${relocation}</script></body>`);

  const safeToolTitle = mod.title
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
  output = output.replace("&#127984; Dashboard Akun", safeToolTitle);

  if (mod.key === "signal-center") {
    const signalScope = `<script id="gb-signal-center-labels">
      (function(){
        function label(){
          var view=document.getElementById("view-sig");
          if(!view)return;
          var heads=view.querySelectorAll(".section-head");
          heads.forEach(function(section){
            var h=section.querySelector("h2");
            if(h&&h.textContent.trim()==="Level Kunci"){
              h.textContent="Level Konfluensi Sinyal";
              var p=section.querySelector("p");
              if(p)p.textContent="Level acuan yang dihitung EA sebagai konteks konfluensi, deteksi sweep, dan penalti bila level menghalangi setup. Untuk peta level pasar, VWAP, sesi, dan zona harga berbasis Binance, gunakan Market Analysis → Key Levels.";
            }
          });
        }
        if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",label,{once:true});else label();
      })();
    </script>`;
    output = output.replace("</body>", signalScope + "</body>");
  }

  if (mod.key === "economic-news") {
    const economicNewsView = `<style id="gb-economic-news-view">
      #view-overview{padding-top:0!important}
      #view-overview>*:not(#ovCalCard){display:none!important}
      #view-overview #ovCalCard{display:block!important;margin:0!important;width:100%;max-width:none;border:1px solid rgba(148,163,184,.16);border-radius:12px;background:rgba(13,20,31,.94);box-shadow:0 8px 24px rgba(0,0,0,.14)}
      #view-overview #ovCalCard>.panel-title{padding:13px 15px;border-bottom:1px solid rgba(148,163,184,.12)}
      #view-overview #ovCalCard>.panel-title h3{font:650 15px/1.35 "DM Sans",system-ui,sans-serif;color:#e8edf5}
      #view-overview #ovCalCard #calBody{padding:10px 12px}
      #view-news{padding-top:0!important}
      #view-news>.hero{display:none!important}
      #view-news>.section-head{margin:0 0 12px!important}
      #view-news>.card{margin:0!important}
      #view-news .news-form{display:grid;grid-template-columns:minmax(0,2fr) minmax(190px,1fr) minmax(110px,.7fr) minmax(120px,.8fr) auto;gap:8px;align-items:center}
      .layout>.nav{display:flex!important;position:sticky;top:48px;z-index:30}
      .layout>.nav .tab{min-width:112px}
      @media(max-width:760px){
        #view-overview #ovCalCard>.panel-title{padding:11px}
        #view-overview #ovCalCard #calBody{padding:8px}
        #view-news .news-form{grid-template-columns:1fr 1fr}
        #view-news .news-form>*{min-width:0;width:100%}
        .layout>.nav{top:42px}
        .layout>.nav .tab{min-width:auto}
      }
      @media(max-width:420px){#view-news .news-form{grid-template-columns:1fr}}
    </style>
    <script id="gb-economic-news-tabs">
      (function(){
        function label(){
          var a=document.querySelector('.nav .tab[data-view="overview"]');
          var b=document.querySelector('.nav .tab[data-view="news"]');
          if(a&&a.lastElementChild)a.lastElementChild.textContent="Kalender";
          if(b&&b.lastElementChild)b.lastElementChild.textContent="Event & Alert";
        }
        if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",label,{once:true});else label();
      })();
    </script>`;
    output = output.replace("</head>", economicNewsView + "</head>");
  }
  // Redesign visual lintas alat: hanya CSS dan scope, tanpa mengubah runtime/data.
  output = output.replace('<div class="app">', '<div class="app" data-gb-tool="' + mod.key + '">');
  const toolRedesign = `<style id="gb-tool-redesign">
    .app[data-gb-tool]{--gb-line:rgba(148,163,184,.15);--gb-muted:#91a0b4;color:#e7edf6;background:#0b1220;font-family:"DM Sans",Inter,system-ui,sans-serif}
    .app[data-gb-tool] .layout{width:min(calc(100% - 36px),1480px);margin:16px auto 34px;min-width:0}
    .app[data-gb-tool] .stage,.app[data-gb-tool] #content,.app[data-gb-tool] .view{min-width:0;max-width:100%}
    /* RootLayout owns the global footer; hide the legacy footer inside the iframe. */
    .app[data-gb-tool]>.footer{display:none!important}
    .app[data-gb-tool] .gbx-bar{min-height:46px;padding:6px clamp(12px,2vw,24px);background:rgba(9,16,27,.98);border-bottom:1px solid var(--gb-line);box-shadow:0 5px 18px rgba(0,0,0,.16)}
    .app[data-gb-tool] .gbx-bar b{font:650 12px/1.2 "DM Sans",system-ui,sans-serif;letter-spacing:.07em;color:#e9edf4}
    .app[data-gb-tool] .gbx-bar a{border-radius:7px;border-color:var(--gb-line);background:#111c2b;color:#b8c5d6;font:600 11px/1 "DM Sans",system-ui,sans-serif}
    .app[data-gb-tool] .gbx-bar a:hover{border-color:rgba(214,177,95,.4);color:#e8d19b;background:rgba(214,177,95,.06)}
    .app[data-gb-tool] .hero{min-height:0!important;margin:0 0 16px!important;padding:14px 17px!important;border:1px solid var(--gb-line)!important;border-radius:11px!important;background:linear-gradient(115deg,rgba(20,33,50,.98),rgba(13,22,35,.96))!important;box-shadow:none!important;overflow:hidden}
    .app[data-gb-tool] .hero-scene{display:none!important}
    .app[data-gb-tool] .hero-info{position:static!important;max-width:100%!important}
    .app[data-gb-tool] .hero-info>b{font:700 13px/1.35 "DM Sans",system-ui,sans-serif!important;letter-spacing:.09em;color:#e4c47e!important}
    .app[data-gb-tool] .hero-info>span{display:block;margin-top:4px;font:400 11px/1.55 "DM Sans",system-ui,sans-serif!important;color:#9eacc0!important}
    .app[data-gb-tool] .hero-info>em{font:500 9px/1.4 "JetBrains Mono",monospace!important;color:#72839b!important}
    .app[data-gb-tool] .section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:19px 0 10px!important}
    .app[data-gb-tool] .section-head h2{margin:0;font:650 15px/1.35 "DM Sans",system-ui,sans-serif!important;letter-spacing:.005em;color:#e5ebf4}
    .app[data-gb-tool] .section-head p{max-width:820px;margin:4px 0 0;font:400 11px/1.55 "DM Sans",system-ui,sans-serif!important;color:var(--gb-muted)}
    .app[data-gb-tool] .card,.app[data-gb-tool] .table-card,.app[data-gb-tool] .panel{min-width:0;max-width:100%;border:1px solid var(--gb-line);border-radius:11px;background:linear-gradient(155deg,rgba(18,29,44,.98),rgba(13,22,35,.98));box-shadow:0 7px 20px rgba(0,0,0,.10)}
    .app[data-gb-tool] .panel-title{display:flex;align-items:center;justify-content:space-between;gap:9px;flex-wrap:wrap}
    .app[data-gb-tool] .panel-title h3{margin:0;font:650 12px/1.4 "DM Sans",system-ui,sans-serif;color:#dce5f1}
    .app[data-gb-tool] .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;min-width:0}
    .app[data-gb-tool] .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px;min-width:0}
    .app[data-gb-tool] .ctl,.app[data-gb-tool] .toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
    .app[data-gb-tool] input:not([type=checkbox]):not([type=radio]),.app[data-gb-tool] select,.app[data-gb-tool] textarea{min-width:0;max-width:100%;border-color:rgba(148,163,184,.2);border-radius:7px;background:#0b1523;color:#e1e9f4;font:400 11px "DM Sans",system-ui,sans-serif}
    .app[data-gb-tool] button.btn{min-height:32px;padding:7px 10px;border-radius:7px;font:600 10px/1.2 "DM Sans",system-ui,sans-serif;box-shadow:none}
    .app[data-gb-tool] button.btn.primary{background:#b99550;border-color:#b99550;color:#101722}
    .app[data-gb-tool] button.btn.ghost{background:rgba(148,163,184,.06);border-color:var(--gb-line);color:#b9c7d8}
    .app[data-gb-tool] button.btn:focus-visible,.app[data-gb-tool] input:focus-visible,.app[data-gb-tool] select:focus-visible{outline:2px solid rgba(214,177,95,.65);outline-offset:2px}
    .app[data-gb-tool] .table-scroll,.app[data-gb-tool] .table-wrap{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain}
    .app[data-gb-tool] table{width:100%;border-collapse:separate;border-spacing:0;font-size:10px}
    .app[data-gb-tool] th{position:sticky;top:0;background:#111d2c;color:#9eacc0;font:650 9px/1.3 "DM Sans",system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase}
    .app[data-gb-tool] td{color:#d5deea;font-size:10px}
    .app[data-gb-tool] canvas,.app[data-gb-tool] svg,.app[data-gb-tool] iframe{max-width:100%}
    .app[data-gb-tool] .note{color:#8fa0b6;font-size:10px;line-height:1.55}
    .app[data-gb-tool] .nav{scrollbar-width:thin;scrollbar-color:#39485d transparent}
    .app[data-gb-tool] .nav .tab{min-height:34px}
    .app[data-gb-tool] .stat-grid,.app[data-gb-tool] .pgrid,.app[data-gb-tool] .intel-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px;min-width:0}
    .app[data-gb-tool] .table-card{overflow:hidden}
    .app[data-gb-tool] .table-card .table-scroll{width:100%;overflow-x:auto;overscroll-behavior-x:contain}
    .app[data-gb-tool] table th,.app[data-gb-tool] table td{padding:9px 11px;border-bottom:1px solid rgba(148,163,184,.09);white-space:nowrap}
    .app[data-gb-tool] table tbody tr:hover{background:rgba(148,163,184,.045)}
    .app[data-gb-tool="trade-management"] #positionsTable,
    .app[data-gb-tool="trade-management"] #ordersTable,
    .app[data-gb-tool="trade-management"] #historyTable{min-width:760px}
    .app[data-gb-tool="account-manager"] #accountsTable{min-width:680px}
    .app[data-gb-tool="trade-management"] .toolbar input.search,
    .app[data-gb-tool="trade-management"] .toolbar select{min-height:34px}
    .app[data-gb-tool="trade-management"] #view-control .toolbar{gap:8px}
    .app[data-gb-tool="risk-compliance"] .limit-box{padding:14px}
    .app[data-gb-tool="risk-compliance"] .riskbar{height:7px;border-radius:99px;overflow:hidden}
    .app[data-gb-tool="performance"] .chart{min-width:0;max-width:100%;overflow:hidden}
    .app[data-gb-tool="command-intel"] .section-head{scroll-margin-top:70px}
    .app[data-gb-tool="share-center"] .trp-grid{min-width:0;gap:12px}
    .app[data-gb-tool="economic-news"] .cal-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .app[data-gb-tool="market-analysis"] .mtf-cards{min-width:0}
    .app[data-gb-tool="market-analysis"] .mtf-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
    .app[data-gb-tool="signal-center"] .sig-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:9px}
    .app[data-gb-tool="signal-center"] .sig-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}
    .app[data-gb-tool="risk-compliance"] #view-risk>.grid3{grid-template-columns:repeat(3,minmax(0,1fr))}
    .app[data-gb-tool="risk-compliance"] #view-risk .grid2{align-items:stretch}
    .app[data-gb-tool="performance"] .stat-grid{grid-template-columns:repeat(auto-fit,minmax(145px,1fr))}
    .app[data-gb-tool="performance"] #view-calendar .cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}
    .app[data-gb-tool="account-manager"] #accountInfo{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}
    .app[data-gb-tool="command-intel"] .intel-grid{grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}
    .app[data-gb-tool="share-center"] #view-share>.card .pgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px}
    .app[data-gb-tool="share-center"] #view-share .trp-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
    .app[data-gb-tool="backtest"] .bt-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));align-items:end}
    .app[data-gb-tool="qdom"] .qs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
    .app[data-gb-tool="qdom"] .qd-duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
    .app[data-gb-tool="trade-management"] #view-control .grid2,.app[data-gb-tool="trade-management"] #view-control .grid3{align-items:stretch}
    .app[data-gb-tool="trade-management"] #view-positions,.app[data-gb-tool="trade-management"] #view-orders,.app[data-gb-tool="trade-management"] #view-history{overflow:hidden}
    .app[data-gb-tool="performance"] #view-calendar .cal-grid{min-width:0}
    .app[data-gb-tool="market-analysis"] #view-kl canvas,.app[data-gb-tool="market-analysis"] #view-liq canvas{display:block;width:100%;max-width:100%}
    .app[data-gb-tool="signal-center"] .sig-tools{display:grid;gap:10px}
    .app[data-gb-tool="signal-center"] .sig-cards{min-width:0}
    .app[data-gb-tool="economic-news"] #view-overview #calBody{min-width:0}
    /* Terminal Chart: editorial workspace shell around the existing embedded terminal. */
    .app[data-gb-tool="terminal"] #view-terminal{display:block;min-width:0}
    .app[data-gb-tool="terminal"] #view-terminal>.hero{display:flex;align-items:center;min-height:0!important;margin:0 0 14px!important;padding:18px 20px!important;border:1px solid rgba(148,163,184,.16)!important;border-left:2px solid #b99550!important;border-radius:12px!important;background:linear-gradient(110deg,#142238 0%,#101a2a 58%,#0d1725 100%)!important}
    .app[data-gb-tool="terminal"] #view-terminal>.hero .hero-info>b{font-size:14px!important;letter-spacing:.11em!important}
    .app[data-gb-tool="terminal"] #view-terminal>.hero .hero-info>span{max-width:850px;font-size:11px!important;line-height:1.65!important}
    .app[data-gb-tool="terminal"] #view-terminal>.card.panel{padding:0!important;overflow:hidden;border:1px solid rgba(148,163,184,.18)!important;border-radius:13px!important;background:#0b1421!important;box-shadow:0 14px 36px rgba(0,0,0,.2)!important}
    .app[data-gb-tool="terminal"] #view-terminal>.card.panel>div:first-child{min-height:58px;padding:11px 16px 10px!important;border-bottom:1px solid rgba(148,163,184,.12)}
    .app[data-gb-tool="terminal"] #view-terminal>.card.panel>div:first-child b{font:700 11px/1.3 "DM Sans",system-ui,sans-serif!important;letter-spacing:.13em!important;color:#e4c47e!important}
    .app[data-gb-tool="terminal"] #view-terminal>.card.panel>div:first-child div{font:400 10px/1.5 "DM Sans",system-ui,sans-serif!important;color:#8798ae!important}
    .app[data-gb-tool="terminal"] #view-terminal #terminalReload{min-height:32px;padding:7px 11px;border:1px solid rgba(148,163,184,.2);border-radius:7px;background:rgba(148,163,184,.06);color:#c3cede;font:600 10px/1.2 "DM Sans",system-ui,sans-serif}
    .app[data-gb-tool="terminal"] #view-terminal #terminalReload:hover{border-color:rgba(214,177,95,.4);color:#ead39d;background:rgba(214,177,95,.07)}
    .app[data-gb-tool="terminal"] #view-terminal>.card.panel>div:nth-child(2){padding:10px!important;background:#080f19}
    .app[data-gb-tool="terminal"] #terminalFrame{display:block;width:100%;height:min(78vh,940px)!important;min-height:680px!important;border:1px solid rgba(148,163,184,.13)!important;border-radius:9px!important;background:#080f19!important}
    .app[data-gb-tool="terminal"] #terminalOverlay{font:600 10px/1.4 "DM Sans",system-ui,sans-serif!important;letter-spacing:.12em!important;color:#a9b6c8!important}
    @media(max-width:760px){
      .app[data-gb-tool="terminal"] #view-terminal>.hero{padding:13px 14px!important;margin-bottom:10px!important}
      .app[data-gb-tool="terminal"] #view-terminal>.card.panel>div:first-child{align-items:flex-start!important;padding:10px 11px!important}
      .app[data-gb-tool="terminal"] #view-terminal>.card.panel>div:first-child>div{min-width:0;flex:1}
      .app[data-gb-tool="terminal"] #view-terminal>.card.panel>div:nth-child(2){padding:6px!important}
      .app[data-gb-tool="terminal"] #terminalFrame{height:74vh!important;min-height:560px!important;border-radius:7px!important}
    }
    .app[data-gb-tool="backtest"] .bt-main{min-width:0;gap:12px}
    .app[data-gb-tool="backtest"] .bt-data,.app[data-gb-tool="backtest"] .btx-card{border-radius:11px}
    .app[data-gb-tool="backtest"] .bt-form{gap:9px}
    .app[data-gb-tool="backtest"] .btx-ctl{gap:7px}
    .app[data-gb-tool="backtest"] .btx-grp{min-width:0}
    .app[data-gb-tool="qdom"] .qd-dualwrap,.app[data-gb-tool="qdom"] .qs-grid,.app[data-gb-tool="qdom"] .qd-duo{min-width:0;gap:12px}
    @media(max-width:1000px){.app[data-gb-tool] .layout{width:calc(100% - 24px);margin:12px auto 26px}.app[data-gb-tool] .grid3{grid-template-columns:repeat(2,minmax(0,1fr))}.app[data-gb-tool="qdom"] .qd-duo{grid-template-columns:minmax(0,1fr)!important}}
    @media(max-width:760px){
      .app[data-gb-tool] .layout{width:calc(100% - 16px);margin:9px auto 20px}
      .app[data-gb-tool] .hero{margin-bottom:11px!important;padding:11px 12px!important}
      .app[data-gb-tool] .hero-info>b{font-size:12px!important}
      .app[data-gb-tool] .hero-info>span{font-size:10px!important}
      .app[data-gb-tool] .section-head{align-items:flex-start;margin:14px 0 8px!important}
      .app[data-gb-tool] .section-head h2{font-size:13px!important}
      .app[data-gb-tool] .section-head p{font-size:10px!important}
      .app[data-gb-tool] .grid2,.app[data-gb-tool] .grid3{grid-template-columns:minmax(0,1fr)!important;gap:9px}
      .app[data-gb-tool] .card,.app[data-gb-tool] .table-card,.app[data-gb-tool] .panel{border-radius:9px}
      .app[data-gb-tool] .panel-title h3{font-size:11px}
      .app[data-gb-tool] .ctl,.app[data-gb-tool] .toolbar{align-items:stretch}
      .app[data-gb-tool] .ctl input,.app[data-gb-tool] .ctl select,.app[data-gb-tool] .toolbar input,.app[data-gb-tool] .toolbar select{flex:1 1 125px}
      .app[data-gb-tool] .nav{gap:3px;padding:5px;margin:7px 0 10px}
      .app[data-gb-tool] .nav .tab{min-height:31px;padding:6px 8px;font-size:10px}
      .app[data-gb-tool="terminal"] #terminalFrame{height:72vh!important;min-height:520px!important}
      .app[data-gb-tool="backtest"] .bt-main{display:flex;flex-direction:column}
      .app[data-gb-tool="backtest"] .btx-ctl{align-items:flex-start}
      .app[data-gb-tool="qdom"] .qs-grid{grid-template-columns:minmax(0,1fr)!important}
      .app[data-gb-tool="risk-compliance"] #view-risk>.grid3{grid-template-columns:minmax(0,1fr)!important}
      .app[data-gb-tool="share-center"] #view-share .trp-grid{grid-template-columns:minmax(0,1fr)}
      .app[data-gb-tool="qdom"] .qd-duo{grid-template-columns:minmax(0,1fr)!important}
    }
    @media(max-width:420px){.app[data-gb-tool] .layout{width:calc(100% - 12px)}.app[data-gb-tool] .gbx-bar{padding-inline:7px;gap:5px}.app[data-gb-tool] .gbx-bar b{font-size:10px;max-width:44vw;overflow:hidden;text-overflow:ellipsis}.app[data-gb-tool] .gbx-bar a{padding:5px 7px;font-size:9px}.app[data-gb-tool] .section-head{gap:6px}.app[data-gb-tool] button.btn{min-height:30px;padding:6px 8px;font-size:9px}.app[data-gb-tool="terminal"] #terminalFrame{min-height:480px}}
  </style>`;
  output = output.replace("</head>", toolRedesign + "</head>");

  // Account Dashboard editorial pass: presentation-only CSS. Keep every runtime
  // node, ID, listener, data source, and calculation in the original account HTML.
  if (mod.key === "account-dashboard") {
    const accountDashboardPolish = `<style id="gb-account-dashboard-editorial">
      .app[data-gb-tool="account-dashboard"]>.hud{
        gap:9px;padding:10px clamp(12px,2vw,22px);
        background:linear-gradient(180deg,#101a29 0%,#0c1522 100%);
        border-bottom:1px solid rgba(148,163,184,.14)
      }
      .app[data-gb-tool="account-dashboard"]>.hud>.res{display:none!important}
      .app[data-gb-tool="account-dashboard"]>.hud>.top-actions{
        min-height:42px;padding:7px 9px;border:1px solid rgba(148,163,184,.14);
        border-radius:9px;background:rgba(17,28,43,.82)
      }
      .app[data-gb-tool="account-dashboard"]>.hud>.top-actions .status{gap:9px}
      .app[data-gb-tool="account-dashboard"]>.hud>.top-actions .status b{
        color:#e8edf5;font:650 11px/1.3 "DM Sans",system-ui,sans-serif
      }
      .app[data-gb-tool="account-dashboard"]>.hud>.top-actions .status small{
        color:#91a0b4;font:400 10px/1.4 "DM Sans",system-ui,sans-serif
      }
      .app[data-gb-tool="account-dashboard"]>.account-strip{
        display:flex;align-items:center;gap:7px 18px;padding:9px clamp(14px,2vw,24px);
        background:#0d1725;border-bottom:1px solid rgba(148,163,184,.10);
        color:#8798ae;font:500 10px/1.45 "DM Sans",system-ui,sans-serif
      }
      .app[data-gb-tool="account-dashboard"]>.account-strip span{display:inline-flex;gap:5px;align-items:baseline}
      .app[data-gb-tool="account-dashboard"]>.account-strip b{color:#d5deea;font-weight:600}
      .app[data-gb-tool="account-dashboard"] .layout{width:min(calc(100% - 40px),1320px);margin:20px auto 42px}
      .app[data-gb-tool="account-dashboard"] #view-overview>.section-head{margin:18px 0 11px!important}
      .app[data-gb-tool="account-dashboard"] #view-overview>.section-head h2{
        color:#e8edf5;font:650 16px/1.35 "DM Sans",system-ui,sans-serif;letter-spacing:-.02em
      }
      .app[data-gb-tool="account-dashboard"] #view-overview>.section-head p{
        color:#91a0b4;font:400 11px/1.55 "DM Sans",system-ui,sans-serif
      }
      .app[data-gb-tool="account-dashboard"] #accountKpis{
        display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px
      }
      .app[data-gb-tool="account-dashboard"] #accountKpis>.kpi{
        display:grid;gap:7px;min-width:0;padding:15px 16px;
        border:1px solid rgba(148,163,184,.14);border-radius:11px;
        background:linear-gradient(145deg,#142237 0%,#101b2b 100%);
        box-shadow:0 8px 22px rgba(0,0,0,.12)
      }
      .app[data-gb-tool="account-dashboard"] #accountKpis>.kpi .label{
        color:#91a0b4;font:600 10px/1.35 "DM Sans",system-ui,sans-serif;letter-spacing:.045em
      }
      .app[data-gb-tool="account-dashboard"] #accountKpis>.kpi .value{
        color:#e8edf5;font:650 clamp(17px,1.7vw,23px)/1.2 "JetBrains Mono",monospace;
        overflow-wrap:anywhere;font-variant-numeric:tabular-nums
      }
      .app[data-gb-tool="account-dashboard"] #accountKpis>.kpi .sub{
        color:#8191a7;font:400 10px/1.45 "DM Sans",system-ui,sans-serif
      }
      .app[data-gb-tool="account-dashboard"] #view-overview>.grid2:has(#equityChart){margin-top:14px!important}
      .app[data-gb-tool="account-dashboard"] #view-overview #equityChart{
        min-height:250px;max-height:390px;overflow:hidden
      }
      .app[data-gb-tool="account-dashboard"] #view-overview .card.panel{
        padding:15px;border-color:rgba(148,163,184,.14);
        background:linear-gradient(155deg,#142237 0%,#101a29 100%)
      }
      .app[data-gb-tool="account-dashboard"] #view-overview .panel-title{
        padding-bottom:10px;border-bottom:1px solid rgba(148,163,184,.10)
      }
      .app[data-gb-tool="account-dashboard"] #view-overview .panel-title h3{
        color:#dfe7f2;font:650 11px/1.4 "DM Sans",system-ui,sans-serif
      }
      .app[data-gb-tool="account-dashboard"] #view-overview .rng button{
        min-width:35px;min-height:27px;border-radius:6px;
        border:1px solid rgba(148,163,184,.16);background:#0c1725;color:#9eacc0;
        font:600 9px/1 "DM Sans",system-ui,sans-serif
      }
      .app[data-gb-tool="account-dashboard"] #view-overview .rng button.active{
        color:#e5c77f;border-color:rgba(197,164,109,.38);background:rgba(197,164,109,.10)
      }
      @media(max-width:760px){
        .app[data-gb-tool="account-dashboard"]>.hud{padding:8px 10px}
        .app[data-gb-tool="account-dashboard"]>.account-strip{gap:6px 12px;padding:8px 11px}
        .app[data-gb-tool="account-dashboard"]>.account-strip span{font-size:9px}
        .app[data-gb-tool="account-dashboard"] .layout{width:calc(100% - 20px);margin:13px auto 26px}
        .app[data-gb-tool="account-dashboard"] #accountKpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
        .app[data-gb-tool="account-dashboard"] #accountKpis>.kpi{padding:12px;gap:6px}
        .app[data-gb-tool="account-dashboard"] #accountKpis>.kpi .value{font-size:16px}
        .app[data-gb-tool="account-dashboard"] #view-overview #equityChart{min-height:210px}
        .app[data-gb-tool="account-dashboard"] #view-overview .card.panel{padding:11px}
      }
      @media(max-width:390px){
        .app[data-gb-tool="account-dashboard"] #accountKpis>.kpi .value{font-size:14px}
      }
    </style>`;
    output = output.replace("</head>", accountDashboardPolish + "</head>");

    const accountDashboardLayoutFix = `<style id="gb-account-dashboard-layout-fix">
      html,body{min-width:320px;background:#0b1220!important}
      body:has(.app[data-gb-tool="account-dashboard"]),
      body:has(.app[data-gb-tool="account-dashboard"]) .world,
      .app[data-gb-tool="account-dashboard"]{
        background:#0b1220!important;background-image:none!important
      }
      .app[data-gb-tool="account-dashboard"]{
        display:block!important;width:100%!important;max-width:none!important;
        min-width:0!important;margin:0!important;padding:0!important;overflow:visible!important
      }
      .app[data-gb-tool="account-dashboard"]>.layout{
        display:block!important;position:relative!important;
        width:min(calc(100% - 48px),1380px)!important;max-width:1380px!important;
        min-width:0!important;margin:22px auto 48px!important;padding:0!important
      }
      .app[data-gb-tool="account-dashboard"]>.layout>.nav{display:none!important}
      .app[data-gb-tool="account-dashboard"]>.layout>.stage{
        display:block!important;width:100%!important;max-width:none!important;
        min-width:0!important;margin:0!important;padding:0!important
      }
      .app[data-gb-tool="account-dashboard"] #content,
      .app[data-gb-tool="account-dashboard"] #view-overview{
        display:block!important;width:100%!important;max-width:none!important;
        min-width:0!important;margin:0!important;padding:0!important
      }
      .app[data-gb-tool="account-dashboard"] #view-overview>*{
        box-sizing:border-box;min-width:0;max-width:100%
      }
      .app[data-gb-tool="account-dashboard"] #view-overview>.grid2{
        display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;
        align-items:stretch!important;width:100%!important;gap:14px!important
      }
      .app[data-gb-tool="account-dashboard"] #view-overview>.grid2>.card,
      .app[data-gb-tool="account-dashboard"] #view-overview>.card.panel{
        width:100%!important;min-width:0!important;max-width:none!important
      }
      .app[data-gb-tool="account-dashboard"] #view-overview #accountKpis{
        width:100%!important;grid-template-columns:repeat(3,minmax(0,1fr))!important
      }
      .app[data-gb-tool="account-dashboard"] #view-overview #liveSyncMetrics,
      .app[data-gb-tool="account-dashboard"] #view-overview #liveMaxFLMetrics{
        display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px
      }
      .app[data-gb-tool="account-dashboard"] #view-overview .arena{
        width:100%!important;max-width:none!important;min-height:210px!important
      }
      .app[data-gb-tool="account-dashboard"] .ea-strip,
      .app[data-gb-tool="account-dashboard"] .account-strip,
      .app[data-gb-tool="account-dashboard"] #diagBanner,
      .app[data-gb-tool="account-dashboard"] #alertsBox{
        width:min(calc(100% - 48px),1380px)!important;max-width:1380px!important;
        margin-left:auto!important;margin-right:auto!important;box-sizing:border-box
      }
      @media(max-width:760px){
        .app[data-gb-tool="account-dashboard"]>.layout{width:calc(100% - 24px)!important;margin:14px auto 30px!important}
        .app[data-gb-tool="account-dashboard"] #view-overview>.grid2{grid-template-columns:minmax(0,1fr)!important}
        .app[data-gb-tool="account-dashboard"] #view-overview #accountKpis{grid-template-columns:repeat(2,minmax(0,1fr))!important}
        .app[data-gb-tool="account-dashboard"] .ea-strip,
        .app[data-gb-tool="account-dashboard"] .account-strip,
        .app[data-gb-tool="account-dashboard"] #diagBanner,
        .app[data-gb-tool="account-dashboard"] #alertsBox{width:calc(100% - 24px)!important}
      }
    </style>`;
    output = output.replace("</head>", accountDashboardLayoutFix + "</head>");
  }


  // Terminal Chart inner workspace: inject presentation-only overrides into its
  // same-origin srcdoc after each reload/theme refresh. No terminal logic or data
  // integrations are modified.
  if (mod.key === "terminal") {
    const terminalInnerPolish = `<script id="gb-terminal-inner-polish">
      (function(){
        var frame=document.getElementById("terminalFrame");
        if(!frame)return;
        var css=\`
          :root{--void:#0b111b!important;--surface-0:#101827!important;--surface-1:#141e2d!important;--surface-2:#182437!important;--surface-3:#202e42!important;--p-bright:#d8bd82!important;--p-mid:#c9ad77!important;--p-dim:#9b8357!important;--p-mute:#4b4437!important;--p-ghost:rgba(201,173,119,.10)!important;--amber:#d6ad68!important;--amber-ghost:rgba(214,173,104,.12)!important;--cyan:#82aebe!important;--cyan-ghost:rgba(130,174,190,.10)!important;--grid-bright:rgba(148,163,184,.18)!important;--grid-dim:rgba(148,163,184,.09)!important;--grid-mute:rgba(148,163,184,.045)!important;--txt-0:#e7edf5!important;--txt-1:#c2ccda!important;--txt-2:#91a0b4!important;--txt-3:#718096!important}
          html,body{background:#0b111b!important;color:#e7edf5!important;font-family:Inter,"DM Sans",system-ui,sans-serif!important}
          body{padding:0 0 18px!important}
          body:before,body:after{display:none!important}
          .terminal-header{position:sticky!important;top:0!important;z-index:80!important;background:rgba(13,20,32,.96)!important;border-bottom:1px solid rgba(148,163,184,.14)!important;box-shadow:0 8px 24px rgba(0,0,0,.16)!important;backdrop-filter:blur(14px)}
          .header-bar{min-height:58px!important;padding:8px clamp(12px,2vw,24px)!important;gap:12px!important;display:flex!important;align-items:center!important;flex-wrap:wrap!important}
          .header-cell{min-height:32px!important;gap:7px!important}
          .header-cell:first-child{min-width:170px!important}
          .ticker-wrap{border-top:1px solid rgba(148,163,184,.08)!important;background:rgba(9,15,25,.82)!important}
          #mainGrid{width:min(100% - 36px,1600px)!important;max-width:1600px!important;margin:18px auto 26px!important;display:grid!important;grid-template-columns:minmax(0,1fr) minmax(280px,340px)!important;gap:16px!important;align-items:start!important}
          #contentCol{min-width:0!important}
          #sidebar{min-width:0!important}
          .sec-header{display:flex!important;align-items:center!important;gap:10px!important;margin:8px 0 13px!important;padding:0 1px!important}
          .sec-id{color:#c8aa70!important;font:600 10px/1 "JetBrains Mono",monospace!important;letter-spacing:.1em!important}
          .sec-title{color:#e3eaf3!important;font:650 13px/1.35 Inter,"DM Sans",sans-serif!important;letter-spacing:.015em!important}
          .sec-line{height:1px!important;background:linear-gradient(90deg,rgba(148,163,184,.22),transparent)!important}
          .panel,.chart-wrap,.asset-card{background:linear-gradient(180deg,#151f2e,#111a28)!important;border:1px solid rgba(148,163,184,.14)!important;border-radius:12px!important;box-shadow:0 8px 24px rgba(0,0,0,.14)!important}
          .panel:before,.panel:after{display:none!important}
          .panel-header{background:#182437!important;border-bottom:1px solid rgba(148,163,184,.12)!important}
          .asset-card{overflow:hidden!important}
          .asset-card-inner{padding:15px!important}
          .status-bar{height:2px!important;opacity:.8!important}
          .t-btn,.t-tab,.q-link{border-radius:7px!important;box-shadow:none!important}
          .t-btn{background:rgba(148,163,184,.06)!important;border:1px solid rgba(148,163,184,.18)!important;color:#c6d0de!important;font:600 10px/1.3 Inter,"DM Sans",sans-serif!important;letter-spacing:.035em!important}
          .t-btn:hover{background:rgba(214,177,104,.10)!important;border-color:rgba(214,177,104,.36)!important;color:#e5cd9b!important}
          .t-tab.active{background:rgba(214,177,104,.10)!important;border-color:rgba(214,177,104,.30)!important;color:#e4c98f!important}
          .t-input,.t-select,textarea{background:#0e1724!important;border:1px solid rgba(148,163,184,.2)!important;border-radius:7px!important;color:#e7edf5!important}
          .t-input:focus,.t-select:focus,textarea:focus{outline:none!important;border-color:rgba(214,177,104,.55)!important;box-shadow:0 0 0 3px rgba(214,177,104,.08)!important}
          .t-table thead tr,.t-table thead th{background:#182437!important;color:#aab7c8!important}
          .t-table tbody tr{border-color:rgba(148,163,184,.10)!important}
          .t-table tbody tr:hover{background:rgba(148,163,184,.055)!important}
          .macro-cheatsheet{background:rgba(214,177,104,.055)!important;border:1px solid rgba(214,177,104,.2)!important;border-radius:8px!important}
          .mobile-nav{background:rgba(13,20,32,.97)!important;border-top:1px solid rgba(148,163,184,.18)!important;backdrop-filter:blur(14px)}
          .mobile-nav-btn{font:600 8px/1.2 Inter,"DM Sans",sans-serif!important;letter-spacing:.06em!important}
          .mobile-nav-btn:hover,.mobile-nav-btn:active{color:#e4c98f!important}
          .modern-chat-modal{border:1px solid rgba(148,163,184,.18)!important;border-radius:14px!important}
          .modern-chat-fab{background:#c6a66b!important;color:#16130d!important}
          .prompt-chip{border-radius:7px!important}
          .tradingview-widget-container{border-radius:8px!important;overflow:hidden}
          ::-webkit-scrollbar{width:7px;height:7px}
          ::-webkit-scrollbar-track{background:transparent}
          ::-webkit-scrollbar-thumb{background:rgba(148,163,184,.24);border-radius:8px}
          @media(max-width:1100px){#mainGrid{grid-template-columns:minmax(0,1fr) 290px!important;gap:12px!important;width:calc(100% - 28px)!important}}
          @media(max-width:767px){
            #mainGrid{display:flex!important;flex-direction:column!important;width:calc(100% - 20px)!important;margin:12px auto 18px!important;gap:14px!important}
            #contentCol,#sidebar{width:100%!important;max-width:100%!important}
            .header-bar{min-height:52px!important;padding:7px 10px!important;gap:7px!important}
            .header-cell:first-child{min-width:125px!important}
            .header-cell{gap:5px!important}
            .asset-card-inner{padding:12px!important}
            .sec-header{margin:5px 0 10px!important}
            .mobile-nav{height:52px!important}
            body{padding-bottom:58px!important}
          }
          @media(max-width:480px){
            #mainGrid{width:calc(100% - 14px)!important;margin:9px auto 14px!important}
            .header-bar{gap:5px!important}
            .header-cell:first-child{min-width:110px!important}
            .header-cell:first-child span:first-child{font-size:11px!important}
            .sec-title{font-size:12px!important}
            .panel,.chart-wrap,.asset-card{border-radius:10px!important}
            .mobile-nav-btn{font-size:7px!important}
          }
        \`;
        function apply(){
          try{
            var doc=frame.contentDocument;
            if(!doc||!doc.head)return;
            var old=doc.getElementById("gb-terminal-editorial-ui");
            if(old)old.remove();
            var style=doc.createElement("style");
            style.id="gb-terminal-editorial-ui";
            style.textContent=css;
            doc.head.appendChild(style);
          }catch(e){console.warn("Terminal UI layer:",e)}
        }
        frame.addEventListener("load",apply);
        if(frame.contentDocument&&frame.contentDocument.readyState==="complete")apply();
      })();
    </script>`;
    output = output.replace("</body>", terminalInnerPolish + "</body>");
  }

  // Final Backtest Lab visual pass: this block is intentionally appended
  // after the shared tool stylesheet so its layout is not overwritten.
  if (mod.key === "backtest") {
    const backtestWorkspace = `<style id="gb-backtest-workspace-v2">
      .app[data-gb-tool="backtest"]{background:#0a111c!important}
      .app[data-gb-tool="backtest"]>.layout{width:min(calc(100% - 40px),1540px)!important;margin:22px auto 42px!important}
      .app[data-gb-tool="backtest"] #view-backtest{display:block!important}
      .app[data-gb-tool="backtest"] #view-backtest>.section-head:first-child{
        position:relative;display:block!important;margin:0 0 18px!important;padding:22px 24px!important;
        border:1px solid rgba(148,163,184,.16)!important;border-left:3px solid #c5a46a!important;
        border-radius:13px!important;background:linear-gradient(112deg,#152438 0%,#101b2a 58%,#0d1724 100%)!important;
        box-shadow:0 12px 30px rgba(0,0,0,.16)!important
      }
      .app[data-gb-tool="backtest"] #view-backtest>.section-head:first-child:before{
        content:"GOLDEN BREAK CAPITAL  /  SIMULATION WORKSPACE";display:block;margin-bottom:9px;
        color:#bca477;font:600 9px/1.3 "JetBrains Mono",monospace;letter-spacing:.16em
      }
      .app[data-gb-tool="backtest"] #view-backtest>.section-head:first-child h2{
        margin:0 0 7px!important;color:#f0f3f8!important;font:650 clamp(21px,2vw,27px)/1.2 "DM Sans",sans-serif!important;letter-spacing:-.035em!important
      }
      .app[data-gb-tool="backtest"] #view-backtest>.section-head:first-child p{max-width:880px;color:#a5b3c5!important;font-size:12px!important;line-height:1.7!important}
      .app[data-gb-tool="backtest"] #view-backtest>.bt-data{
        position:relative;margin:0 0 16px!important;padding:16px 18px!important;border:1px solid rgba(148,163,184,.16)!important;
        border-radius:12px!important;background:#101b29!important;box-shadow:0 8px 24px rgba(0,0,0,.12)!important
      }
      .app[data-gb-tool="backtest"] #view-backtest .btx-datahead{display:flex;align-items:center;justify-content:space-between;padding:0 0 12px!important;margin:0 0 13px!important;border-bottom:1px solid rgba(148,163,184,.12)!important}
      .app[data-gb-tool="backtest"] #view-backtest .btx-datahead h3{font-size:12px!important;letter-spacing:.035em;color:#e5ebf3!important}
      .app[data-gb-tool="backtest"] #view-backtest .bt-form-data{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px!important;align-items:end}
      .app[data-gb-tool="backtest"] #view-backtest .bt-form-data label{display:flex;flex-direction:column;gap:7px;min-width:0;color:#9cacc0;font:600 10px/1.35 "DM Sans",sans-serif}
      .app[data-gb-tool="backtest"] #view-backtest .bt-form-data .bt-src-bin{min-width:0}
      .app[data-gb-tool="backtest"] #view-backtest .bt-form-data .btn{min-height:38px}
      .app[data-gb-tool="backtest"] #view-backtest .bt-hint{font-size:10px;line-height:1.6}
      .app[data-gb-tool="backtest"] #view-backtest .bt-main{display:grid!important;grid-template-columns:minmax(0,1.72fr) minmax(310px,.78fr)!important;align-items:start;gap:16px!important;margin-top:0!important}
      .app[data-gb-tool="backtest"] #view-backtest .btx-card{
        min-width:0;padding:14px!important;gap:12px!important;border:1px solid rgba(148,163,184,.16)!important;
        border-radius:13px!important;background:#101b29!important;box-shadow:0 12px 28px rgba(0,0,0,.15)!important
      }
      .app[data-gb-tool="backtest"] #view-backtest .btx-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:11px;border-bottom:1px solid rgba(148,163,184,.12)}
      .app[data-gb-tool="backtest"] #view-backtest .btx-tfs{display:flex;gap:3px;padding:4px;border:1px solid rgba(148,163,184,.13);border-radius:8px;background:#0c1521}
      .app[data-gb-tool="backtest"] #view-backtest .btx-tfs button{min-height:31px;padding:6px 10px;border:0;border-radius:6px;background:transparent;color:#8fa0b4;font:600 10px "DM Sans",sans-serif}
      .app[data-gb-tool="backtest"] #view-backtest .btx-tfs button.active,.app[data-gb-tool="backtest"] #view-backtest .btx-tfs button[aria-selected="true"]{background:rgba(197,164,106,.15);color:#e4c98e}
      .app[data-gb-tool="backtest"] #view-backtest .btx-tools{display:flex;gap:5px;flex-wrap:wrap}
      .app[data-gb-tool="backtest"] #view-backtest .btx-ib{min-width:32px;min-height:32px;padding:5px 8px;border-radius:7px}
      .app[data-gb-tool="backtest"] #view-backtest .btx-grp{border:1px solid rgba(148,163,184,.13)!important;border-radius:9px!important;background:#0d1724!important}
      .app[data-gb-tool="backtest"] #view-backtest .btx-grp-lbl{color:#c3a875!important;font:600 9px "JetBrains Mono",monospace!important;letter-spacing:.1em}
      .app[data-gb-tool="backtest"] #view-backtest .btx-rb{min-height:31px;border-radius:6px;font-size:10px}
      .app[data-gb-tool="backtest"] #view-backtest .btx-plot{height:clamp(400px,61vh,700px)!important;min-height:400px!important;border:1px solid rgba(148,163,184,.13)!important;border-radius:9px!important;background:#080f18!important}
      .app[data-gb-tool="backtest"] #view-backtest .btx-stage{gap:7px}
      .app[data-gb-tool="backtest"] #view-backtest .btx-rail{flex:0 0 38px;width:38px;padding:4px;border:1px solid rgba(148,163,184,.12);border-radius:8px;background:#0c1521}
      .app[data-gb-tool="backtest"] #view-backtest .btx-rail button{min-height:32px;border-radius:6px;color:#aab8c9}
      .app[data-gb-tool="backtest"] #view-backtest .btx-rail button.active{background:rgba(197,164,106,.16);color:#e7ce9a}
      .app[data-gb-tool="backtest"] #view-backtest .btx-status{padding:8px 10px;border:1px solid rgba(148,163,184,.10);border-radius:7px;background:#0c1521;color:#9aabc0;font-size:10px}
      .app[data-gb-tool="backtest"] #view-backtest .bt-side{display:grid;grid-template-columns:minmax(0,1fr)!important;gap:12px!important;align-content:start}
      .app[data-gb-tool="backtest"] #view-backtest .bt-side>.card{padding:15px!important;border:1px solid rgba(148,163,184,.16)!important;border-radius:12px!important;background:#101b29!important;box-shadow:0 8px 22px rgba(0,0,0,.12)!important}
      .app[data-gb-tool="backtest"] #view-backtest .bt-side .panel-title{padding-bottom:10px;margin-bottom:12px;border-bottom:1px solid rgba(148,163,184,.12)}
      .app[data-gb-tool="backtest"] #view-backtest .bt-side .panel-title h3{font-size:12px!important;color:#e6edf5!important}
      .app[data-gb-tool="backtest"] #view-backtest .bt-form-t4{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px!important}
      .app[data-gb-tool="backtest"] #view-backtest .bt-form label{min-width:0;color:#9aabc0;font-size:10px}
      .app[data-gb-tool="backtest"] #view-backtest .bt-form input,.app[data-gb-tool="backtest"] #view-backtest .bt-form select{min-height:36px;padding:8px 9px}
      .app[data-gb-tool="backtest"] #view-backtest .bt-trade-btns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}
      .app[data-gb-tool="backtest"] #view-backtest .bt-trade-btns>button{min-height:58px;border-radius:8px}
      .app[data-gb-tool="backtest"] #view-backtest .bt-maxlot{margin-top:9px;padding:8px 10px;border-radius:7px;background:#0c1521;color:#a8b7c9;font-size:10px}
      .app[data-gb-tool="backtest"] #view-backtest .btd-tabs{display:flex;gap:4px;padding:5px;border:1px solid rgba(148,163,184,.14);border-radius:9px;background:#0c1521}
      .app[data-gb-tool="backtest"] #view-backtest .btd-tabs button{flex:1;min-height:34px;padding:6px 8px;border:0;border-radius:6px;background:transparent;color:#8fa0b4;font:600 10px "DM Sans",sans-serif}
      .app[data-gb-tool="backtest"] #view-backtest .btd-tabs button.on{background:rgba(197,164,106,.15);color:#e6cd98}
      .app[data-gb-tool="backtest"] #view-backtest .btd-tabs button i{margin-left:4px}
      .app[data-gb-tool="backtest"] #view-backtest .bt-results{gap:12px}
      .app[data-gb-tool="backtest"] #view-backtest .bt-results>.card{padding:14px;border:1px solid rgba(148,163,184,.14);border-radius:11px;background:#101b29}
      @media(max-width:1100px){
        .app[data-gb-tool="backtest"] #view-backtest .bt-main{grid-template-columns:minmax(0,1fr)!important}
        .app[data-gb-tool="backtest"] #view-backtest .bt-side{grid-template-columns:repeat(2,minmax(0,1fr))!important}
      }
      @media(max-width:760px){
        .app[data-gb-tool="backtest"]>.layout{width:calc(100% - 20px)!important;margin:12px auto 24px!important}
        .app[data-gb-tool="backtest"] #view-backtest>.section-head:first-child{padding:16px!important;margin-bottom:12px!important}
        .app[data-gb-tool="backtest"] #view-backtest>.bt-data{padding:12px!important}
        .app[data-gb-tool="backtest"] #view-backtest .bt-form-data{grid-template-columns:repeat(2,minmax(0,1fr))!important}
        .app[data-gb-tool="backtest"] #view-backtest .bt-main{gap:11px!important}
        .app[data-gb-tool="backtest"] #view-backtest .btx-card{padding:9px!important}
        .app[data-gb-tool="backtest"] #view-backtest .btx-top{align-items:stretch;flex-direction:column}
        .app[data-gb-tool="backtest"] #view-backtest .btx-tfs{max-width:100%;overflow-x:auto}
        .app[data-gb-tool="backtest"] #view-backtest .btx-tools{justify-content:flex-start}
        .app[data-gb-tool="backtest"] #view-backtest .btx-plot{height:54dvh!important;min-height:320px!important}
        .app[data-gb-tool="backtest"] #view-backtest .bt-side{grid-template-columns:minmax(0,1fr)!important}
        .app[data-gb-tool="backtest"] #view-backtest .bt-form-t4{grid-template-columns:repeat(2,minmax(0,1fr))}
        .app[data-gb-tool="backtest"] #view-backtest .btd-tabs{overflow-x:auto;justify-content:flex-start}
        .app[data-gb-tool="backtest"] #view-backtest .btd-tabs button{flex:0 0 auto;min-width:72px}
      }
      @media(max-width:420px){
        .app[data-gb-tool="backtest"] #view-backtest .bt-form-data{grid-template-columns:minmax(0,1fr)!important}
        .app[data-gb-tool="backtest"] #view-backtest .bt-form-t4{grid-template-columns:minmax(0,1fr)}
        .app[data-gb-tool="backtest"] #view-backtest .btx-plot{min-height:290px!important}
      }
    </style>`;
    output = output.replace("</head>", backtestWorkspace + "</head>");
  }

  return new Response(output, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
