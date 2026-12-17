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
  if (mod.pageKey === "akun") {
    const workspaceNav = `<style id="gb-workspace-nav">
      .gbx-bar{position:sticky;top:0;z-index:80;min-height:54px;padding:8px clamp(12px,2vw,24px);gap:12px;background:rgba(9,14,22,.96);border-bottom:1px solid rgba(224,179,58,.2);box-shadow:0 8px 24px rgba(0,0,0,.18);font:600 13px/1.2 'DM Sans',system-ui,sans-serif}
      .gbx-bar b{color:#edf1f7;letter-spacing:.02em}
      .gbx-bar a{display:inline-flex;align-items:center;gap:7px;padding:8px 12px;border:1px solid rgba(126,145,175,.22);border-radius:9px;background:rgba(20,27,40,.72);color:#d7c18b;font-size:12px;transition:border-color .15s,background .15s}
      .gbx-bar a:hover{border-color:rgba(224,179,58,.55);background:rgba(224,179,58,.08)}
      .layout>.nav{display:flex;align-items:center;gap:6px;padding:9px 10px;margin:12px 0 16px;border:1px solid rgba(126,145,175,.17);border-radius:13px;background:rgba(12,18,28,.9);overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:thin}
      .layout>.nav .tab{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:38px;padding:8px 12px;border:1px solid transparent;border-radius:9px;background:transparent;color:#9eabc0;font:600 12px/1.2 'DM Sans',system-ui,sans-serif;white-space:nowrap;transition:background .15s,border-color .15s,color .15s}
      .layout>.nav .tab:hover{color:#edf1f7;background:rgba(126,145,175,.09)}
      .layout>.nav .tab.active{color:#f0d58e;border-color:rgba(224,179,58,.24);background:rgba(224,179,58,.1);box-shadow:none}
      .layout>.nav .tab .tico{width:25px;height:25px;flex:0 0 25px}
      @media(max-width:760px){.gbx-bar{min-height:48px;padding:7px 10px;font-size:12px}.gbx-bar a{padding:7px 9px;font-size:11px}.layout>.nav{gap:5px;padding:7px;margin:8px 0 12px;border-radius:11px}.layout>.nav .tab{min-height:35px;padding:7px 9px;font-size:11px}.layout>.nav .tab .tico{width:22px;height:22px;flex-basis:22px}}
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
  return new Response(output, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
