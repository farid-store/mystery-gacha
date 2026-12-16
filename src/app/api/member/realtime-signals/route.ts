import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import {
  fetchRealtimeSignalsFromFj,
  syncAndDispatchVipAlerts,
  getRecentAlertFeed,
  type RealtimeSignalsPayload,
} from "@/lib/vipSignalEngine";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 15_000;
const STALE_ALLOW_MS = 90_000;

let cachedSignals: { at: number; data: RealtimeSignalsPayload | null } = {
  at: 0,
  data: null,
};
let inflightSignals: Promise<RealtimeSignalsPayload | null> | null = null;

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

    const now = Date.now();
    let payload: RealtimeSignalsPayload | null = null;

    if (cachedSignals.data && now - cachedSignals.at < CACHE_TTL_MS) {
      payload = cachedSignals.data;
    } else {
      if (!inflightSignals) {
        inflightSignals = fetchRealtimeSignalsFromFj(now)
          .then(async ({ payload: fresh, rawAccountData }) => {
            cachedSignals = { at: Date.now(), data: fresh };
            if (fresh) {
              await syncAndDispatchVipAlerts(fresh, rawAccountData).catch((err) =>
                console.error("Auto VIP alert dispatch error:", err)
              );
            }
            return fresh;
          })
          .finally(() => {
            inflightSignals = null;
          });
      }

      try {
        payload = await inflightSignals;
      } catch (err) {
        console.error("GET /api/member/realtime-signals FJ REST error:", err);
        if (cachedSignals.data && now - cachedSignals.at < STALE_ALLOW_MS) {
          payload = cachedSignals.data;
        }
      }
    }

    const recentAlerts = await getRecentAlertFeed(15).catch(() => []);

    return NextResponse.json({
      accountLabel: payload?.accountLabel ?? "MT5 Live",
      connectionStatus: payload?.connectionStatus ?? "OFFLINE",
      updatedAt: payload?.updatedAt ?? null,
      sessionNow: payload?.sessionNow ?? "",
      pushEnabled: Boolean(uData.pushEnabled),
      bars: payload?.bars ?? {},
      running: payload?.running ?? [],
      pending: payload?.pending ?? [],
      recentAlerts,
      dailyHistory: payload?.dailyHistory ?? [],
    });
  } catch (e) {
    return handleError(e);
  }
}
