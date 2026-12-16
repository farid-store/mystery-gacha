import { NextResponse } from "next/server";
import {
  fetchRealtimeSignalsFromFj,
  syncAndDispatchVipAlerts,
} from "@/lib/vipSignalEngine";

export const dynamic = "force-dynamic";

function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const authHeader = req.headers.get("authorization") || "";
  const url = new URL(req.url);
  const querySecret = url.searchParams.get("secret") || "";
  return authHeader === `Bearer ${secret}` || querySecret === secret;
}

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "Unauthorized cron" }, { status: 401 });
  }

  try {
    const now = Date.now();
    const { payload, rawAccountData } = await fetchRealtimeSignalsFromFj(now);

    if (!payload) {
      return NextResponse.json({ ok: true, status: "NO_ACCOUNT", eventsDispatched: 0 });
    }

    const { eventsDispatched } = await syncAndDispatchVipAlerts(payload, rawAccountData);

    return NextResponse.json({
      ok: true,
      accountId: payload.accountId,
      connectionStatus: payload.connectionStatus,
      eventsDispatched,
    });
  } catch (err) {
    console.error("Cron /api/cron/sync-vip-signals error:", err);
    return NextResponse.json(
      { ok: false, error: (err as Error).message || "Sync failed" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  return GET(req);
}
