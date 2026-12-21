import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

type Row = Record<string, any> & { id: string };

function millis(value: any): number {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  if (value && typeof value.seconds === "number") return value.seconds * 1000;
  if (value && typeof value._seconds === "number") return value._seconds * 1000;
  if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
  if (typeof value === "string") return Date.parse(value) || 0;
  return 0;
}
function normalized(value: unknown) { return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
function cleanBar(row: Row) {
  const rawTime = row.time ?? row.ts ?? row.t ?? row.date;
  const time = typeof rawTime === "number" ? (rawTime > 1e12 ? Math.floor(rawTime / 1000) : rawTime) : Math.floor(millis(rawTime) / 1000);
  const open = Number(row.open ?? row.o), high = Number(row.high ?? row.h);
  const low = Number(row.low ?? row.l), close = Number(row.close ?? row.c);
  if (!(time > 0) || ![open, high, low, close].every(Number.isFinite)) return null;
  if (high < Math.max(open, close, low) || low > Math.min(open, close, high)) return null;
  return { time, open, high, low, close, symbol: String(row.symbol ?? ""), timeframe: String(row.timeframe ?? row.tf ?? "").toUpperCase() };
}

export async function GET(request: Request) {
  const access = await verifyMt5ApiAccess("market-analysis");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const url = new URL(request.url);
  const symbol = normalized(url.searchParams.get("symbol") || "XAUUSD");
  const timeframe = String(url.searchParams.get("timeframe") || "M15").toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(symbol) || !/^(M1|M5|M15|M30|H1|H4|D1|W1)$/.test(timeframe)) {
    return NextResponse.json({ error: "invalid_market_query" }, { status: 400 });
  }
  try {
    const db = mt5SourceDb();
    const accountsSnap = await db.collection("accounts").get();
    const accounts: Row[] = accountsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    const now = Date.now();
    const selected = accounts.sort((a, b) => {
      const ar = millis(a.receivedAt), br = millis(b.receivedAt);
      const aa = ar ? Math.max(0, now - ar) : Infinity, ba = br ? Math.max(0, now - br) : Infinity;
      const al = aa <= 20000, bl = ba <= 20000;
      if (al !== bl) return al ? -1 : 1;
      const arecent = aa > 20000 && aa <= 60000, brecent = ba > 20000 && ba <= 60000;
      if (arecent !== brecent) return arecent ? -1 : 1;
      if (ar !== br) return br - ar;
      const au = millis(a.updatedAt), bu = millis(b.updatedAt);
      return bu !== au ? bu - au : a.id.localeCompare(b.id);
    })[0];
    if (!selected) return NextResponse.json({ bars: [], status: "no_account", account: null });
    const barsRef = db.collection("accounts").doc(selected.id).collection("marketBars");
    const symbolMatches = (bar: NonNullable<ReturnType<typeof cleanBar>>) => {
      const s = normalized(bar.symbol);
      return !!s && (s === symbol || (Math.min(s.length, symbol.length) >= 6 && (s.startsWith(symbol) || symbol.startsWith(s))));
    };
    const snapshot = await barsRef.where("timeframe", "==", timeframe).limit(300).get();
    const all = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Row[];
    const bars = all.map(cleanBar).filter((bar): bar is NonNullable<ReturnType<typeof cleanBar>> => !!bar)
      .filter((bar) => symbolMatches(bar) && bar.timeframe === timeframe)
      .sort((a, b) => a.time - b.time).slice(-300);

    // MTF context uses the same Admin account and symbol. Small per-timeframe
    // reads avoid mixing intervals or letting M1 bars crowd out higher TFs.
    const mtfFrames = ["M5", "M15", "M30", "H1", "H4", "D1"];
    const mtfSnapshots = await Promise.all(mtfFrames.map((tf) =>
      barsRef.where("timeframe", "==", tf).limit(50).get()
    ));
    const mtf = Object.fromEntries(mtfFrames.map((tf, index) => {
      const tfBars = mtfSnapshots[index].docs
        .map((doc) => cleanBar({ id: doc.id, ...doc.data() } as Row))
        .filter((bar): bar is NonNullable<ReturnType<typeof cleanBar>> => !!bar)
        .filter((bar) => symbolMatches(bar) && bar.timeframe === tf)
        .sort((a, b) => a.time - b.time);
      if (tfBars.length < 20) return [tf, { direction: "insufficient", sample: tfBars.length, last: tfBars[tfBars.length - 1]?.close ?? null, changePct: null }];
      const recent = tfBars.slice(-20);
      const last = recent[recent.length - 1].close;
      const mean = recent.reduce((sum, bar) => sum + bar.close, 0) / recent.length;
      const changePct = recent[0].close ? ((last - recent[0].close) / recent[0].close) * 100 : 0;
      return [tf, { direction: last > mean ? "bullish" : last < mean ? "bearish" : "neutral", sample: tfBars.length, last, mean, changePct }];
    }));
    const received = millis(selected.receivedAt);
    const age = received ? Math.max(0, now - received) : Infinity;
    return NextResponse.json({
      bars,
      mtf,
      status: age <= 20000 ? "live" : age <= 60000 ? "stale" : "offline",
      account: { id: selected.id, label: String(selected.accountLabel || selected.name || selected.id) },
      receivedAt: received || null,
      available: bars.length > 0,
      requested: { symbol, timeframe },
      source: "admin-mt5-marketBars",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[Market Analysis] OHLC read failed:", error);
    return NextResponse.json({ error: "market_bars_unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
