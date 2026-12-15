import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 15_000;
const STALE_SEC = 45;
const OFFLINE_SEC = 120;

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

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val < 1e12 ? val * 1000 : val;
  if (typeof (val as { toMillis?: () => number }).toMillis === "function") {
    return (val as { toMillis: () => number }).toMillis();
  }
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
    const ageSec = updatedMs
      ? Math.max(0, Math.round((nowMs - updatedMs) / 1000))
      : null;
    const isLive = ageSec !== null && ageSec <= STALE_SEC;
    const eaOn = data.eaEnabled === true ? 1 : 0;

    return {
      id,
      data,
      updatedMs,
      ageSec,
      isLive,
      eaOn,
    };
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
    const db = adminDb();
    const snap = await db.collection("accounts").limit(20).get();
    const rawDocs = snap.docs.map((d) => ({
      id: d.id,
      data: (d.data() || {}) as Record<string, unknown>,
    }));

    const chosen = pickBestAccount(rawDocs, now);
    if (!chosen) {
      cachedPayload = { at: now, data: null };
      return NextResponse.json({
        item: null,
        cached: false,
        accountsCount: 0,
      });
    }

    const { id, data, updatedMs, ageSec } = chosen;

    const balance = num(data.balance, 0);
    const equity = num(data.equity, balance);
    const floatingProfit = num(data.floatingProfit, equity - balance);
    const startingBalance = num(
      data.startingBalance ?? data.initialBalance,
      0
    );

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
      const histSnap = await db
        .collection("accounts")
        .doc(id)
        .collection("history")
        .orderBy("closeTime", "desc")
        .limit(4000)
        .get();

      if (!histSnap.empty) {
        let wins = 0;
        let grossWin = 0;
        let grossLoss = 0;

        histSnap.docs.forEach((doc) => {
          const p = num(doc.data()?.netProfit, 0);
          if (p > 0) {
            wins += 1;
            grossWin += p;
          } else if (p < 0) {
            grossLoss += Math.abs(p);
          }
        });

        totalTrades = histSnap.size;
        winRatePct = (wins / totalTrades) * 100;
        profitFactor =
          grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? grossWin : 0;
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
```[cite: 1, 2]

---

### 2. `src/components/LiveAdminPortfolio.tsx` (Menampilkan Data Ekstraksi `akun.ts` & Kolom di Home Page)

```tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";

export interface LivePortfolioSummary {
  accountId: string;
  label: string;
  symbolFocus: string;
  connectionStatus: "LIVE" | "STALE" | "OFFLINE";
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

function fmtSignedPct(val: number | null) {
  if (val === null || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

function fmtNum(val: number | null, digits = 2) {
  if (val === null || !Number.isFinite(val)) return "—";
  return val.toFixed(digits);
}

function fmtAge(ageSec: number | null) {
  if (ageSec === null) return "Menunggu snapshot";
  if (ageSec < 60) return `${ageSec}d lalu`;
  const mins = Math.floor(ageSec / 60);
  return `${mins}m lalu`;
}

export function LiveAdminPortfolio() {
  const [data, setData] = useState<LivePortfolioSummary | null | undefined>(undefined);

  useEffect(() => {
    let active = true;

    async function pull() {
      try {
        const res = await fetch("/api/admin/live-portofolio", { cache: "no-store" });
        if (!res.ok) throw new Error("fetch failed");
        const json = (await res.json()) as { item: LivePortfolioSummary | null };
        if (active) setData(json.item);
      } catch {
        if (active) setData(null);
      }
    }

    pull();
    const id = window.setInterval(pull, 20_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  if (data === undefined) {
    return (
      <section className="gb-section" aria-label="Statistik portofolio live">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Transparansi Performa</span>
          <h2>Performa akun live terpantau otomatis</h2>
        </div>
        <div className="skeleton" style={{ height: 190, borderRadius: 16 }} />
      </section>
    );
  }

  if (!data) {
    return (
      <section className="gb-section" aria-label="Statistik portofolio live">
        <div className="gb-section-head">
          <span className="gb-eyebrow">
            <Icon name="trending-up" size={14} /> Transparansi Portofolio
          </span>
          <h2>Performa akun live terpantau otomatis</h2>
          <p>
            Sistem memilih akun yang sedang live secara otomatis di latar belakang. Detail
            akun tersedia di tab Akun pada Terminal.
          </p>
        </div>

        <div className="gb-porto-card">
          <div className="gb-porto-head">
            <div className="gb-porto-identity">
              <span className="gb-porto-dot" aria-hidden="true" />
              <div>
                <b>Menunggu Snapshot Akun Live</b>
                <span className="gb-muted"> · Belum ada snapshot di koleksi accounts</span>
              </div>
            </div>

            <Link href="/terminal" className="btn btn-outline">
              Buka Terminal <Icon name="arrow-right" size={15} />
            </Link>
          </div>

          <div className="gb-porto-stats">
            <div className="gb-porto-stat">
              <span>Return vs Modal</span>
              <b>—</b>
              <small>Menunggu data</small>
            </div>
            <div className="gb-porto-stat">
              <span>Win Rate</span>
              <b>—</b>
              <small>0 trade tercatat</small>
            </div>
            <div className="gb-porto-stat">
              <span>Profit Factor</span>
              <b>—</b>
              <small>Rasio profit / loss</small>
            </div>
            <div className="gb-porto-stat">
              <span>Daily / Overall Loss</span>
              <b>—</b>
              <small>Batas risiko akun</small>
            </div>
            <div className="gb-porto-stat">
              <span>Posisi Berjalan</span>
              <b>0</b>
              <small>Menunggu EA</small>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const isPositive = (data.profitPct ?? 0) >= 0;
  const statusLabel =
    data.connectionStatus === "LIVE"
      ? "LIVE · Otomatis Terpilih"
      : data.connectionStatus === "STALE"
        ? "Stale"
        : "Terputus";

  return (
    <section className="gb-section" aria-label="Statistik portofolio live">
      <div className="gb-section-head">
        <span className="gb-eyebrow">
          <Icon name="trending-up" size={14} /> Transparansi Portofolio
        </span>
        <h2>Performa akun live terpantau otomatis</h2>
        <p>
          Sistem memilih akun yang sedang live secara otomatis di latar belakang. Rincian
          multi-akun dan status koneksi tersedia di tab Akun pada Terminal.
        </p>
      </div>

      <div className="gb-porto-card">
        <div className="gb-porto-head">
          <div className="gb-porto-identity">
            <span
              className={`gb-porto-dot${data.connectionStatus === "LIVE" ? " is-live" : ""}`}
              aria-hidden="true"
            />
            <div>
              <b>{data.label}</b>
              <span className="gb-muted">
                {" "}
                · Fokus {data.symbolFocus} · {statusLabel} ({fmtAge(data.ageSec)})
              </span>
            </div>
          </div>

          <Link href="/terminal" className="btn btn-outline">
            Buka Terminal <Icon name="arrow-right" size={15} />
          </Link>
        </div>

        <div className="gb-porto-stats">
          <div className="gb-porto-stat">
            <span>Return vs Modal</span>
            <b className={isPositive ? "gb-yes" : "gb-neg"}>{fmtSignedPct(data.profitPct)}</b>
            <small>
              {data.profitTargetPct !== null
                ? `Target ${data.profitTargetPct.toFixed(1)}%`
                : "Pantauan real-time"}
            </small>
          </div>

          <div className="gb-porto-stat">
            <span>Win Rate</span>
            <b>{data.winRatePct !== null ? `${data.winRatePct.toFixed(1)}%` : "—"}</b>
            <small>{data.totalTrades} trade tercatat</small>
          </div>

          <div className="gb-porto-stat">
            <span>Profit Factor</span>
            <b>{fmtNum(data.profitFactor, 2)}</b>
            <small>Rasio profit / loss</small>
          </div>

          <div className="gb-porto-stat">
            <span>Daily / Overall Loss</span>
            <b>
              {data.dailyLossPct.toFixed(2)}% / {data.overallLossPct.toFixed(2)}%
            </b>
            <small>
              Batas {data.dailyLossLimitPct || "—"}% / {data.overallLossLimitPct || "—"}%
            </small>
          </div>

          <div className="gb-porto-stat">
            <span>Posisi Berjalan</span>
            <b>{data.openPositionsCount}</b>
            <small>EA {data.eaEnabled ? "ON" : "OFF (paused)"}</small>
          </div>
        </div>
      </div>
    </section>
  );
}
```[cite: 1, 2]

---

### Catatan Ekstraksi dari `akun.ts`
* Ambang status mengikuti `STALE_SEC = 45` dan `OFFLINE_SEC = 120` di `akun.ts` (`LIVE` ≤ 45d, `STALE` ≤ 120d, sisanya `OFFLINE`)[cite: 2].
* Field yang dibaca disamakan langsung dengan `normalizeAccount`, `renderOverview`, `renderGuardMini`, dan `calcStats` di `akun.ts` (`updatedAt`, `eaEnabled`, `accountLabel`, `priceSymbol`, `balance`, `equity`, `floatingProfit`, `startingBalance`, `initialBalance`, `profitPct`, `profitTargetPct`, `dailyLossPct`, `dailyLossLimitPct`, `overallLossPct`, `overallLossLimitPct`, `positions`, serta `stats` / subkoleksi `history`)[cite: 2].
* Bagian partner di `src/app/page.tsx` tidak diubah dan tetap memakai logika awal Anda[cite: 1].
