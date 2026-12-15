import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 15_000;
const STALE_SEC = 45;
const OFFLINE_SEC = 120;

// Konfigurasi Firebase dari src/terminal/pages/akun.ts
const FJ_PROJECT_ID = "funded-journey";
const FJ_API_KEY = "AIzaSyBgg7ej9CMfb3XbVJynMvZ80mwEzmOv2VA";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FJ_PROJECT_ID}/databases/(default)/documents`;

type ConnectionStatus = "LIVE" | "STALE" | "OFFLINE";

interface PortfolioPayload {
  accountId: string;
  label: string;
  symbolFocus: string;
  connectionStatus: ConnectionStatus;
  lastUpdatedMs: number | null;
  ageSec: number | null;
  eaEnabled: boolean;
  openPositionsCount: number;
  balance: number;
  equity: number;
  floatingProfit: number;
  profitPct: number | null;
  profitTargetPct: number | null;
  winRatePct: number | null;
  profitFactor: number | null;
  totalTrades: number;
  dailyLossPct: number;
  dailyLossLimitPct: number;
  overallLossPct: number;
  overallLossLimitPct: number;
}

let cachedPayload: { at: number; data: PortfolioPayload | null } = {
  at: 0,
  data: null,
};

function fromFsValue(val: unknown): unknown {
  if (!val || typeof val !== "object") return null;
  const v = val as Record<string, unknown>;
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return Boolean(v.booleanValue);
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("stringValue" in v) return String(v.stringValue);
  if ("timestampValue" in v) return Date.parse(String(v.timestampValue));
  if ("mapValue" in v) {
    const fields = ((v.mapValue as Record<string, unknown>)?.fields || {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = fromFsValue(fv);
    }
    return out;
  }
  if ("arrayValue" in v) {
    const values = ((v.arrayValue as Record<string, unknown>)?.values || []) as unknown[];
    return values.map(fromFsValue);
  }
  return null;
}

function parseFsDoc(doc: Record<string, unknown>): { id: string; data: Record<string, unknown> } {
  const name = String(doc.name || "");
  const id = name.split("/").pop() || "";
  const fields = (doc.fields || {}) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  for (const [k, fv] of Object.entries(fields)) {
    data[k] = fromFsValue(fv);
  }
  return { id, data };
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val < 1e12 ? val * 1000 : val;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function num(v: unknown, fallback = 0): number {
  if (v === null || v === undefined) return fallback;
  if (typeof v === "number") return Number.isFinite(v) ? v : fallback;
  const cleaned = Number(String(v).replace(/[^0-9.eE+-]/g, ""));
  return Number.isFinite(cleaned) ? cleaned : fallback;
}

function flattenAccount(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  if (raw.account && typeof raw.account === "object") {
    const nested = raw.account as Record<string, unknown>;
    Object.keys(nested).forEach((k) => {
      if (out[k] == null) out[k] = nested[k];
    });
  }
  return out;
}

function pickBestAccount(
  docs: Array<{ id: string; data: Record<string, unknown> }>,
  nowMs: number
) {
  if (!docs.length) return null;

  const scored = docs.map(({ id, data: raw }) => {
    const data = flattenAccount(raw);
    const updatedMs = toMs(data.updatedAt);
    const ageSec = updatedMs ? Math.max(0, Math.round((nowMs - updatedMs) / 1000)) : null;
    const isLive = ageSec !== null && ageSec <= STALE_SEC;
    const eaOn = data.eaEnabled === true ? 1 : 0;

    return { id, data, updatedMs, ageSec, isLive, eaOn };
  });

  scored.sort((a, b) => {
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    if (a.isLive && b.isLive && a.eaOn !== b.eaOn) return b.eaOn - a.eaOn;
    return b.updatedMs - a.updatedMs;
  });

  return scored[0];
}

export async function GET() {
  const now = Date.now();
  if (cachedPayload.data && now - cachedPayload.at < CACHE_TTL_MS) {
    return NextResponse.json({ item: cachedPayload.data, cached: true });
  }

  try {
    const accRes = await fetch(`${FIRESTORE_BASE}/accounts?pageSize=20&key=${FJ_API_KEY}`, {
      cache: "no-store",
    });

    if (!accRes.ok) {
      const errTxt = await accRes.text();
      return NextResponse.json(
        { item: null, error: "Firestore REST error", detail: errTxt },
        { status: accRes.status }
      );
    }

    const accJson = (await accRes.json()) as { documents?: Record<string, unknown>[] };
    const rawDocs = (accJson.documents || []).map(parseFsDoc);

    const chosen = pickBestAccount(rawDocs, now);
    if (!chosen) {
      cachedPayload = { at: now, data: null };
      return NextResponse.json({ item: null, cached: false, accountsCount: 0 });
    }

    const { id, data, updatedMs, ageSec } = chosen;

    const balance = num(data.balance, 0);
    const equity = num(data.equity, balance);
    const floatingProfit = num(data.floatingProfit, equity - balance);
    const startingBalance = num(data.startingBalance ?? data.initialBalance, 0);

    const profitPct =
      data.profitPct != null && Number.isFinite(Number(data.profitPct))
        ? Number(data.profitPct)
        : startingBalance > 0
          ? ((equity - startingBalance) / startingBalance) * 100
          : null;

    const profitTargetPct =
      data.profitTargetPct != null && Number.isFinite(Number(data.profitTargetPct))
        ? Number(data.profitTargetPct)
        : null;

    const statsObj =
      data.stats && typeof data.stats === "object"
        ? (data.stats as Record<string, unknown>)
        : {};

    let totalTrades = num(statsObj.totalTrades, 0);
    let winRatePct: number | null =
      statsObj.winRate != null && Number.isFinite(Number(statsObj.winRate))
        ? Number(statsObj.winRate)
        : null;
    let profitFactor: number | null =
      statsObj.profitFactor != null && Number.isFinite(Number(statsObj.profitFactor))
        ? Number(statsObj.profitFactor)
        : null;

    if (!totalTrades || winRatePct === null) {
      const histRes = await fetch(
        `${FIRESTORE_BASE}/accounts/${encodeURIComponent(id)}/history?pageSize=500&key=${FJ_API_KEY}`,
        { cache: "no-store" }
      );
      if (histRes.ok) {
        const histJson = (await histRes.json()) as { documents?: Record<string, unknown>[] };
        const histDocs = (histJson.documents || []).map(parseFsDoc);
        if (histDocs.length > 0) {
          let wins = 0;
          let grossWin = 0;
          let grossLoss = 0;

          histDocs.forEach(({ data: hd }) => {
            const p = num(hd.netProfit, 0);
            if (p > 0) {
              wins += 1;
              grossWin += p;
            } else if (p < 0) {
              grossLoss += Math.abs(p);
            }
          });

          totalTrades = histDocs.length;
          winRatePct = (wins / totalTrades) * 100;
          profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? grossWin : 0;
        }
      }
    }

    const positions = Array.isArray(data.positions) ? data.positions : [];
    const connectionStatus: ConnectionStatus =
      ageSec !== null && ageSec <= STALE_SEC
        ? "LIVE"
        : ageSec !== null && ageSec <= OFFLINE_SEC
          ? "STALE"
          : "OFFLINE";

    const summary: PortfolioPayload = {
      accountId: id,
      label: String(data.accountLabel || `MT5 ${id}`),
      symbolFocus: String(data.priceSymbol || "XAUUSD"),
      connectionStatus,
      lastUpdatedMs: updatedMs || null,
      ageSec,
      eaEnabled: data.eaEnabled === true,
      openPositionsCount: positions.length,
      balance,
      equity,
      floatingProfit,
      profitPct,
      profitTargetPct,
      winRatePct,
      profitFactor,
      totalTrades,
      dailyLossPct: num(data.dailyLossPct, 0),
      dailyLossLimitPct: num(data.dailyLossLimitPct, 0),
      overallLossPct: num(data.overallLossPct, 0),
      overallLossLimitPct: num(data.overallLossLimitPct, 0),
    };

    cachedPayload = { at: now, data: summary };
    return NextResponse.json({
      item: summary,
      cached: false,
      accountsCount: rawDocs.length,
    });
  } catch (err) {
    console.error("GET /api/admin/live-portofolio error:", err);
    return NextResponse.json(
      { item: null, error: "Gagal memuat ringkasan portofolio live" },
      { status: 500 }
    );
  }
}
