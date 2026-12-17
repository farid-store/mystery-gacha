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
  const views = mod.views;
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
    output = output.replace("</head>", startup + "</head>");
  }

  // Account Dashboard: tampilkan hanya ringkasan akun dan konektivitas.
  // Elemen yang dipakai bersama runtime tetap berada di DOM agar listener/data lama
  // tidak terputus; komponen milik News, Market Analysis, Performance, Risk, dan
  // Trade Management disembunyikan khusus pada halaman dashboard.
  if (mod.key === "account-dashboard") {
    const dashboardScope = `<style id="gb-account-dashboard-scope">
      .app>.layout{width:min(100% - 28px,1500px);margin:14px auto 30px}
      .app>.layout>.nav{display:none!important}
      #view-overview{display:block!important;min-width:0}
      #view-overview>#integrityCard{display:none!important}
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
      .app>.layout{margin-top:14px}
      .app>.layout>.view{min-width:0}
      .app>.layout>.view.active{display:block}
      @media(max-width:760px){.app>.layout{margin-top:9px}}
    </style>`;
    output = output.replace("</head>", standaloneToolView + "</head>");
  }
  const safeToolTitle = mod.title
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
  output = output.replace("&#127984; Dashboard Akun", safeToolTitle);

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
  return new Response(output, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
