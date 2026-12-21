"use client";

import { useEffect, useMemo, useState } from "react";

type Account = Record<string, unknown> & { id: string };
type FeedState = "loading" | "live" | "stale" | "offline" | "error";

function timeValue(value: unknown): number {
  if (value && typeof value === "object") {
    const item = value as { seconds?: number; _seconds?: number; toMillis?: () => number };
    if (typeof item.toMillis === "function") return item.toMillis();
    if (typeof item.seconds === "number") return item.seconds * 1000;
    if (typeof item._seconds === "number") return item._seconds * 1000;
  }
  if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
  if (typeof value === "string") return Date.parse(value) || 0;
  return 0;
}

export default function MarketAnalysisWorkspace() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [state, setState] = useState<FeedState>("loading");
  const [updatedAt, setUpdatedAt] = useState<number>(0);
  const [symbol, setSymbol] = useState("XAUUSD");
  const [timeframe, setTimeframe] = useState("M15");

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval>;
    const load = async () => {
      try {
        const response = await fetch("/api/market-analysis/source", { cache: "no-store" });
        if (!response.ok) throw new Error("MT5 source unavailable");
        const data = await response.json();
        const rows = Array.isArray(data.accounts) ? data.accounts as Account[] : [];
        const newest = rows.reduce((max, row) => Math.max(max, timeValue(row.receivedAt)), 0);
        const age = newest ? Date.now() - newest : Number.POSITIVE_INFINITY;
        if (!active) return;
        setAccounts(rows);
        setUpdatedAt(newest);
        setState(age <= 20_000 ? "live" : age <= 60_000 ? "stale" : "offline");
      } catch {
        if (active) setState("error");
      }
    };
    void load();
    timer = setInterval(load, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  const feedLabel = useMemo(() => ({
    loading: "CONNECTING",
    live: "ADMIN MT5 LIVE",
    stale: "DATA DELAYED",
    offline: "MT5 OFFLINE",
    error: "SOURCE UNAVAILABLE",
  }[state]), [state]);

  return (
    <main className="ma-shell">
      <header className="ma-head">
        <div><div className="ma-eyebrow">GOLDEN BREAK CAPITAL / INTELLIGENCE</div><h1>Market Analysis</h1><p>Multi-timeframe market context powered by the shared Admin MT5 source.</p></div>
        <div className={"ma-status " + state}><i />{feedLabel}</div>
      </header>

      <section className="ma-toolbar">
        <label>INSTRUMENT<select value={symbol} onChange={e => setSymbol(e.target.value)}><option>XAUUSD</option><option>EURUSD</option><option>GBPUSD</option><option>USDJPY</option><option>US100</option><option>BTCUSD</option></select></label>
        <label>TIMEFRAME<select value={timeframe} onChange={e => setTimeframe(e.target.value)}>{["M1","M5","M15","M30","H1","H4","D1","W1"].map(x => <option key={x}>{x}</option>)}</select></label>
        <div className="ma-source"><span>DATA SOURCE</span><strong>Admin MT5 · Shared feed</strong></div>
        <div className="ma-source"><span>ACCOUNT FEED</span><strong>{accounts.length} account snapshot{accounts.length === 1 ? "" : "s"}</strong></div>
      </section>

      <section className="ma-grid">
        <article className="ma-panel ma-chart"><div className="ma-panel-head"><div><span className="ma-kicker">01 / PRICE ACTION</span><h2>{symbol} · {timeframe}</h2></div><span className="ma-tag">MT5 CANDLE FEED REQUIRED</span></div><div className="ma-empty"><div className="ma-cross">⌁</div><h3>Waiting for MT5 OHLC feed</h3><p>Account snapshots are connected, but the current API does not expose historical candle data. Chart and derived analysis are intentionally held back rather than showing a different provider or simulated prices.</p></div></article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">02 / TREND MATRIX</span><h2>Multi-Timeframe Trend</h2></div></div><div className="ma-placeholder">{["M5","M15","M30","H1","H4","D1"].map(x => <div key={x}><b>{x}</b><span>Awaiting candles</span><em>—</em></div>)}</div></article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">03 / LIQUIDITY</span><h2>Liquidity Map</h2></div></div><div className="ma-empty compact"><h3>Not calculated</h3><p>BSL, SSL, swing liquidity and equal highs/lows require verified OHLC history.</p></div></article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">04 / STRUCTURE</span><h2>Market Structure</h2></div></div><div className="ma-empty compact"><h3>Not calculated</h3><p>BOS, CHoCH, swing points and trend bias will appear after candle feed integration.</p></div></article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">05 / KEY LEVELS</span><h2>Fibonacci & Key Levels</h2></div></div><div className="ma-empty compact"><h3>Awaiting confirmed swing points</h3><p>Fibonacci levels will be derived from actual MT5 candle extremes, not manually fabricated values.</p></div></article>
        <article className="ma-panel"><div className="ma-panel-head"><div><span className="ma-kicker">06 / ORDER FLOW</span><h2>Order Book</h2></div></div><div className="ma-empty compact"><h3>Depth feed not available</h3><p>MT5 account snapshots do not contain Level II market depth. This panel requires a supported broker depth feed.</p></div></article>
      </section>
      <footer className="ma-foot"><span>FEED STATUS: {feedLabel}</span><span>{updatedAt ? "Last heartbeat " + new Date(updatedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB" : "No MT5 heartbeat received"}</span></footer>

      <style jsx>{`
        .ma-shell{min-height:calc(100dvh - 108px);padding:clamp(18px,2.4vw,36px);background:#0b111b;color:#e8edf5;font-family:Arial,sans-serif}
        .ma-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin:0 auto 24px;max-width:1680px}
        .ma-eyebrow,.ma-kicker,.ma-source span{font-size:10px;letter-spacing:1.5px;color:#9aabc1;font-weight:700}
        h1{font-size:clamp(27px,3vw,40px);letter-spacing:-1.2px;margin:9px 0 6px;font-weight:650} .ma-head p{color:#8e9bad;margin:0;font-size:13px}
        .ma-status{display:flex;align-items:center;gap:9px;border:1px solid #273448;border-radius:7px;padding:10px 13px;font-size:10px;letter-spacing:1px;font-weight:700;white-space:nowrap}
        .ma-status i{width:7px;height:7px;border-radius:50%;background:#8391a4}.ma-status.live i{background:#4cc99a;box-shadow:0 0 10px #4cc99a}.ma-status.error i,.ma-status.offline i{background:#d87979}.ma-status.stale i{background:#d5a65c}
        .ma-toolbar{max-width:1680px;margin:0 auto 18px;padding:14px 16px;display:flex;align-items:end;gap:16px;flex-wrap:wrap;background:#101a28;border:1px solid #223047;border-radius:9px}
        label{display:grid;gap:7px;color:#9aabc1;font-size:9px;letter-spacing:1.1px;font-weight:700}select{min-width:120px;background:#0b1421;color:#e8edf5;border:1px solid #2a3a50;border-radius:5px;padding:10px 30px 10px 11px;font-size:12px}
        .ma-source{display:grid;gap:7px;padding:0 12px;border-left:1px solid #29384b}.ma-source strong{font-size:12px;font-weight:600;color:#d9e1ec}
        .ma-grid{max-width:1680px;margin:auto;display:grid;grid-template-columns:1.5fr 1fr;gap:14px}.ma-panel{min-width:0;background:#101a28;border:1px solid #223047;border-radius:9px;padding:17px;min-height:240px}
        .ma-chart{grid-row:span 2;min-height:510px}.ma-panel-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid #233147}
        .ma-panel h2{font-size:15px;margin:6px 0 0;font-weight:600}.ma-tag{font-size:9px;color:#d2ac6c;border:1px solid #59492f;border-radius:4px;padding:6px 8px;letter-spacing:.6px}
        .ma-empty{height:390px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;max-width:480px;margin:auto;padding:22px}.ma-empty h3{font-size:15px;margin:12px 0 7px}.ma-empty p{font-size:12px;line-height:1.7;color:#8e9bad;margin:0}.ma-cross{font-size:44px;color:#c6a36b}.ma-empty.compact{height:150px;padding:14px}.ma-empty.compact h3{font-size:13px}
        .ma-placeholder{padding-top:8px}.ma-placeholder>div{display:grid;grid-template-columns:48px 1fr 18px;align-items:center;padding:10px 4px;border-bottom:1px solid #1d2a3c;font-size:11px}.ma-placeholder b{color:#d8b678}.ma-placeholder span{color:#8e9bad}.ma-placeholder em{font-style:normal;color:#69788d}
        .ma-foot{max-width:1680px;margin:14px auto 0;display:flex;justify-content:space-between;gap:12px;color:#78879b;font-size:10px;flex-wrap:wrap}
        @media(max-width:850px){.ma-grid{grid-template-columns:1fr}.ma-chart{grid-row:auto;min-height:390px}.ma-empty{height:270px}.ma-toolbar{align-items:stretch}.ma-source{padding:7px 0;border:0}}
      `}</style>
    </main>
  );
}
