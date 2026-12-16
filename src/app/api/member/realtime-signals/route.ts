import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";

type OhlcTuple = [number, number, number, number, number, number];

const SUPPORTED_TFS = ["M1", "M15", "M30", "H1", "H4"] as const;

function normalizeBarsMap(raw: unknown): Record<string, OhlcTuple[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: Record<string, OhlcTuple[]> = {};

  for (const key of Object.keys(src)) {
    const upper = key.trim().toUpperCase();
    if (!SUPPORTED_TFS.includes(upper as (typeof SUPPORTED_TFS)[number])) continue;
    const arr = src[key];
    if (!Array.isArray(arr)) continue;

    const cleaned = arr
      .slice(-45)
      .map((row): OhlcTuple | null => {
        if (Array.isArray(row) && row.length >= 5) {
          const t = Number(row[0]);
          const o = Number(row[1]);
          const h = Number(row[2]);
          const l = Number(row[3]);
          const c = Number(row[4]);
          const v = Number(row[5] ?? 0);
          if (![t, o, h, l, c].every(Number.isFinite) || t <= 0) return null;
          const sec = t >= 1e12 ? Math.floor(t / 1000) : Math.floor(t);
          return [sec, o, h, l, c, Number.isFinite(v) ? v : 0];
        }
        if (row && typeof row === "object") {
          const obj = row as Record<string, unknown>;
          const t = Number(obj.t ?? obj.time ?? obj.ts ?? 0);
          const o = Number(obj.o ?? obj.open ?? NaN);
          const h = Number(obj.h ?? obj.high ?? NaN);
          const l = Number(obj.l ?? obj.low ?? NaN);
          const c = Number(obj.c ?? obj.close ?? NaN);
          const v = Number(obj.v ?? obj.volume ?? obj.tick_volume ?? 0);
          if (![t, o, h, l, c].every(Number.isFinite) || t <= 0) return null;
          const sec = t >= 1e12 ? Math.floor(t / 1000) : Math.floor(t);
          return [sec, o, h, l, c, Number.isFinite(v) ? v : 0];
        }
        return null;
      })
      .filter((x): x is OhlcTuple => x !== null)
      .sort((a, b) => a[0] - b[0]);

    if (cleaned.length > 0) {
      out[upper] = cleaned;
    }
  }

  return out;
}

export async function GET(req: Request) {
  try {
    const decoded = await requireUser(req);
    const db = adminDb();

    const userSnap = await db.collection("users").doc(decoded.uid).get();
    const uData = (userSnap.data() ?? {}) as {
      level?: LevelKey;
      isAdmin?: boolean;
      pushEnabled?: boolean;
    };

    const superAdmin = isSuperAdmin(decoded) || uData.isAdmin === true;
    const effectiveLevel: LevelKey = superAdmin ? "vip" : (uData.level ?? "member");

    if (LEVEL_RANK[effectiveLevel] < LEVEL_RANK.verified) {
      return NextResponse.json(
        { error: "Akses sinyal realtime mulai level Verified." },
        { status: 403 }
      );
    }

    const accSnap = await db
      .collection("accounts")
      .orderBy("updatedAt", "desc")
      .limit(1)
      .get();

    if (accSnap.empty) {
      return NextResponse.json({
        accountLabel: "MT5 Live",
        updatedAt: null,
        sessionNow: "",
        pushEnabled: Boolean(uData.pushEnabled),
        bars: {},
        items: [],
      });
    }

    const acc = accSnap.docs[0].data() as Record<string, unknown>;
    const nowSec = Math.floor(Date.now() / 1000);

    const positions = Array.isArray(acc.positions) ? acc.positions : [];
    const sigList = Array.isArray(acc.sig) ? acc.sig : [];
    const bars = normalizeBarsMap(acc.bars);

    const activeSignals = positions.map((p: Record<string, unknown>) => {
      const openSec = Number(p.openTime ?? p.timeOpen ?? p.time ?? 0);
      const ageSec = openSec > 0 ? Math.max(0, nowSec - openSec) : 9999;
      const isFresh = ageSec <= 900;
      const dir = String(p.type || "").toLowerCase().includes("buy") ? "BUY" : "SELL";

      return {
        id: `pos-${String(p.ticket ?? Math.random())}`,
        symbol: String(p.symbol || acc.symbol || "XAUUSD"),
        dir,
        status: isFresh ? "BARU DIEKSEKUSI" : "SEDANG BERJALAN",
        statusKind: isFresh ? "fresh" : "running",
        tf: "M1",
        entry: Number(p.priceOpen ?? 0),
        sl: Number(p.sl ?? 0),
        tp: Number(p.tp ?? 0),
        profitUsd: Number(p.profit ?? 0),
        volume: Number(p.volume ?? 0),
        timeSec: openSec,
        isOpenPosition: true,
      };
    });

    const radarSignals = sigList
      .filter((s: Record<string, unknown>) => s && (s.dir === "buy" || s.dir === "sell"))
      .slice(0, 4)
      .map((s: Record<string, unknown>, idx: number) => {
        const dir = String(s.dir).toUpperCase() === "BUY" ? "BUY" : "SELL";
        const stage = String(s.stage || "setup").toLowerCase();
        return {
          id: `sig-${String(s.id ?? idx)}`,
          symbol: String(s.symbol || acc.symbol || "XAUUSD"),
          dir,
          status: stage === "trigger" ? "BARU DIEKSEKUSI" : "SIAP EKSEKUSI",
          statusKind: stage === "trigger" ? "fresh" : "pending",
          tf: String(s.tf || "M1").toUpperCase(),
          entry: Number(s.price ?? 0),
          sl: Number(s.sl ?? 0),
          tp: Number(s.tp ?? 0),
          profitUsd: null,
          volume: null,
          timeSec: Number(s.ts ?? 0),
          isOpenPosition: false,
        };
      });

    return NextResponse.json({
      accountLabel: String(acc.accountLabel || `MT5 ${accSnap.docs[0].id}`),
      updatedAt: acc.receivedAt ?? null,
      sessionNow: String(acc.sessionNow || ""),
      pushEnabled: Boolean(uData.pushEnabled),
      bars,
      items: [...activeSignals, ...radarSignals].slice(0, 8),
    });
  } catch (e) {
    return handleError(e);
  }
}
