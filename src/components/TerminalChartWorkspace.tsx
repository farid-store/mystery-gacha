"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const FRAMES = ["1", "5", "15", "30", "60", "240"];
const FRAME_LABELS: Record<string, string> = { "1":"M1", "5":"M5", "15":"M15", "30":"M30", "60":"H1", "240":"H4" };
const SECTIONS = [
  ["overview","Market Overview"],["chart","Multi-Timeframe Chart"],["multi","Multi-Pair"],
  ["drawing","Drawing Tools"],["macro","Macro Radar"],["news","News & Calendar"],
  ["heatmap","Market Heatmaps"],["history","Historical Gold"],["trend","Trend Log"],
  ["sessions","Market Sessions"],["ai","AI Assistant"],
] as const;

function TradingViewAdvancedChart({ symbol, interval }: { symbol: string; interval: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = host.current;
    if (!node) return;

    const scriptSrc = "https://widgets.tradingview-widget.com/w/en/tv-advanced-chart.js";
    if (!document.querySelector('script[data-tv-advanced-chart-module="true"]')) {
      const moduleScript = document.createElement("script");
      moduleScript.type = "module";
      moduleScript.src = scriptSrc;
      moduleScript.dataset.tvAdvancedChartModule = "true";
      document.head.appendChild(moduleScript);
    }

    const chart = document.createElement("tv-advanced-chart");
    chart.setAttribute("symbol", symbol);
    chart.setAttribute("interval", interval);
    chart.setAttribute("timezone", "Asia/Jakarta");
    chart.setAttribute("theme", "dark");
    chart.setAttribute("hide-volume", "");
    chart.setAttribute("allow-symbol-change", "");
    chart.setAttribute("show-drawing-toolbar", "");
    chart.setAttribute("show-date-ranges", "");
    chart.className = "tc-tv-advanced";
    chart.style.width = "100%";
    chart.style.height = "100%";
    chart.style.display = "block";

    node.replaceChildren(chart);
    return () => { node.replaceChildren(); };
  }, [symbol, interval]);

  return <div ref={host} className="tc-tv-widget tc-tv-advanced-host" style={{ width: "100%", height: "100%" }} />;
}

function TradingViewChart({ symbol, interval, compact = false, range }: { symbol: string; interval: string; compact?: boolean; range?: string }) {
  return <TradingViewWidget
    key={symbol + ":" + interval + ":" + (compact ? "compact" : "full") + ":" + (range ?? "default")}
    script="embed-widget-advanced-chart.js"
    height={compact ? 330 : 560}
    config={{
      autosize: true,
      symbol,
      interval,
      timezone: "Asia/Jakarta",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#0b111b",
      gridColor: "rgba(157,177,202,0.08)",
      allow_symbol_change: !compact,
      hide_top_toolbar: compact,
      hide_legend: compact,
      // Explicitly show TradingView's native drawing toolbar on the main chart.
      // Compact preview charts keep the toolbar hidden.
      hide_side_toolbar: compact,
      hide_volume: compact,
      save_image: !compact,
      withdateranges: !compact,
      studies: compact ? [] : ["RSI@tv-basicstudies", "MACD@tv-basicstudies"],
      range: range === "1M" ? "1M" : range === "3M" ? "3M" : range === "6M" ? "6M" : range === "12M" ? "12M" : range === "60M" ? "60M" : undefined
    }}
  />;
}

function TradingViewWidget({ script, config, height = 520 }: { script: string; config: Record<string, unknown>; height?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const configText = JSON.stringify(config);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let mounted = false;
    const mountWidget = () => {
      if (mounted) return;
      mounted = true;
      const widget = document.createElement("div");
      widget.className = "tradingview-widget-container__widget";
      widget.style.width = "100%";
      widget.style.height = "100%";
      const scriptNode = document.createElement("script");
      scriptNode.src = `https://s3.tradingview.com/external-embedding/${script}`;
      scriptNode.async = true;
      scriptNode.type = "text/javascript";
      scriptNode.textContent = configText;
      node.replaceChildren(widget, scriptNode);
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        mountWidget();
      }
    }, { rootMargin: "240px" });
    observer.observe(node);
    return () => { observer.disconnect(); node.replaceChildren(); };
  }, [script, configText]);
  return <div ref={host} className="tradingview-widget-container tc-tv-widget" style={{ width: "100%", height }} />;
}

function TradingViewSymbol({ symbol }: { symbol: string }) {
  return <TradingViewWidget
    script="embed-widget-mini-symbol-overview.js"
    height={174}
    config={{
      symbol,
      width: "100%",
      height: "100%",
      locale: "en",
      dateRange: "3M",
      colorTheme: "dark",
      isTransparent: true,
      autosize: true,
      largeChartUrl: "",
      noTimeScale: false,
      chartOnly: false,
      backgroundColor: "transparent"
    }}
  />;
}

function SectionTitle({ index, title, sub }: { index: string; title: string; sub: string }) {
  return <div className="tc-section-title"><span>{index}</span><div><h2>{title}</h2><p>{sub}</p></div></div>;
}

export default function TerminalChartWorkspace() {
  const [symbol, setSymbol] = useState("OANDA:XAUUSD");
  const [frame, setFrame] = useState("15");
  const [chartMode, setChartMode] = useState<"single" | "multi">("single");
  const [slots, setSlots] = useState(["BINANCE:BTCUSDT","BINANCE:ETHUSDT","BINANCE:SOLUSDT","OANDA:XAUUSD","CAPITALCOM:DXY","IDX:COMPOSITE"]);
  const [notes, setNotes] = useState("");
  const [savedNotes, setSavedNotes] = useState("");
  const [historyRange, setHistoryRange] = useState("12M");
  const [clock, setClock] = useState(new Date());
  const [activeSection, setActiveSection] = useState("overview");

  useEffect(() => {
    try { setNotes(localStorage.getItem("gb_tc_trend_notes") ?? ""); } catch {}
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a,b) => b.intersectionRatio-a.intersectionRatio)[0];
      if (visible) setActiveSection(visible.target.id);
    }, { rootMargin: "-15% 0px -70% 0px", threshold: [0, .2, .5] });
    SECTIONS.forEach(([id]) => { const el = document.getElementById("tc-" + id); if (el) observer.observe(el); });
    return () => observer.disconnect();
  }, []);

  const sessionTimes = useMemo(() => {
    const fmt = (zone: string) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: false }).format(clock);
    const hour = (zone: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hour12: false }).format(clock));
    return [
      { name: "Sydney", time: fmt("Australia/Sydney"), open: (hour("Australia/Sydney") >= 7 && hour("Australia/Sydney") < 16) },
      { name: "Tokyo", time: fmt("Asia/Tokyo"), open: (hour("Asia/Tokyo") >= 9 && hour("Asia/Tokyo") < 18) },
      { name: "London", time: fmt("Europe/London"), open: (hour("Europe/London") >= 8 && hour("Europe/London") < 17) },
      { name: "New York", time: fmt("America/New_York"), open: (hour("America/New_York") >= 8 && hour("America/New_York") < 17) },
    ];
  }, [clock]);

  function saveNotes() {
    try { localStorage.setItem("gb_tc_trend_notes", notes); setSavedNotes("Tersimpan di perangkat ini."); }
    catch { setSavedNotes("Penyimpanan browser tidak tersedia."); }
  }

  return (
    <main className="tc-root">
      <style jsx global>{`
        .tc-root{--tc-bg:#0b111b;--tc-panel:#111a27;--tc-panel2:#151f2e;--tc-line:rgba(157,177,202,.14);--tc-text:#e7edf5;--tc-muted:#8998ac;--tc-gold:#c6a66b;color:var(--tc-text);max-width:1500px;margin:0 auto;padding:clamp(12px,2vw,26px);font-family:inherit}
        .tc-root *{box-sizing:border-box}.tc-root a{color:inherit;text-decoration:none}
        .tc-hero{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;padding:22px 0 20px;border-bottom:1px solid var(--tc-line)}
        .tc-eyebrow{color:var(--tc-gold);font-size:10px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}
        .tc-hero h1{font-size:clamp(25px,3vw,38px);line-height:1.08;letter-spacing:-.04em;margin:8px 0}
        .tc-hero p{color:var(--tc-muted);font-size:13px;line-height:1.6;max-width:650px;margin:0}
        .tc-live{display:flex;align-items:center;gap:8px;color:#9fceb7;font-size:11px;white-space:nowrap}.tc-live i{width:7px;height:7px;border-radius:50%;background:#60c38d;box-shadow:0 0 0 4px #60c38d20}
        .tc-nav{display:flex;gap:5px;overflow-x:auto;padding:12px 0;border-bottom:1px solid var(--tc-line);scrollbar-width:thin;position:sticky;top:60px;background:var(--tc-bg);z-index:20}
        .tc-nav a{flex:0 0 auto;padding:8px 11px;border-radius:7px;color:var(--tc-muted);font-size:11px;font-weight:650;border:1px solid transparent}
        .tc-nav a.active,.tc-nav a:hover{color:#e9d7b4;background:#c6a66b12;border-color:#c6a66b38}
        .tc-section{padding:25px 0 8px;scroll-margin-top:115px}
        .tc-section-title{display:flex;align-items:flex-start;gap:12px;margin-bottom:14px}.tc-section-title>span{font:700 11px/1.6 ui-monospace,monospace;color:var(--tc-gold);padding:4px 7px;border:1px solid #c6a66b42;border-radius:5px}
        .tc-section-title h2{font-size:16px;letter-spacing:-.02em;margin:0 0 4px}.tc-section-title p{font-size:11px;color:var(--tc-muted);margin:0;line-height:1.5}
        .tc-panel{background:var(--tc-panel);border:1px solid var(--tc-line);border-radius:11px;overflow:hidden;min-width:0}
        .tc-panel-head{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--tc-line);font-size:11px;font-weight:700}
        .tc-panel-head small{font-size:10px;color:var(--tc-muted);font-weight:500}
        .tc-grid-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
        .tc-grid-2{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(260px,.8fr);gap:12px}
        .tc-quote{min-height:190px;padding:10px;background:var(--tc-panel);border:1px solid var(--tc-line);border-radius:10px;overflow:hidden}
        .tc-quote .tc-tv-widget{height:174px!important}
        .tc-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--tc-line)}
        .tc-control-group{display:flex;flex-wrap:wrap;gap:5px;padding:3px;border:1px solid var(--tc-line);border-radius:9px;background:#0c1420}
        .tc-btn,.tc-select{border:1px solid var(--tc-line);background:var(--tc-panel2);color:var(--tc-text);border-radius:7px;padding:9px 12px;font-size:12px;font-weight:650;cursor:pointer;min-height:36px}
        .tc-btn:hover,.tc-btn.on{border-color:#c6a66b7a;color:#e9d7b4;background:#c6a66b12}
        .tc-mtf-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:10px}
        .tc-mtf-slot{height:300px;min-width:0}.tc-mtf-slot .tc-tv-widget{height:260px!important}
        .tc-provider-label{margin-left:auto}
        .tc-chart-wrap{height:clamp(500px,68vh,680px);background:#0b111b;min-width:0}.tc-tv-advanced-host{width:100%;height:100%;min-height:0}.tc-tv-advanced{display:block;width:100%;height:100%;min-height:0}.tc-tv{display:block;width:100%;height:100%;border:0}.tc-tv-widget{display:block;overflow:hidden;min-width:0}.tc-tv-widget iframe{width:100%!important;max-width:100%!important;height:100%!important;border:0!important}
        .tc-slot-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        .tc-slot{height:390px;min-width:0}.tc-slot select{max-width:min(240px,55%);min-width:0}
        .tc-macro-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.tc-macro{height:260px}.tc-macro .tc-tv-widget{height:220px!important}
        .tc-heat-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.tc-heat{height:520px}
        .tc-textarea{width:100%;min-height:150px;resize:vertical;border:1px solid var(--tc-line);border-radius:8px;background:#0c1420;color:var(--tc-text);padding:12px;font:12px/1.6 inherit;outline:none}
        .tc-textarea:focus,.tc-input:focus{border-color:#c6a66b80}
        .tc-muted{color:var(--tc-muted);font-size:11px;line-height:1.6}
        .tc-session-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
        .tc-session{padding:15px;background:var(--tc-panel);border:1px solid var(--tc-line);border-radius:9px}.tc-session b{display:block;font-size:12px}.tc-session strong{display:block;font:600 21px ui-monospace,monospace;margin:9px 0}.tc-session small{font-size:10px;color:var(--tc-muted)}
        .tc-status{display:inline-flex;align-items:center;gap:6px;font-size:10px;color:var(--tc-muted)}.tc-status:before{content:"";width:6px;height:6px;border-radius:50%;background:#738197}.tc-status.open{color:#91c8a7}.tc-status.open:before{background:#5dbb83}
        .tc-ai-line{padding:14px;border-radius:8px;background:var(--tc-panel2);font-size:11px;line-height:1.7}.tc-ai-state{display:flex;align-items:center;gap:8px;color:#d9c59f;font-size:11px;font-weight:700}.tc-ai-state:before{content:"";width:7px;height:7px;border-radius:50%;background:#c6a66b}
        @media(max-width:950px){.tc-grid-4,.tc-macro-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.tc-grid-2{grid-template-columns:1fr}.tc-heat{height:430px}.tc-mtf-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:620px){.tc-root{padding:10px}.tc-hero{align-items:flex-start;flex-direction:column;padding:17px 0}.tc-live{font-size:10px}.tc-nav{top:54px;margin:0 -10px;padding:9px 10px}.tc-section{padding-top:20px;scroll-margin-top:105px}.tc-slot-grid,.tc-heat-grid{grid-template-columns:1fr}.tc-mtf-grid{grid-template-columns:1fr}.tc-mtf-slot{height:340px}.tc-mtf-slot .tc-tv-widget{height:300px!important}.tc-slot{height:360px}.tc-chart-wrap{height:480px}.tc-grid-4,.tc-macro-grid,.tc-session-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.tc-quote{padding:8px;min-height:180px}.tc-quote .tc-tv-widget{height:164px!important}.tc-macro{height:245px}.tc-macro .tc-tv-widget{height:205px!important}.tc-heat{height:380px}.tc-ai-form{flex-direction:column}.tc-ai-form button{width:100%}}
        @media(max-width:390px){.tc-grid-4,.tc-session-grid{grid-template-columns:1fr}.tc-chart-wrap{height:430px}.tc-slot{height:340px}.tc-panel-head{align-items:flex-start;flex-wrap:wrap}}
      `}</style>

      <header className="tc-hero">
        <div><span className="tc-eyebrow">Golden Break Capital / Market Workspace</span><h1>Terminal Chart</h1><p>Ruang kerja analisis pasar terpadu. Chart, macro context, heatmap, kalender, dan catatan trading dalam satu workspace.</p></div>
        <div className="tc-live"><i/> EXTERNAL MARKET WIDGETS <span style={{color:"var(--tc-muted)"}}>· {clock.toLocaleTimeString("id-ID",{timeZone:"Asia/Jakarta",hour:"2-digit",minute:"2-digit",second:"2-digit"})} WIB</span></div>
      </header>

      <nav className="tc-nav" aria-label="Terminal Chart sections">
        {SECTIONS.map(([id,label],i)=><a key={id} href={"#tc-"+id} className={activeSection===id?"active":""}>{String(i+1).padStart(2,"0")} {label}</a>)}
      </nav>

      <section className="tc-section" id="tc-overview">
        <SectionTitle index="01" title="Market Overview & Ticker" sub="Ringkasan pergerakan instrumen utama dari widget market global."/>
        <div className="tc-grid-4">{[["OANDA:XAUUSD","XAU / USD"],["BITSTAMP:BTCUSD","BTC / USD"],["IDX:COMPOSITE","IHSG"],["OANDA:EURUSD","EUR / USD"]].map(([s,label])=><div className="tc-quote" key={s}><div className="tc-muted">{label} · {s}</div><TradingViewSymbol symbol={s}/></div>)}</div>
      </section>

      <section className="tc-section" id="tc-chart">
        <SectionTitle index="02" title="Multi-Timeframe Chart" sub="Chart utama dengan pergantian timeframe dan fasilitas drawing dari TradingView."/>
        <div className="tc-panel">
          <div className="tc-toolbar">
            <select className="tc-select" value={symbol} onChange={e=>setSymbol(e.target.value)}>{["OANDA:XAUUSD","OANDA:EURUSD","OANDA:GBPUSD","OANDA:USDJPY","BINANCE:BTCUSDT","NASDAQ:QQQ","TVC:DXY"].map(s=><option key={s} value={s}>{s}</option>)}</select>
            <div className="tc-control-group"><button className={"tc-btn "+(chartMode==="single"?"on":"")} onClick={()=>setChartMode("single")}>Single Chart</button><button className={"tc-btn "+(chartMode==="multi"?"on":"")} onClick={()=>setChartMode("multi")}>Multi-Timeframe</button></div>
            {chartMode==="single" && <div className="tc-control-group">{FRAMES.map(f=><button key={f} className={"tc-btn "+(frame===f?"on":"")} onClick={()=>setFrame(f)}>{FRAME_LABELS[f]}</button>)}</div>}
            <span className="tc-muted tc-provider-label">TradingView · {chartMode==="multi"?"6 fixed timeframes":FRAME_LABELS[frame]}</span>
          </div>
          {chartMode==="single"
            ? <div className="tc-chart-wrap"><TradingViewAdvancedChart symbol={symbol} interval={frame}/></div>
            : <div className="tc-mtf-grid">{FRAMES.map(f=><div className="tc-panel tc-mtf-slot" key={f}><div className="tc-panel-head"><span>{symbol} · {FRAME_LABELS[f]}</span><small>Multi-timeframe</small></div><TradingViewChart symbol={symbol} interval={f} compact/></div>)}</div>}
        </div>
      </section>

      <section className="tc-section" id="tc-multi">
        <SectionTitle index="03" title="Multi-Pair Chart" sub="Pantau hingga enam instrumen dalam satu tampilan. Setiap slot dapat diubah."/>
        <div className="tc-slot-grid">{slots.map((s,i)=><div className="tc-panel tc-slot" key={i}><div className="tc-panel-head"><span>CHART SLOT {String(i+1).padStart(2,"0")}</span><select className="tc-select" value={s} onChange={e=>setSlots(old=>old.map((v,j)=>j===i?e.target.value:v))}>{["OANDA:XAUUSD","OANDA:EURUSD","OANDA:GBPUSD","OANDA:USDJPY","BINANCE:BTCUSDT","NASDAQ:QQQ","TVC:DXY","TVC:US10Y","TVC:USOIL"].map(v=><option key={v}>{v}</option>)}</select></div><TradingViewChart symbol={s} interval={frame} compact/></div>)}
        </div>
        <div style={{marginTop:9,display:"flex",justifyContent:"flex-end"}}><button className="tc-btn" disabled={slots.length>=6} onClick={()=>setSlots(old=>[...old,"OANDA:XAUUSD"])}>+ Tambah chart ({slots.length}/6)</button></div>
      </section>

      <section className="tc-section" id="tc-drawing">
        <SectionTitle index="04" title="Drawing Tools" sub="Gunakan toolbar drawing pada chart utama untuk menandai struktur dan level harga."/>
        <div className="tc-grid-2"><div className="tc-panel" style={{padding:15}}><b style={{fontSize:12}}>Toolkit analisis chart</b><p className="tc-muted">Drawing toolbar berada di sisi kiri chart utama. Simpan layout dan drawing melalui fitur akun TradingView Anda agar tetap tersedia lintas sesi.</p><div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:12}}>{["Trendline","Horizontal line","Fibonacci retracement","Rectangle / zone","Long position","Short position","Text & note"].map(x=><span key={x} className="tc-btn" style={{cursor:"default"}}>{x}</span>)}</div></div><div className="tc-panel" style={{padding:15}}><b style={{fontSize:12}}>Workflow analisis</b><p className="tc-muted">1. Pilih instrumen dan timeframe. 2. Tandai struktur harga dan area penting. 3. Bandingkan konteks timeframe lebih tinggi. 4. Simpan layout pada akun chart provider.</p><p className="tc-muted">Catatan: akses dan penyimpanan drawing mengikuti kemampuan akun TradingView yang digunakan.</p></div></div>
      </section>

      <section className="tc-section" id="tc-macro">
        <SectionTitle index="05" title="Macro Radar" sub="Pantau aset makro yang sering menjadi konteks pergerakan emas dan pasar global."/>
        <div className="tc-macro-grid">{[["CAPITALCOM:DXY","DXY · US Dollar Index"],["OANDA:USB10YUSD","US 10Y Treasury Yield"],["OANDA:WTICOUSD","WTI Crude Oil"],["OANDA:SPX500USD","S&P 500"]].map(([s,label])=><div className="tc-panel tc-macro" key={s}><div className="tc-panel-head"><span>{label}</span><small>Daily · TradingView</small></div><TradingViewChart symbol={s} interval="D" compact/></div>)}</div>
      </section>

      <section className="tc-section" id="tc-news">
        <SectionTitle index="06" title="News & Economic Calendar" sub="Berita pasar dan agenda ekonomi global dalam dua panel terpisah."/>
        <div className="tc-heat-grid"><div className="tc-panel"><div className="tc-panel-head">GLOBAL MARKET NEWS <small>TradingView · Market timeline</small></div><TradingViewWidget script="embed-widget-timeline.js" height={540} config={{feedMode:"all_symbols",isTransparent:true,displayMode:"adaptive",width:"100%",height:"100%",colorTheme:"dark",locale:"en",noSuggest:true,dateRange:"12m"}}/></div><div className="tc-panel"><div className="tc-panel-head">ECONOMIC CALENDAR <small>TradingView · Events</small></div><TradingViewWidget script="embed-widget-events.js" height={540} config={{colorTheme:"dark",isTransparent:true,locale:"en",countryFilter:"us,eu,id,jp,gb,cn",importanceFilter:"-1,0,1",width:"100%",height:"100%"}}/></div></div>
      </section>

      <section className="tc-section" id="tc-heatmap">
        <SectionTitle index="07" title="Market Heatmaps" sub="Bandingkan kekuatan pasar saham, crypto, dan mata uang."/>
        <div className="tc-heat-grid">
          <div className="tc-panel"><div className="tc-panel-head">S&amp;P 500 · US EQUITIES <small>Market cap / sector</small></div><TradingViewWidget script="embed-widget-stock-heatmap.js" height={430} config={{dataSource:"SPX500",blockSize:"market_cap_basic",blockColor:"change",grouping:"sector",locale:"en",colorTheme:"dark",hasTopBar:false,isDataSetEnabled:false,isZoomEnabled:true,width:"100%",height:"100%"}}/></div>
          <div className="tc-panel"><div className="tc-panel-head">CRYPTO ASSETS <small>Market cap / 24h change</small></div><TradingViewWidget script="embed-widget-crypto-coins-heatmap.js" height={430} config={{dataSource:"Crypto",blockSize:"market_cap_calc",blockColor:"24h_close_change|5",locale:"en",colorTheme:"dark",hasTopBar:false,isDataSetEnabled:false,isZoomEnabled:true,width:"100%",height:"100%"}}/></div>
          <div className="tc-panel"><div className="tc-panel-head">IHSG · INDONESIA EQUITIES <small>IDX market</small></div><TradingViewWidget script="embed-widget-stock-heatmap.js" height={430} config={{dataSource:"AllID",blockSize:"market_cap_basic",blockColor:"change",grouping:"sector",locale:"en",colorTheme:"dark",hasTopBar:false,isDataSetEnabled:false,isZoomEnabled:true,width:"100%",height:"100%"}}/></div>
          <div className="tc-panel"><div className="tc-panel-head">GLOBAL FOREX HEATMAP <small>Currency strength</small></div><TradingViewWidget script="embed-widget-forex-heat-map.js" height={430} config={{colorTheme:"dark",isTransparent:true,locale:"en",currencies:["EUR","USD","JPY","GBP","CHF","AUD","CAD","NZD","CNY","IDR"],backgroundColor:"transparent",width:"100%",height:"100%"}}/></div>
          <div className="tc-panel"><div className="tc-panel-head">FOREX CROSS RATES <small>Major pairs</small></div><TradingViewWidget script="embed-widget-forex-cross-rates.js" height={430} config={{width:"100%",height:"100%",colorTheme:"dark",isTransparent:true,locale:"en",currencies:["USD","EUR","JPY","GBP","CHF","AUD","CAD","NZD"],backgroundColor:"transparent"}}/></div>
          <div className="tc-panel" style={{padding:16}}><b style={{fontSize:12}}>Cara membaca heatmap</b><p className="tc-muted">Warna hijau menunjukkan penguatan relatif dan merah menunjukkan pelemahan relatif pada periode widget. Gunakan heatmap sebagai konteks breadth/rotasi, bukan sinyal entry mandiri.</p><p className="tc-muted">Data dan simbol mengikuti cakupan provider TradingView.</p></div>
        </div>
      </section>

      <section className="tc-section" id="tc-history">
        <SectionTitle index="08" title="Historical Gold Chart" sub="Telusuri riwayat XAUUSD dengan pilihan rentang waktu dan timeframe."/>
        <div className="tc-panel"><div className="tc-toolbar"><b style={{fontSize:11}}>XAUUSD · OANDA</b><select className="tc-select" value={historyRange} onChange={e=>setHistoryRange(e.target.value)}><option value="1M">1 Month</option><option value="3M">3 Months</option><option value="6M">6 Months</option><option value="12M">1 Year</option><option value="60M">5 Years</option><option value="ALL">All available</option></select><span className="tc-muted" style={{marginLeft:"auto"}}>Timeframe {FRAME_LABELS[frame]}</span></div><div className="tc-chart-wrap"><TradingViewChart symbol="OANDA:XAUUSD" interval={frame} range={historyRange}/></div></div>
      </section>

      <section className="tc-section" id="tc-trend">
        <SectionTitle index="09" title="Trend Log" sub="Simpan konteks tren, level penting, dan skenario pasar secara pribadi pada perangkat ini."/>
        <div className="tc-panel" style={{padding:14}}><textarea className="tc-textarea" value={notes} onChange={e=>{setNotes(e.target.value);setSavedNotes("");}} placeholder="Contoh: XAUUSD H4 masih bullish di atas protected low. Perhatikan reaksi harga di area resistance..."/><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginTop:9}}><span className="tc-muted">{savedNotes || "Catatan tersimpan secara lokal di browser ini."}</span><button className="tc-btn on" onClick={saveNotes}>Simpan Trend Log</button></div></div>
      </section>

      <section className="tc-section" id="tc-sessions">
        <SectionTitle index="10" title="Market Session Clock" sub="Jam lokal dan indikator sesi berdasarkan zona waktu masing-masing pusat pasar."/>
        <div className="tc-session-grid">{sessionTimes.map(s=><div className="tc-session" key={s.name}><b>{s.name}</b><strong>{s.time}</strong><span className={"tc-status "+(s.open?"open":"")}>{s.open?"SESSION OPEN":"SESSION CLOSED"}</span></div>)}</div>
      </section>

      <section className="tc-section" id="tc-ai">
        <SectionTitle index="11" title="AI Assistant" sub="Panel kesiapan integrasi asisten analisis pasar berbasis AI."/>
        <div className="tc-panel" style={{padding:16,display:"grid",gap:12}}><div className="tc-ai-state">AI ENGINE NOT CONNECTED</div><div className="tc-ai-line">Belum ada endpoint AI khusus yang terhubung ke Terminal Chart. Endpoint <code>/api/chat</code> yang tersedia di repository adalah fitur Live Chat dengan admin, bukan mesin AI. Karena itu, kolom prompt dinonaktifkan sementara agar tidak memberi kesan analisis AI sudah berjalan.</div><div className="tc-muted">Agar fitur ini aktif, diperlukan provider/model AI, konfigurasi API key di server, endpoint khusus dengan autentikasi dan batas penggunaan. API key tidak boleh ditanam di browser.</div></div>
      </section>
    </main>
  );
}
