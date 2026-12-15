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
          <h2>Statistik Portofolio Akun Live</h2>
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
            Akun yang sedang live dipilih otomatis di latar belakang. Detail status akun
            dapat dicek di tab Akun pada Terminal.
          </p>
        </div>

        <div className="gb-porto-card">
          <div className="gb-porto-head">
            <div className="gb-porto-identity">
              <span className="gb-porto-dot" aria-hidden="true" />
              <div>
                <b>Menunggu Snapshot Akun Live</b>
                <span className="gb-muted"> · Belum ada akun aktif di database</span>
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
        ? "Snapshot Terbaru"
        : "Menunggu Update EA";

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
            <small>EA {data.eaEnabled ? "Aktif" : "Standby"}</small>
          </div>
        </div>
      </div>
    </section>
  );
}
