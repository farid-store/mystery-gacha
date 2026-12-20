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
  const configured = (accessSnap.data()?.minLevels ?? {}) as Record<string, LevelKey>;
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
  {
    const workspaceNav = `<style id="gb-workspace-nav">
      .app>.gbx-bar{position:sticky;top:0;z-index:80;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:46px;padding:6px clamp(12px,2vw,22px);gap:12px;background:rgba(11,18,29,.97);border-bottom:1px solid rgba(148,163,184,.14);box-shadow:0 4px 16px rgba(0,0,0,.16);font:600 12px/1.2 "DM Sans",system-ui,sans-serif;backdrop-filter:blur(14px)}
      .app>.gbx-bar b{grid-column:2;grid-row:1;color:#e7edf6;letter-spacing:.04em;font-size:12px;text-align:center;white-space:nowrap}
      .app>.gbx-bar a{display:inline-flex;align-items:center;justify-content:center;justify-self:start;gap:6px;min-height:30px;padding:6px 10px;border:1px solid rgba(148,163,184,.17);border-radius:7px;background:rgba(30,41,59,.38);color:#b9c6d8;font-size:11px;text-decoration:none;transition:border-color .15s,background .15s,color .15s}
      .app>.gbx-bar a:last-child{justify-self:end}
      .app>.gbx-bar a:hover{border-color:rgba(214,177,95,.42);background:rgba(214,177,95,.07);color:#e8d19b}
      .layout>.nav{display:flex;align-items:center;gap:4px;padding:6px 7px;margin:10px 0 14px;border:1px solid rgba(148,163,184,.14);border-radius:10px;background:rgba(13,20,31,.88);overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:thin}
      .layout>.nav .tab{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:34px;padding:7px 10px;border:1px solid transparent;border-radius:7px;background:transparent;color:#9eacbf;font:600 11px/1.2 "DM Sans",system-ui,sans-serif;white-space:nowrap;transition:background .15s,border-color .15s,color .15s}
      .layout>.nav .tab:hover{color:#edf1f7;background:rgba(148,163,184,.08)}
      .layout>.nav .tab.active{color:#e8d19b;border-color:rgba(214,177,95,.24);background:rgba(214,177,95,.09);box-shadow:none}
      .layout>.nav .tab .tico{width:20px;height:20px;flex:0 0 20px}
      .layout>.nav .tab .tico span{font-size:12px}
      /* Desktop: compact workspace navigation, not a row of boxed columns */
      @media(min-width:761px){
        .app>.gbx-bar{min-height:48px;padding:7px clamp(18px,3vw,40px);background:rgba(10,17,27,.94);border-bottom:1px solid rgba(148,163,184,.10);box-shadow:none}
        .app>.gbx-bar a{border:0;border-radius:7px;background:rgba(148,163,184,.055);padding:7px 11px;color:#aebbd0;font-size:11px}
        .app>.gbx-bar a:hover{background:rgba(214,177,95,.09);color:#e8d19b}
        .app>.gbx-bar b{font-size:12px;letter-spacing:.07em}
        .layout>.nav{width:100%;min-height:42px;display:flex;align-items:center;justify-content:flex-start;gap:5px;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:thin;scrollbar-color:rgba(148,163,184,.28) transparent;padding:5px 0 7px;margin:0 0 18px;border:0;border-bottom:1px solid rgba(148,163,184,.13);border-radius:0;background:transparent;box-shadow:none}
        .layout>.nav::-webkit-scrollbar{height:3px}
        .layout>.nav::-webkit-scrollbar-thumb{background:rgba(148,163,184,.28);border-radius:8px}
        .layout>.nav .tab{flex:0 0 auto;min-height:32px;padding:7px 12px;border:0;border-radius:7px;background:transparent;color:#8796aa;font-size:11px;box-shadow:none}
        .layout>.nav .tab:hover{background:rgba(148,163,184,.075);color:#e2e8f0}
        .layout>.nav .tab.active{position:relative;border:0;background:rgba(214,177,95,.10);color:#e8d19b;box-shadow:inset 0 0 0 1px rgba(214,177,95,.12)}
        .layout>.nav .tab.active:after{content:"";position:absolute;left:12px;right:12px;bottom:-6px;height:2px;border-radius:2px;background:#c8a45d}
        .layout>.nav .tab .tico{width:17px;height:17px;flex-basis:17px;opacity:.82}
      }
      @media(max-width:760px){.app>.gbx-bar{min-height:42px;padding:5px 9px;gap:6px}.app>.gbx-bar b{font-size:10px;max-width:42vw;overflow:hidden;text-overflow:ellipsis}.app>.gbx-bar a{min-height:29px;padding:5px 7px;font-size:10px}.layout>.nav{gap:3px;padding:5px;margin:7px 0 10px;border-radius:9px}.layout>.nav .tab{min-height:32px;padding:6px 8px;font-size:10px}.layout>.nav .tab .tico{width:18px;height:18px;flex-basis:18px}}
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


  // Global site navigation: mirrors the primary navigation used by the main website.
  // This is presentation-only; the terminal HTML runtime, data requests and handlers stay untouched.
  const globalSiteNav = `
    <style id="gb-site-navigation">
      /* Match the Homepage Nav component's brand.css tokens and geometry. */
      :root{--bg:#070a10;--panel:#0f1420;--panel-2:#141a28;--line:#1c2538;--line-2:#2a3550;--text:#e9edf5;--muted:#8e99ae;--gold:#e0b33a}
      .gb-site-header{position:sticky;top:0;z-index:120;width:100%;background:var(--bg);border-bottom:1px solid var(--line);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-family:"DM Sans",system-ui,sans-serif;color:var(--text)}
      .gb-site-header *,.gb-site-tabbar *{box-sizing:border-box}
      .gb-site-header-inner{max-width:1260px;width:100%;height:66px;margin:0 auto;padding:0 24px;display:flex;align-items:center;justify-content:space-between;gap:20px}
      .gb-site-logo{display:flex;align-items:center;gap:10px;flex:0 0 auto;color:var(--text);text-decoration:none;user-select:none}
      .gb-site-logo-mark{width:36px;height:36px;flex-shrink:0;display:grid;place-items:center;border-radius:9px;background:linear-gradient(145deg,#f3c850,#b8860b);color:#1a1300;font-size:14px;font-weight:800;letter-spacing:.02em}
      .gb-site-logo-copy{display:grid;line-height:1.15;white-space:nowrap}
      .gb-site-logo-copy strong{font-size:15px;font-weight:700;letter-spacing:.01em}
      .gb-site-logo-copy small{font-size:11px;color:var(--muted)}
      .gb-site-links{display:flex;align-items:center;gap:4px;min-width:0;flex:1;margin-right:auto;margin-left:12px}
      .gb-site-links a{display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;padding:8px 14px;border-radius:8px;color:var(--muted);text-decoration:none;font-size:14px;font-weight:500;transition:color .15s,background .15s}
      .gb-site-links a:hover{color:var(--text);background:var(--panel-2)}
      .gb-site-links a.on{color:var(--text);background:var(--panel-2);box-shadow:inset 0 -2px 0 var(--gold)}
      .gb-site-actions{display:flex;align-items:center;gap:10px;margin-left:auto}
      .gb-site-action{position:relative;width:40px;height:40px;display:grid;place-items:center;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--muted);text-decoration:none;cursor:pointer;transition:color .15s,border-color .15s}
      .gb-site-action:hover{color:var(--text);border-color:var(--line-2)}
      .gb-site-action svg,.gb-site-tab svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
      .gb-site-tabbar{display:none}
      /* The tool's own title/submenu stays below the shared site header. */
      .app>.gbx-bar{top:66px!important}
      .app>.layout>.nav{top:114px!important}
      @media(max-width:900px){
        .gb-site-header-inner{height:60px;padding:0 16px;width:100%;gap:12px}
        .gb-site-logo-mark{width:36px;height:36px}
        .gb-site-logo-copy strong{font-size:15px}
        .gb-site-logo-copy small{font-size:11px}
        .gb-site-links{display:none}
        .gb-site-actions{gap:10px}
        .gb-site-action{width:40px;height:40px}
        .gb-site-tabbar{position:fixed;left:0;right:0;bottom:0;z-index:125;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-flow:row;align-items:end;justify-items:stretch;width:100%;min-height:calc(66px + env(safe-area-inset-bottom));padding:5px max(7px,env(safe-area-inset-left)) calc(5px + env(safe-area-inset-bottom)) max(7px,env(safe-area-inset-right));border-top:1px solid var(--line);background:var(--bg);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-family:"DM Sans",system-ui,sans-serif}
        .gb-site-tab{display:grid;grid-template-rows:22px auto;align-content:end;justify-items:center;align-self:stretch;justify-self:stretch;width:100%;min-width:0;margin:0;padding:3px 0 2px;gap:3px;border-radius:10px;color:var(--muted);text-decoration:none;font-size:clamp(8px,2.1vw,10px);font-weight:500;line-height:1;white-space:nowrap;user-select:none}
        .gb-site-tab svg{display:block;width:19px;height:19px;margin:0;padding:0;background:transparent;box-shadow:none}
        .gb-site-tab.on{color:var(--gold)}
        .gb-site-tab-home{position:relative;z-index:2;justify-self:center;align-self:stretch;width:100%;color:#d6b66f}
        .gb-site-tab-home svg{width:44px;height:44px;padding:11px;margin-top:-25px;border-radius:50%;color:#10151d;background:linear-gradient(145deg,#e4c77e,#a47c3b);box-shadow:0 5px 16px rgba(197,164,109,.24);stroke-width:2.4}
        .gb-site-tab-home span{font-weight:800}
        .gb-site-tab.on svg{stroke-width:2.2}
        body{padding-bottom:calc(74px + env(safe-area-inset-bottom))!important}
        .app>.gbx-bar{top:60px!important}
        .app>.layout>.nav{top:102px!important}
      }
      @media(max-width:640px){.gb-site-header-inner{padding:0 16px}.gb-site-action{width:40px;height:40px}}
      @media(max-width:380px){.gb-site-header-inner{padding:0 12px}.gb-site-logo-copy strong{font-size:14px}.gb-site-tab{font-size:8px}.gb-site-tab svg{width:17px;height:17px}.gb-site-tab-home svg{width:40px;height:40px;padding:10px}}
    </style>
  `;
  const globalSiteHeader = `
    <header class="gb-site-header">
      <div class="gb-site-header-inner">
        <a class="gb-site-logo" href="/" aria-label="Golden Break Member Hub - Beranda">
          <span class="gb-site-logo-mark" aria-hidden="true">GB</span>
          <span class="gb-site-logo-copy"><strong>Golden Break</strong><small>Member Hub</small></span>
        </a>
        <nav class="gb-site-links" aria-label="Menu utama">
          <a href="/">Beranda</a>
          <a href="/terminal" class="on" aria-current="page">Alat Trading</a>
          <a href="/partner">Partner</a>
          <a href="/pdf-module">PDF Module</a>
          <a href="/hiburan">Rewards</a>
          <a href="/community">Community</a>
          <a href="/support">Support</a>
        </nav>
        <div class="gb-site-actions">
          <a class="gb-site-action" href="/notifications" aria-label="Notifikasi" title="Notifikasi">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>
          </a>
          <a class="gb-site-action" href="/member" aria-label="Akun member" title="Akun member">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.7-3.2 3.1-5 7-5s6.3 1.8 7 5"/></svg>
          </a>
        </div>
      </div>
    </header>
  `;
  const globalSiteTabbar = `
    <nav class="gb-site-tabbar" aria-label="Navigasi bawah">
      <a class="gb-site-tab" href="/community"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7" r="3.5"/><path d="M17 11a3.5 3.5 0 1 0-1-6.8M17 14h1a3 3 0 0 1 3 3v3"/></svg><span>Community</span></a>
      <a class="gb-site-tab" href="/hiburan"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12v9H4v-9M2 7h20v5H2zM12 7v14"/><path d="M12 7H7.5a2.5 2.5 0 1 1 2.4-3.2C10.4 5.1 12 7 12 7Zm0 0h4.5a2.5 2.5 0 1 0-2.4-3.2C13.6 5.1 12 7 12 7Z"/></svg><span>Rewards</span></a>
      <a class="gb-site-tab" href="/partner"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.1 0l2-2A5 5 0 0 0 12 4l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20l1.1-1.1"/></svg><span>Partner</span></a>
      <a class="gb-site-tab gb-site-tab-home" href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z"/></svg><span>Home</span></a>
      <a class="gb-site-tab on" href="/terminal" aria-current="page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18V6m6 12V9m6 9V4m6 14v-7"/><path d="M1 18h22"/></svg><span>Alat</span></a>
      <a class="gb-site-tab" href="/pdf-module"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg><span>E-Learning</span></a>
      <a class="gb-site-tab" href="/member"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21c.7-3.3 3.1-5 7-5s6.3 1.7 7 5"/></svg><span>Akun</span></a>
    </nav>
  `;
  output = output.replace("</head>", globalSiteNav + "</head>");
  output = output.replace(/(<body\b[^>]*>)/i, "$1" + globalSiteHeader);
  output = output.replace("</body>", globalSiteTabbar + "</body>");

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

  return new Response(output, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
