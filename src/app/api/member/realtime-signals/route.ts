import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";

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
        items: [],
        pushEnabled: Boolean(uData.pushEnabled),
      });
    }

    const acc = accSnap.docs[0].data() as Record<string, unknown>;
    const nowSec = Math.floor(Date.now() / 1000);

    const positions = Array.isArray(acc.positions) ? acc.positions : [];
    const sigList = Array.isArray(acc.sig) ? acc.sig : [];

    // 1. Posisi aktif (BARU DIEKSEKUSI <= 15 menit atau SEDANG BERJALAN)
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
        tf: "LIVE",
        entry: Number(p.priceOpen ?? 0),
        sl: Number(p.sl ?? 0),
        tp: Number(p.tp ?? 0),
        profitUsd: Number(p.profit ?? 0),
        volume: Number(p.volume ?? 0),
        timeSec: openSec,
      };
    });

    // 2. Radar sinyal terbaru dari EA (`sig` array di dokumen akun)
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
          tf: String(s.tf || "M15"),
          entry: Number(s.price ?? 0),
          sl: Number(s.sl ?? 0),
          tp: Number(s.tp ?? 0),
          profitUsd: null,
          volume: null,
          timeSec: Number(s.ts ?? 0),
        };
      });

    return NextResponse.json({
      accountLabel: String(acc.accountLabel || `MT5 ${accSnap.docs[0].id}`),
      updatedAt: acc.receivedAt ?? null,
      sessionNow: String(acc.sessionNow || ""),
      pushEnabled: Boolean(uData.pushEnabled),
      items: [...activeSignals, ...radarSignals].slice(0, 8),
    });
  } catch (e) {
    return handleError(e);
  }
}
