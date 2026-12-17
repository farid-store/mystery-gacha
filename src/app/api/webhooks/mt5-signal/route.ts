import { timingSafeEqual } from "node:crypto";
import {
  fetchRealtimeSignalsFromFj,
  syncAndDispatchVipAlerts,
} from "@/lib/vipSignalEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: Request): boolean {
  const secret = process.env.MT5_SIGNAL_WEBHOOK_SECRET?.trim();
  if (!secret) return false;

  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function POST(req: Request) {
  if (!process.env.MT5_SIGNAL_WEBHOOK_SECRET?.trim()) {
    return Response.json(
      { ok: false, error: "MT5 signal webhook is not configured." },
      { status: 503 }
    );
  }
  if (!isAuthorized(req)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { accountId?: unknown; stateHash?: unknown };
    const accountId = typeof body.accountId === "string" ? body.accountId.trim() : "";

    if (!/^[A-Za-z0-9_-]{1,40}$/.test(accountId)) {
      return Response.json({ ok: false, error: "Invalid accountId." }, { status: 400 });
    }

    // Read the exact account just updated by the MT5 webhook writer. Do not
    // pick a different account from the shared accounts collection.
    const { payload, rawAccountData } = await fetchRealtimeSignalsFromFj(
      Date.now(),
      accountId
    );

    if (!payload) {
      return Response.json(
        { ok: false, error: "Updated MT5 account was not found." },
        { status: 404 }
      );
    }
    if (payload.connectionStatus !== "LIVE") {
      return Response.json(
        {
          ok: false,
          error: "MT5 account snapshot is not fresh enough for event dispatch.",
          connectionStatus: payload.connectionStatus,
        },
        { status: 503 }
      );
    }

    const { eventsDispatched } = await syncAndDispatchVipAlerts(payload, rawAccountData);

    return Response.json({
      ok: true,
      accountId,
      stateHash: typeof body.stateHash === "string" ? body.stateHash.slice(0, 64) : null,
      eventsDispatched,
      connectionStatus: payload.connectionStatus,
    });
  } catch (error) {
    console.error("POST /api/webhooks/mt5-signal failed:", error);
    return Response.json(
      { ok: false, error: "MT5 signal processing failed." },
      { status: 500 }
    );
  }
}
